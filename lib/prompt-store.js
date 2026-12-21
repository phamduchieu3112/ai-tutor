/* ============================================================
   AI Tutor - Private AI Prompt Store & Runtime Prompts Endpoint
   Load priority:
     1) AI_TUTOR_PROMPTS_FILE (local dev / isolated tests)
     2) Upstash KV / Vercel KV (aitutor:private_prompts:v1)
     3) Supabase public.private_ai_prompts (Service Role + FORCE RLS)
   Never logs prompt contents. Verifies SHA-256 on load.
   ============================================================ */
const fs = require("fs");
const crypto = require("crypto");
const { getClientIp, isOriginAllowed, buildCorsHeaders } = require("./http-utils");

const KV_PROMPTS_KEY = "aitutor:private_prompts:v1";
const CACHE_TTL_MS = 5 * 60 * 1000;
const RUNTIME_RATE_LIMIT_PER_MIN = 60;

let _cachedPack = null;
let _cachedAt = 0;
let _cachedSource = "";
const _rateBuckets = new Map();

function sha256Hex(str) {
  return crypto.createHash("sha256").update(String(str), "utf8").digest("hex");
}

function getKvConfig() {
  const url = String(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").trim().replace(/\/+$/, "");
  const token = String(process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  return url && token ? { url, token } : null;
}

function getSupabaseConfig() {
  const url = String(process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return url && key ? { url, key } : null;
}

function computeCanonicalPackSha256(pack) {
  const ids = Object.keys((pack && pack.tasks) || {}).sort();
  const lines = ids.map(function (id) {
    const t = pack.tasks[id];
    const tplHash = sha256Hex(t && typeof t.template === "string" ? t.template : "");
    return id + ":" + tplHash;
  });
  return sha256Hex(lines.join("\n"));
}

function serverPromptError(code) {
  const err = new Error(code);
  err.code = String(code).split(":")[0];
  err.source = "server";
  err.httpStatus = 503;
  return err;
}

function verifyPackIntegrity(pack, expectedPackSha256) {
  if (!pack || typeof pack !== "object" || !pack.tasks || typeof pack.tasks !== "object" || Array.isArray(pack.tasks)) {
    throw serverPromptError("PROMPT_PACK_INVALID_SCHEMA");
  }
  if (pack.packVersion && pack.packVersion !== "v1") throw serverPromptError("PROMPT_VERSION_MISMATCH");
  const taskIds = Object.keys(pack.tasks);
  if (taskIds.length === 0) {
    throw serverPromptError("PROMPT_PACK_EMPTY");
  }
  for (let i = 0; i < taskIds.length; i++) {
    const id = taskIds[i];
    const entry = pack.tasks[id];
    if (!entry || typeof entry.template !== "string" || !entry.template.length) {
      throw serverPromptError("PROMPT_TASK_EMPTY:" + id);
    }
    if (entry.sha256) {
      const actual = sha256Hex(entry.template);
      if (actual !== entry.sha256) {
        throw serverPromptError("PROMPT_TASK_HASH_MISMATCH:" + id);
      }
    }
  }
  const required = ["converter.chunk_user", "converter.ocr_fallback", "converter.explain",
    "converter.solve_missing", "converter.double_check", "converter.schema_hint",
    "vocab.grade_semantic", "vocab.enrich", "converter_html.ocr_and_solve", "proxy.security_guard"];
  if (!expectedPackSha256 || taskIds.length !== required.length ||
      !required.every(id => Object.hasOwn(pack.tasks, id)) ||
      pack.tasks["proxy.security_guard"].clientAllowed === true) throw serverPromptError("PROMPT_PACK_INCOMPLETE");
  const computedPackHash = computeCanonicalPackSha256(pack);
  if (expectedPackSha256 && computedPackHash !== expectedPackSha256) {
    throw serverPromptError("PROMPT_PACK_HASH_MISMATCH");
  }
  return computedPackHash;
}

async function fetchFromSupabase() {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const endpoint = cfg.url + "/rest/v1/private_ai_prompts?id=eq.active&select=id,pack_version,sha256,prompt_count,payload_json";
  const resp = await fetch(endpoint, {
    method: "GET",
    headers: {
      "apikey": cfg.key,
      "Authorization": "Bearer " + cfg.key,
      "Accept": "application/json"
    }
  });
  if (!resp.ok) {
    throw serverPromptError("PROMPT_STORE_SUPABASE_HTTP_" + resp.status);
  }
  const rows = await resp.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    throw serverPromptError("PROMPT_STORE_SUPABASE_EMPTY");
  }
  const row = rows[0];
  let payload;
  try {
    payload = typeof row.payload_json === "string" ? JSON.parse(row.payload_json) : row.payload_json;
  } catch (e) {
    throw serverPromptError("PROMPT_PACK_INVALID_SCHEMA");
  }
  const hash = verifyPackIntegrity(payload, row.sha256);
  return {
    pack: payload,
    sha256: hash,
    packVersion: row.pack_version || payload.packVersion || "v1",
    source: "supabase"
  };
}

async function fetchFromKv() {
  const cfg = getKvConfig();
  if (!cfg) return null;
  const resp = await fetch(cfg.url, {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + cfg.token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(["GET", KV_PROMPTS_KEY])
  });
  if (!resp.ok) {
    throw serverPromptError("PROMPT_STORE_KV_HTTP_" + resp.status);
  }
  const data = await resp.json();
  if (!data || !data.result) {
    throw serverPromptError("PROMPT_STORE_KV_EMPTY");
  }
  let payload;
  try {
    payload = typeof data.result === "string" ? JSON.parse(data.result) : data.result;
  } catch (e) {
    throw serverPromptError("PROMPT_PACK_INVALID_SCHEMA");
  }
  const hash = verifyPackIntegrity(payload, payload.packSha256 || "");
  return {
    pack: payload,
    sha256: hash,
    packVersion: payload.packVersion || "v1",
    source: "kv"
  };
}

function loadFromFile() {
  const filePath = String(process.env.AI_TUTOR_PROMPTS_FILE || "").trim();
  if (!filePath) return null;
  if (!fs.existsSync(filePath)) {
    throw serverPromptError("PROMPT_STORE_FILE_MISSING");
  }
  let payload;
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    payload = JSON.parse(raw);
  } catch (e) {
    throw serverPromptError("PROMPT_PACK_INVALID_SCHEMA");
  }
  const hash = verifyPackIntegrity(payload, payload.packSha256 || "");
  return {
    pack: payload,
    sha256: hash,
    packVersion: payload.packVersion || "v1",
    source: "file"
  };
}

async function loadPromptPack(opts) {
  const force = !!(opts && opts.force);
  const now = Date.now();
  if (!force && _cachedPack && (now - _cachedAt) < CACHE_TTL_MS) {
    return _cachedPack;
  }

  let loaded = null;
  const filePath = String(process.env.AI_TUTOR_PROMPTS_FILE || "").trim();
  if (filePath) {
    loaded = loadFromFile();
  } else {
    let lastErr = null;
    if (getKvConfig()) {
      try {
        loaded = await fetchFromKv();
      } catch (e) {
        lastErr = e;
      }
    }
    if (!loaded && getSupabaseConfig()) {
      try {
        loaded = await fetchFromSupabase();
      } catch (e) {
        lastErr = e;
      }
    }
    if (!loaded) {
      if (lastErr) {
        if (!lastErr.code) lastErr.code = "PROMPT_STORE_UNAVAILABLE";
        if (!lastErr.source) lastErr.source = "server";
        if (!lastErr.httpStatus) lastErr.httpStatus = 503;
        throw lastErr;
      }
      throw serverPromptError("PROMPT_STORE_UNCONFIGURED");
    }
  }

  if (loaded.packVersion !== "v1") throw serverPromptError("PROMPT_VERSION_MISMATCH");
  _cachedPack = loaded;
  _cachedAt = now;
  _cachedSource = loaded.source;
  return loaded;
}

async function getTaskPrompt(taskId, opts) {
  const id = String(taskId || "").trim();
  if (!id) throw new Error("PROMPT_TASK_ID_REQUIRED");
  const loaded = await loadPromptPack(opts);
  const entry = loaded.pack.tasks[id];
  if (!Object.hasOwn(loaded.pack.tasks, id) || !entry) {
    throw serverPromptError("PROMPT_TASK_NOT_FOUND:" + id);
  }
  return {
    taskId: id,
    packVersion: loaded.packVersion,
    sha256: entry.sha256 || sha256Hex(entry.template),
    role: entry.role || "system",
    variables: Array.isArray(entry.variables) ? entry.variables : [],
    clientAllowed: entry.clientAllowed === true,
    template: entry.template
  };
}

function interpolateTemplate(template, vars) {
  const v = vars && typeof vars === "object" ? vars : {};
  return String(template).replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, function (match, key) {
    return Object.prototype.hasOwnProperty.call(v, key) ? String(v[key] == null ? "" : v[key]) : match;
  });
}

async function renderTaskPrompt(taskId, vars) {
  const entry = await getTaskPrompt(taskId);
  return {
    taskId: entry.taskId,
    packVersion: entry.packVersion,
    role: entry.role,
    text: interpolateTemplate(entry.template, vars)
  };
}

function consumeRuntimeRateLimit(req) {
  const ip = getClientIp(req) || "unknown";
  const now = Date.now();
  const windowMs = 60 * 1000;
  let bucket = _rateBuckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
  }
  bucket.count++;
  _rateBuckets.set(ip, bucket);
  if (_rateBuckets.size > 5000) {
    for (const [k, b] of _rateBuckets.entries()) {
      if (now >= b.resetAt) _rateBuckets.delete(k);
    }
  }
  return bucket.count <= RUNTIME_RATE_LIMIT_PER_MIN;
}

function sendNoStoreJson(res, status, obj, corsCheck) {
  const headers = Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, no-store",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff"
  }, buildCorsHeaders(corsCheck));
  res.writeHead(status, headers);
  res.end(JSON.stringify(obj));
}

async function handleRuntimePrompts(req, res) {
  const corsCheck = isOriginAllowed(req);
  if (req.method === "OPTIONS") {
    res.writeHead(corsCheck.allowed ? 204 : 403, buildCorsHeaders(corsCheck));
    return res.end();
  }
  if (!corsCheck.allowed) {
    return sendNoStoreJson(res, 403, { ok: false, error: "Origin not allowed." }, corsCheck);
  }
  if (String(req.method || "GET").toUpperCase() !== "GET") {
    return sendNoStoreJson(res, 405, { ok: false, error: "Method Not Allowed." }, corsCheck);
  }
  if (!consumeRuntimeRateLimit(req)) {
    return sendNoStoreJson(res, 429, { ok: false, error: "Rate limit exceeded." }, corsCheck);
  }

  let taskId = "";
  try {
    const u = new URL(req.url || "/api/ai/runtime-prompts", "http://localhost");
    taskId = String(u.searchParams.get("task") || "").trim();
  } catch (e) { /* ignore */ }

  try {
    const loaded = await loadPromptPack();
    const taskIds = Object.keys(loaded.pack.tasks).sort();
    const clientTaskIds = taskIds.filter(function (id) {
      return loaded.pack.tasks[id] && loaded.pack.tasks[id].clientAllowed === true;
    });

    if (!taskId) {
      return sendNoStoreJson(res, 200, {
        ok: true,
        packVersion: loaded.packVersion,
        sha256: loaded.sha256,
        promptCount: taskIds.length,
        availableTasks: clientTaskIds
      }, corsCheck);
    }

    const entry = loaded.pack.tasks[taskId];
    if (!Object.hasOwn(loaded.pack.tasks, taskId) || !entry) {
      return sendNoStoreJson(res, 404, { ok: false, error: "Task not found." }, corsCheck);
    }
    if (entry.clientAllowed !== true) {
      return sendNoStoreJson(res, 403, { ok: false, error: "Task is server-only." }, corsCheck);
    }
    return sendNoStoreJson(res, 200, {
      ok: true,
      packVersion: loaded.packVersion,
      taskId: taskId,
      role: entry.role || "system",
      sha256: entry.sha256 || sha256Hex(entry.template),
      variables: Array.isArray(entry.variables) ? entry.variables : [],
      template: entry.template
    }, corsCheck);
  } catch (err) {
    const code = (err && (err.code || err.message)) || "PROMPT_STORE_ERROR";
    return sendNoStoreJson(res, 503, {
      ok: false,
      error: "Runtime prompt store unavailable.",
      code: String(code).split(":")[0]
    }, corsCheck);
  }
}

function _clearCache() {
  _cachedPack = null;
  _cachedAt = 0;
  _cachedSource = "";
  _rateBuckets.clear();
}

module.exports = {
  sha256Hex,
  computeCanonicalPackSha256,
  loadPromptPack,
  getTaskPrompt,
  renderTaskPrompt,
  interpolateTemplate,
  handleRuntimePrompts,
  _clearCache
};
