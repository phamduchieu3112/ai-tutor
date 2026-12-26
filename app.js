const GOOGLE_CLIENT_ID = "480927164540-o3o4h9v5vmi8h93605ridg4eqvtf5rcf.apps.googleusercontent.com";

/* Capture initial LMS assignment/attempt/receipt query params at script boot BEFORE any router runs */
const INITIAL_LMS_PARAMS = (function () {
  try {
    const qs = (typeof window !== "undefined" && window.location && window.location.search) || "";
    const hs = (typeof window !== "undefined" && window.location && window.location.hash) || "";
    const sp = typeof URLSearchParams === "function" ? new URLSearchParams(qs) : null;
    const hAssign = hs.match(/(?:^|[#&])assign=([^&]+)/i);
    const hAttempt = hs.match(/(?:^|[#&])attempt=([^&]+)/i);
    return {
      assignCode: String((sp && sp.get("assign")) || (hAssign ? decodeURIComponent(hAssign[1]) : "") || "").trim().toUpperCase(),
      attemptId: String((sp && sp.get("attempt")) || (hAttempt ? decodeURIComponent(hAttempt[1]) : "") || "").trim(),
      review: Boolean((sp && (sp.get("review") === "1" || sp.get("review") === "true")) || (sp && sp.get("attempt")) || hAttempt),
      receiptId: String((sp && sp.get("receipt")) || "").trim()
    };
  } catch (e) {
    return { assignCode: "", attemptId: "", review: false, receiptId: "" };
  }
})();
let initialLmsConsumed = false;

/* ============================================================
   AI Tutor – Core Application (app.js)
   ============================================================ */
const ADMIN_EMAIL = "phamduchieurobotics@gmail.com";
const ADMIN_EMAILS = ["phamduchieurobotics@gmail.com", "phamduchieu.robotics@gmail.com"];
function normalizeGmail(email) {
  const e = String(email || "").trim().toLowerCase();
  const parts = e.split("@");
  if (parts.length === 2 && (parts[1] === "gmail.com" || parts[1] === "googlemail.com")) {
    return parts[0].replace(/\./g, "") + "@gmail.com";
  }
  return e;
}
const isAdminUser = (email) => normalizeGmail(email) === "phamduchieurobotics@gmail.com";
const DEFAULT_PAYMENT_CONFIG = {
  bankName: "MB Bank",
  bankId: "MB",
  accountNo: "316463",
  accountName: "PHAM DUC HIEU"
};
const KEYS = {
  auth: "uet_master_auth",
  decks: "uet_master_decks",
  progress: "uet_master_progress",
  mistakes: "uet_master_mistakes",
  history: "uet_master_history",
  stats: "uet_master_stats",
  theme: "uet_master_theme",
  font: "uet_master_font",
  pins: "uet_master_pins",
  subs: "uet_master_subscriptions",
  payReqs: "uet_master_payment_requests",
  payCfg: "uet_master_payment_config",
  vouchers: "uet_master_vouchers",
  profiles: "uet_master_profiles",
  apiKey: "uet_master_gemini_key",
  apiModel: "uet_master_gemini_model",
  userApis: "uet_master_user_apis",
  users: "uet_master_registered_users",
  lang: "uet_master_lang",
  quizzes: "uet_master_studio_quizzes",
  customSubjects: "uet_master_custom_subjects"
};
const XLSX_HEADERS = [
  "Question Text", "Question Type", "Option 1", "Option 2", "Option 3", "Option 4",
  "Option 5", "Correct Answer", "Time in seconds", "Image Link", "Answer explanation"
];
const LETTERS = "ABCDE";
const MODE_LABEL = { adaptive:"Ôn hôm nay", practice: "\u00d4n t\u1eadp", exam: "Thi th\u1eed", mistake: "S\u1ed5 tay c\u00e2u hay sai" };
const FONT_MIN = 15, FONT_MAX = 24, FONT_DEFAULT = 17;
const PAGE_SIZE = 5;
const RING_C = 2 * Math.PI * 52;
const CHART_COLORS = ["#5347CD", "#887CFD", "#4896FE", "#16C8C7"];
const DAY_MS = 86400000;

/* 5-Tier Rank System (Arena of Valor inspired) */
const TIER_ORDER = ["none", "unranked", "bronze", "silver", "gold", "diamond"];
const TIERS = {
  none: { name: "Ch\u01b0a x\u1ebfp h\u1ea1ng", full: "Ch\u01b0a \u0111\u0103ng k\u00fd", sub: "K\u00edch ho\u1ea1t mi\u1ec5n ph\u00ed Unranked (0\u0111/n\u0103m) \u0111\u1ec3 b\u1eaft \u0111\u1ea7u", price: 0, maxDecks: 3, maxQ: 50, maxImages: 5, memo: "UNRANKED", icon: "🛡️", cls: "rank-unranked" },
  unranked: { name: "Unranked", full: "Unranked (Ch\u01b0a x\u1ebfp h\u1ea1ng)", sub: "Mi\u1ec5n ph\u00ed 0\u0111/n\u0103m • K\u00edch ho\u1ea1t ngay", price: 0, maxDecks: 3, maxQ: 50, maxImages: 5, memo: "UNRANKED", icon: "🛡️", cls: "rank-unranked" },
  bronze: { name: "Bronze", full: "Bronze (\u0110\u1ed3ng)", sub: "Thanh to\u00e1n VietQR • K\u00edch ho\u1ea1t t\u1ef1 \u0111\u1ed9ng", price: 100000, maxDecks: 15, maxQ: 200, maxImages: 20, memo: "BRONZE", icon: "🥉", cls: "rank-bronze" },
  silver: { name: "Silver", full: "Silver (B\u1ea1c)", sub: "Thanh to\u00e1n VietQR • K\u00edch ho\u1ea1t t\u1ef1 \u0111\u1ed9ng", price: 200000, maxDecks: 50, maxQ: 500, maxImages: 50, memo: "SILVER", icon: "🥈", cls: "rank-silver" },
  gold: { name: "Gold", full: "Gold (V\u00e0ng)", sub: "Ph\u1ed5 bi\u1ebfn nh\u1ea5t • K\u00edch ho\u1ea1t t\u1ef1 \u0111\u1ed9ng", price: 300000, maxDecks: Infinity, maxQ: Infinity, maxImages: 100, memo: "GOLD", icon: "🥇", cls: "rank-gold" },
  diamond: { name: "Diamond", full: "Diamond (Kim C\u01b0\u01a1ng)", sub: "To\u00e0n quy\u1ec1n VIP • K\u00edch ho\u1ea1t t\u1ef1 \u0111\u1ed9ng", price: 500000, maxDecks: Infinity, maxQ: Infinity, maxImages: 200, memo: "DIAMOND", icon: "💎", cls: "rank-diamond" }
};
const FEATURE_MIN = {
  mistake: 2,        // Bronze+
  exam: 2,           // Bronze+
  exportData: 2,     // Bronze+
  studioAdv: 3,      // Silver+ (Streak, Redemption, per-Q time, shuffle)
  shuffle: 3,        // Silver+
  aiExplain: 3,      // Silver+
  splitReview: 3,    // Silver+
  merge: 4,          // Gold+
  doubleCheck: 4,    // Gold+
  chunk: 4,          // Gold+
  proAi: 5,          // Diamond
  backupSync: 5      // Diamond
};
const FEATURE_NAME = {
  mistake: "S\u1ed5 tay c\u00e2u hay sai (L\u00e0m l\u1ea1i c\u00e2u sai)",
  exam: "Thi th\u1eed chu\u1ea9n ph\u00f2ng thi & L\u1ecbch s\u1eed luy\u1ec7n \u0111\u1ec1",
  exportData: "Xu\u1ea5t b\u1ed9 \u0111\u1ec1 .json / .xlsx kh\u00f4ng gi\u1edbi h\u1ea1n",
  studioAdv: "Creator Studio n\u00e2ng cao (Streak, Redemption, th\u1eddi gian t\u1eebng c\u00e2u, \u0111\u1ea3o \u0111\u1ec1)",
  shuffle: "\u0110\u1ea3o th\u1ee9 t\u1ef1 c\u00e2u h\u1ecfi / \u0111\u00e1p \u00e1n",
  aiExplain: "AI gi\u1ea3i th\u00edch \u0111\u00e1p \u00e1n",
  splitReview: "Ch\u1ebf \u0111\u1ed9 ki\u1ec3m duy\u1ec7t song song (Split-Screen Review)",
  merge: "G\u1ed9p th\u00eam v\u00e0o b\u1ed9 \u0111\u1ec1 c\u00f3 s\u1eb5n khi Import",
  doubleCheck: "AI Ki\u1ec3m tra ch\u00e9o \u0111\u00e1p \u00e1n (Double-Check) h\u00e0ng lo\u1ea1t",
  chunk: "Chia nh\u1ecf ch\u1eb7ng h\u1ecdc",
  proAi: "Ch\u1ebf \u0111\u1ed9 AI Ch\u00ednh x\u00e1c cao \u01b0u ti\u00ean (Gemini Pro)",
  backupSync: "Xu\u1ea5t b\u00e1o c\u00e1o th\u1ed1ng k\u00ea chi ti\u1ebft & Sao l\u01b0u Kho \u0111\u1ec1"
};
const PRICING_FEATURES = {
  unranked: [
    "L\u01b0u t\u1ed1i \u0111a 3 b\u1ed9 \u0111\u1ec1 trong Kho \u0111\u1ec1, t\u1ed1i \u0111a 50 c\u00e2u/b\u1ed9 \u0111\u1ec1",
    "L\u00e0m b\u00e0i luy\u1ec7n t\u1eadp c\u01a1 b\u1ea3n & xem th\u1ed1ng k\u00ea \u0111i\u1ec3m s\u1ed1",
    "D\u00f9ng Creator Studio c\u01a1 b\u1ea3n (t\u1ea1o & l\u00e0m b\u00e0i)",
    "D\u00f9ng AI Converter (t\u1ed1i \u0111a 5 \u1ea3nh/l\u1ea7n, d\u00f9ng Gemini API Key c\u00e1 nh\u00e2n)"
  ],
  bronze: [
    "To\u00e0n b\u1ed9 quy\u1ec1n l\u1ee3i g\u00f3i Unranked",
    "L\u01b0u t\u1ed1i \u0111a 15 b\u1ed9 \u0111\u1ec1, t\u1ed1i \u0111a 200 c\u00e2u/b\u1ed9 \u0111\u1ec1",
    "AI Converter t\u1ed1i \u0111a 20 \u1ea3nh/l\u1ea7n + xu\u1ea5t file Excel chu\u1ea9n kh\u00f4ng gi\u1edbi h\u1ea1n",
    "M\u1edf kh\u00f3a L\u00e0m l\u1ea1i c\u00e2u sai (S\u1ed5 tay sai), Thi th\u1eed & L\u1ecbch s\u1eed luy\u1ec7n \u0111\u1ec1"
  ],
  silver: [
    "To\u00e0n b\u1ed9 quy\u1ec1n l\u1ee3i g\u00f3i Bronze",
    "L\u01b0u t\u1ed1i \u0111a 50 b\u1ed9 \u0111\u1ec1, t\u1ed1i \u0111a 500 c\u00e2u/b\u1ed9 \u0111\u1ec1",
    "M\u1edf kh\u00f3a Creator Studio n\u00e2ng cao (Streak, Redemption, th\u1eddi gian t\u1eebng c\u00e2u, \u0111\u1ea3o \u0111\u1ec1)",
    "H\u1ed7 tr\u1ee3 AI gi\u1ea3i th\u00edch \u0111\u00e1p \u00e1n & Ch\u1ebf \u0111\u1ed9 ki\u1ec3m duy\u1ec7t song song (Split-Screen Review)"
  ],
  gold: [
    "To\u00e0n b\u1ed9 quy\u1ec1n l\u1ee3i g\u00f3i Silver",
    "Kh\u00f4ng gi\u1edbi h\u1ea1n s\u1ed1 l\u01b0\u1ee3ng b\u1ed9 \u0111\u1ec1 & s\u1ed1 c\u00e2u h\u1ecfi",
    "M\u1edf kh\u00f3a G\u1ed9p th\u00eam v\u00e0o b\u1ed9 \u0111\u1ec1 c\u00f3 s\u1eb5n khi Import",
    "M\u1edf kh\u00f3a AI Ki\u1ec3m tra ch\u00e9o \u0111\u00e1p \u00e1n (Double-Check) h\u00e0ng lo\u1ea1t & l\u1ecdc c\u00e2u nghi ng\u1edd sai"
  ],
  diamond: [
    "To\u00e0n b\u1ed9 quy\u1ec1n l\u1ee3i g\u00f3i Gold (kh\u00f4ng gi\u1edbi h\u1ea1n m\u1ecdi t\u00ednh n\u0103ng)",
    "\u01afu ti\u00ean ch\u1ebf \u0111\u1ed9 AI Ch\u00ednh x\u00e1c cao cho \u0111\u1ec1 To\u00e1n/L\u00fd/H\u00f3a/Ti\u1ebfng Anh ph\u1ee9c t\u1ea1p",
    "Xu\u1ea5t b\u00e1o c\u00e1o th\u1ed1ng k\u00ea h\u1ecdc t\u1eadp chi ti\u1ebft & sao l\u01b0u/\u0111\u1ed3ng b\u1ed9 Kho \u0111\u1ec1",
    "Huy hi\u1ec7u Diamond VIP n\u1ed5i b\u1eadt tr\u00ean h\u1ed3 s\u01a1 & h\u1ed7 tr\u1ee3 \u01b0u ti\u00ean 1-1"
  ]
};

const state = {
  user: null,
  sessionGen: 0,
  backendOnline: false,
  tab: "dashboard",
  decks: [],
  manifestDecks: [],
  filterTag: "all",
  deckQuery: "",
  deckPage: 1,
  histQuery: "",
  histPage: 1,
  chartRange: "week",
  session: null,
  timerId: null,
  flash: null,
  palFilter: null,
  importResult: null,
  pending: null,
  confirmCb: null,
  checkout: null,
  rejectReqId: null,
  adminTab: "requests",
  adminStatusFilter: "all",
  adminPlanFilter: "all",
  adminQuery: "",
  adminMemberQuery: "",
  adminMemberSort: "newest",
  registeredSessionEmail: "",
  adminStorageDriver: null,
  adminNotificationLogs: []
};

/* ------------------------------ Utilities ------------------------------ */
function $(id) { return document.getElementById(id); }
function esc(s) {
  if (window.UETCore && typeof window.UETCore.esc === "function") return window.UETCore.esc(s);
  return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function sanitizeAllowedHtml(raw) {
  let s = esc(raw);
  s = s.replace(/&lt;(\/?)(u|b|i|strong|em|sup|sub)&gt;/gi, "<$1$2>");
  s = s.replace(/&lt;br\s*\/?&gt;/gi, "<br>");
  return s;
}
function safeImageUrl(raw) {
  const s = String(raw === null || raw === undefined ? "" : raw).trim();
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  if (/^blob:/i.test(s)) return s;
  try {
    const u = new URL(s, location.origin);
    if (u.protocol === "https:" || u.protocol === "http:") return u.href;
  } catch (e) { /* invalid url */ }
  return "";
}
function renderRich(raw) {
  const str = String(raw === null || raw === undefined ? "" : raw);
  if (!str) return "";
  const tokens = [];
  const replaced = str.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, function (match, blockTex, inlineTex) {
    const idx = tokens.length;
    const isBlock = blockTex !== undefined;
    const tex = (isBlock ? blockTex : inlineTex).trim();
    let html = "";
    if (typeof katex !== "undefined" && typeof katex.renderToString === "function") {
      try {
        html = katex.renderToString(tex, { displayMode: isBlock, throwOnError: false, strict: false, trust: false });
      } catch (e) { html = "<code>" + esc(match) + "</code>"; }
    } else {
      html = "<code>" + esc(match) + "</code>";
    }
    tokens.push(html);
    return "%%KATEX_" + idx + "%%";
  });
  let safe = sanitizeAllowedHtml(replaced);
  safe = safe.replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/(^|[\s(>])\*([^*\n]+?)\*(?=[\s.,!?;:)<]|$)/g, "$1<em>$2</em>");
  safe = safe.replace(/\n/g, "<br>");
  safe = safe.replace(/%%KATEX_(\d+)%%/g, function (_, i) { return tokens[Number(i)] || ""; });
  return safe;
}
function setText(id, t) { const el = $(id); if (el) el.textContent = t; }
function setHTML(id, h) { const el = $(id); if (el) el.innerHTML = h; }
function toggleEl(id, show) { const el = $(id); if (el) el.classList.toggle("hidden", !show); }
function on(id, evt, fn) { const el = $(id); if (el) el.addEventListener(evt, fn); }
function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
function fmtMoney(n) { return Number(n || 0).toLocaleString("vi-VN") + "\u0111"; }
function fmtDate(v) {
  try { const d = new Date(v); return isNaN(d.getTime()) ? "" : d.toLocaleDateString("vi-VN"); } catch (e) { return ""; }
}
function fmtDateTime(v) {
  try { const d = new Date(v); return isNaN(d.getTime()) ? "" : d.toLocaleString("vi-VN"); } catch (e) { return ""; }
}

// Older installations used unqualified keys. Bind them only to the session
// already present at first boot. Unknown originals stay untouched for export.
const legacyOwnerKey = "uet.storage.originalOwner.v1";
let legacyOwner="";
try {
  const current=JSON.parse(localStorage.getItem(KEYS.auth)||"null");
  if (localStorage.getItem(legacyOwnerKey)===null && (current || localStorage.getItem(KEYS.decks) || localStorage.getItem(KEYS.quizzes))) {
    localStorage.setItem(legacyOwnerKey,current?.email?.toLowerCase() || "unassigned");
  }
  legacyOwner=localStorage.getItem(legacyOwnerKey)||"";
} catch { /* storage errors remain visible on save */ }
function storageKey(key) {
  if (!SYNCED_KEYS.includes(key) && !/^(uet_lms_|vocabStudio\.|ai_tutor_studio_sessions)/.test(key)) return key;
  const email=state.user?.email?.toLowerCase() || "guest";
  return legacyOwner===email ? key : "uet.account."+email+"."+key;
}
function loadJSON(key, fb) {
  try {
    const raw = localStorage.getItem(storageKey(key));
    if (raw === null || raw === undefined) return fb;
    const v = JSON.parse(raw);
    return v === null || v === undefined ? fb : v;
  } catch (e) { return fb; }
}
function loadObj(key) { const v = loadJSON(key, {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
function loadArr(key) { const v = loadJSON(key, []); return Array.isArray(v) ? v : []; }
const SYNCED_KEYS = [
  KEYS.decks, KEYS.mistakes, KEYS.history, KEYS.quizzes, KEYS.progress, KEYS.stats, KEYS.pins, KEYS.profiles, KEYS.customSubjects,
  "uet_lms_students", "uet_lms_assignments", "uet_lms_submissions", "uet_lms_feedback_rules"
];
function saveJSON(key, value, localOnly) {
  try {
    const serialized = JSON.stringify(value);
    const target=storageKey(key);
    localStorage.setItem(target, serialized);
    if (localStorage.getItem(target) !== serialized) throw Error("Ghi không khớp");
    if (!localOnly && state.user && SYNCED_KEYS.indexOf(key) !== -1 && window.UETCloud && window.UETCloud.cloudStorageService) {
      window.UETCloud.cloudStorageService.scheduleSync();
    }
    return true;
  } catch (e) { showToast("Kh\u00f4ng th\u1ec3 l\u01b0u d\u1eef li\u1ec7u v\u00e0o tr\u00ecnh duy\u1ec7t (b\u1ed9 nh\u1edb \u0111\u1ea7y ho\u1eb7c b\u1ecb ch\u1eb7n).", "error"); return false; }
}
function removeKey(key) { try { localStorage.removeItem(storageKey(key)); } catch (e) { /* b\u1ecf qua */ } }

function showToast(msg, type, action) {
  const box = $("toastContainer");
  if (!box) return;
  const t = document.createElement("div");
  t.className = "toast " + (type || "info");
  const curLang = typeof getLang === "function" ? getLang() : "vi";
  const sp = document.createElement("span");
  sp.textContent = typeof translateString === "function" ? translateString(String(msg || ""), curLang) : msg;
  if (!action) {
    const duplicate = Array.from(box.children).find(el =>
      el.className === t.className && el.childElementCount === 1 && el.textContent === sp.textContent);
    if (duplicate) {
      clearTimeout(duplicate.toastTimer);
      duplicate.toastTimer = setTimeout(() => duplicate.remove(), 4200);
      return;
    }
  }
  t.appendChild(sp);
  if (action && action.label && typeof action.onClick === "function") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-act";
    btn.textContent = typeof translateString === "function" ? translateString(String(action.label || ""), curLang) : action.label;
    btn.addEventListener("click", function () { action.onClick(); if (t.parentNode) t.parentNode.removeChild(t); });
    t.appendChild(btn);
  }
  box.appendChild(t);
  t.toastTimer = setTimeout(() => t.remove(), action ? 6500 : 4200);
}
function anyModalOpen() { return !!document.querySelector(".modal-overlay:not(.hidden)"); }
function openModal(id) {
  const m = $(id);
  if (!m) return;
  m.classList.remove("hidden");
  document.body.classList.add("modal-open");
  if (typeof applyI18n === "function") applyI18n(m);
}
function closeModal(id) {
  if (id === "checkoutModal" && typeof stopCheckoutPolling === "function") stopCheckoutPolling();
  const m = $(id); if (m) m.classList.add("hidden");
  if (!anyModalOpen()) document.body.classList.remove("modal-open");
}
function showConfirm(title, msg, onConfirm, okLabel) {
  const curLang = typeof getLang === "function" ? getLang() : "vi";
  const tr = function (s) { return typeof translateString === "function" ? translateString(String(s || ""), curLang) : s; };
  setText("confirmTitle", tr(title));
  setText("confirmMsg", tr(msg));
  setText("confirmOk", tr(okLabel || "X\u00e1c nh\u1eadn"));
  state.confirmCb = typeof onConfirm === "function" ? onConfirm : null;
  openModal("confirmModal");
}
function shuffleArray(arr, random = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function downloadBlob(blob, filename) {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  } catch (e) { showToast("Kh\u00f4ng th\u1ec3 t\u1ea3i file xu\u1ed1ng.", "error"); }
}
function fileSafe(name) { return String(name || "de").replace(/[\\/:*?"<>|]+/g, "_").trim().slice(0, 80) || "de"; }

function paginate(arr, page) {
  const pages = Math.max(1, Math.ceil(arr.length / PAGE_SIZE));
  const p = clamp(page, 1, pages);
  return { items: arr.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE), page: p, pages: pages };
}
function renderPager(id, key, page, pages) {
  let h = '<button type="button" data-pager="' + key + '" data-page="' + (page - 1) + '"' + (page <= 1 ? " disabled" : "") + ' aria-label="Trang tr\u01b0\u1edbc">&lt;</button>';
  for (let i = 1; i <= pages; i++) {
    h += '<button type="button" data-pager="' + key + '" data-page="' + i + '" class="' + (i === page ? "active" : "") + '">' + i + "</button>";
  }
  h += '<button type="button" data-pager="' + key + '" data-page="' + (page + 1) + '"' + (page >= pages ? " disabled" : "") + ' aria-label="Trang sau">&gt;</button>';
  setHTML(id, h);
}

/* ------------------------------ Optional Local Backend Sync ------------------------------ */
function authHeaders() {
  const h = { "Content-Type": "application/json" };
  if (state.user) {
    if (state.user.credential) h["Authorization"] = "Bearer " + state.user.credential;
    h["X-User-Email"] = state.user.email;
  }
  return h;
}
async function apiCall(path, method, body) {
  try {
    const res = await fetch(path, {
      method: method || "GET",
      headers: authHeaders(),
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store"
    });
    const ct = String((res.headers && res.headers.get && res.headers.get("content-type")) || "").toLowerCase();
    // If static host rewrote /api/* to HTML or returned 404 / 405 / 5xx, fall back gracefully to localStorage
    if (res.status === 404 || res.status === 405 || res.status >= 500 || ct.indexOf("application/json") === -1) {
      state.backendOnline = false;
      return null;
    }
    const data = await res.json().catch(function () { return null; });
    if (!data) {
      state.backendOnline = false;
      return null;
    }
    state.backendOnline = true;
    if (!res.ok) return { _err: data.error || ("HTTP " + res.status), _status: res.status };
    return data;
  } catch (e) {
    state.backendOnline = false;
    return null;
  }
}

function mergeRemoteBillingSnap(snap) {
  if (!snap || snap._err) return false;
  let changed = false;
  const revoked = (snap.revokedSubscriptions && typeof snap.revokedSubscriptions === "object") ? snap.revokedSubscriptions : {};
  const delVouchers = (snap.deletedVouchers && typeof snap.deletedVouchers === "object") ? snap.deletedVouchers : {};

  if (snap.subscriptions && typeof snap.subscriptions === "object") {
    const localSubs = loadObj(KEYS.subs);
    const mergedSubs = Object.assign({}, localSubs);
    Object.keys(revoked).forEach(function (em) {
      const k = String(em || "").toLowerCase();
      if (mergedSubs[k] && (Number(mergedSubs[k].since) || 0) <= Number(revoked[em])) {
        delete mergedSubs[k];
        changed = true;
      }
    });
    Object.keys(snap.subscriptions).forEach(function (em) {
      const k = String(em || "").toLowerCase();
      const s = snap.subscriptions[em];
      if (s && typeof s === "object" && s.tier) {
        if (!mergedSubs[k] || JSON.stringify(mergedSubs[k]) !== JSON.stringify(s)) {
          mergedSubs[k] = s;
          changed = true;
        }
      }
    });
    saveJSON(KEYS.subs, mergedSubs);
  }

  if (Array.isArray(snap.payment_requests)) {
    // Authoritative server sync: replace local cache with live server payment_requests so rejected/stale pending records never persist
    const prevReqsJson = JSON.stringify(loadArr(KEYS.payReqs));
    const serverReqs = snap.payment_requests.filter(function (r) { return r && r.id; }).sort(function (a, b) {
      return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
    });
    if (prevReqsJson !== JSON.stringify(serverReqs)) changed = true;
    saveJSON(KEYS.payReqs, serverReqs);
  }

  if (snap.paymentConfig && typeof snap.paymentConfig === "object" && snap.paymentConfig.accountNo) {
    saveJSON(KEYS.payCfg, snap.paymentConfig);
  }

  if (Array.isArray(snap.vouchers)) {
    const localVouchers = loadArr(KEYS.vouchers).filter(function (v) {
      return v && v.code && !delVouchers[String(v.code).toUpperCase()];
    });
    const vMap = {};
    localVouchers.forEach(function (v) { vMap[String(v.code).toUpperCase()] = { code: String(v.code).toUpperCase(), discountPercent: Number(v.discountPercent) }; });
    snap.vouchers.forEach(function (v) {
      if (v && v.code && !delVouchers[String(v.code).toUpperCase()]) {
        vMap[String(v.code).toUpperCase()] = { code: String(v.code).toUpperCase(), discountPercent: Number(v.discountPercent) };
      }
    });
    const mergedVouchers = Object.keys(vMap).map(function (c) { return vMap[c]; });
    if (JSON.stringify(loadArr(KEYS.vouchers)) !== JSON.stringify(mergedVouchers)) changed = true;
    saveJSON(KEYS.vouchers, mergedVouchers);
  }

  if (snap.userApis && typeof snap.userApis === "object") {
    const revApis = (snap.revokedUserApis && typeof snap.revokedUserApis === "object") ? snap.revokedUserApis : {};
    const localApis = loadObj(KEYS.userApis);
    const mergedApis = {};
    // Scrub any legacy raw keys from browser localStorage (Zero Client Exposure)
    Object.keys(localApis).forEach(function (em) {
      const k = String(em || "").toLowerCase();
      const it = localApis[em];
      if (it && typeof it === "object" && it.maskedKey) {
        mergedApis[k] = {
          email: k,
          maskedKey: String(it.maskedKey),
          model: String(it.model || "gemini-2.5-flash"),
          assignedBy: it.assignedBy || ADMIN_EMAIL,
          updatedAt: it.updatedAt || "",
          ts: Number(it.ts) || 0
        };
      }
    });
    Object.keys(revApis).forEach(function (em) {
      const k = String(em || "").toLowerCase();
      if (mergedApis[k] && (Number(mergedApis[k].ts) || 0) <= Number(revApis[em])) {
        delete mergedApis[k];
        changed = true;
      }
    });
    Object.keys(snap.userApis).forEach(function (em) {
      const k = String(em || "").toLowerCase();
      const item = snap.userApis[em];
      if (item && typeof item === "object" && (item.maskedKey || item.apiKey)) {
        const safeItem = {
          email: k,
          maskedKey: String(item.maskedKey || maskApiKeyDisplay(item.apiKey || "")),
          model: String(item.model || "gemini-2.5-flash"),
          assignedBy: item.assignedBy || ADMIN_EMAIL,
          updatedAt: item.updatedAt || "",
          ts: Number(item.ts) || 0
        };
        if (!mergedApis[k] || JSON.stringify(mergedApis[k]) !== JSON.stringify(safeItem)) {
          mergedApis[k] = safeItem;
          changed = true;
        }
      }
    });
    saveJSON(KEYS.userApis, mergedApis);
  }
  if (snap.registeredUsers && typeof snap.registeredUsers === "object") {
    const localUsers = loadObj(KEYS.users);
    const mergedUsers = Object.assign({}, localUsers);
    Object.keys(snap.registeredUsers).forEach(function (em) {
      const k = String(em || "").trim().toLowerCase();
      const u = snap.registeredUsers[em];
      if (k && u && typeof u === "object") {
        if (!mergedUsers[k] || JSON.stringify(mergedUsers[k]) !== JSON.stringify(u)) {
          mergedUsers[k] = Object.assign({}, mergedUsers[k] || {}, u, { email: k });
          changed = true;
        }
      }
    });
    saveJSON(KEYS.users, mergedUsers);
  }
  if (snap.storageDriver && typeof snap.storageDriver === "object") {
    state.adminStorageDriver = snap.storageDriver;
  }
  if (Array.isArray(snap.notificationLogs)) {
    state.adminNotificationLogs = snap.notificationLogs;
  }
  return changed;
}

function recordLocalUserLogin(user, bumpLogin) {
  if (!user || !user.email) return null;
  const em = String(user.email).trim().toLowerCase();
  const users = loadObj(KEYS.users);
  const nowIso = new Date().toISOString();
  const existing = users[em];
  if (!existing) {
    users[em] = {
      uid: user.uid || em,
      email: em,
      name: String(user.name || em.split("@")[0]).trim(),
      picture: String(user.picture || "").trim(),
      createdAt: nowIso,
      lastLoginAt: nowIso,
      loginCount: 1
    };
  } else {
    if (user.name && String(user.name).trim()) existing.name = String(user.name).trim();
    if (user.picture && String(user.picture).trim()) existing.picture = String(user.picture).trim();
    if (bumpLogin) {
      existing.lastLoginAt = nowIso;
      existing.loginCount = (Number(existing.loginCount) || 1) + 1;
    }
  }
  saveJSON(KEYS.users, users);
  return users[em];
}

async function syncWithBackend() {
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    const ct = String((res.headers && res.headers.get && res.headers.get("content-type")) || "").toLowerCase();
    if (!res.ok || ct.indexOf("application/json") === -1) {
      state.backendOnline = false;
      return false;
    }
    const health = await res.json().catch(function () { return null; });
    if (!health || health.ok !== true) {
      state.backendOnline = false;
      return false;
    }
    state.backendOnline = true;
    if (state.user && state.user.email) {
      const curEm = String(state.user.email).trim().toLowerCase();
      if (state.registeredSessionEmail !== curEm) {
        // Await registration BEFORE billing/sync to avoid parallel race conditions & let Vercel finish SMTP delivery
        const regResp = await apiCall("/api/users/register", "POST", {
          uid: state.user.uid || curEm,
          email: curEm,
          name: state.user.name,
          picture: state.user.picture
        });
        if (regResp && !regResp._err) {
          state.registeredSessionEmail = curEm;
        }
      }
    }
    const localUsers = loadObj(KEYS.users);
    const curUserRec = state.user && state.user.email ? (localUsers[state.user.email.toLowerCase()] || state.user) : undefined;
    const payload = {
      currentUser: curUserRec,
      registeredUsers: isAdmin() ? localUsers : undefined,
      subscriptions: loadObj(KEYS.subs),
      payment_requests: isAdmin() ? loadArr(KEYS.payReqs) : undefined,
      vouchers: loadArr(KEYS.vouchers),
      paymentConfig: isAdmin() ? loadObj(KEYS.payCfg) : undefined
    };
    const snap = await apiCall("/api/billing/sync", "POST", payload) || await apiCall("/api/billing/state", "GET");
    return mergeRemoteBillingSnap(snap);
  } catch (e) {
    state.backendOnline = false;
    return false;
  }
}

function getAssignedApiForEmail(email) {
  const em = String(email || "").trim().toLowerCase();
  if (!em) return null;
  const all = loadObj(KEYS.userApis);
  const item = all[em];
  if (!item || typeof item !== "object") return null;
  const masked = item.maskedKey || (item.apiKey ? maskApiKeyDisplay(item.apiKey) : "");
  return masked ? { email: em, maskedKey: masked, model: item.model || "gemini-2.5-flash", updatedAt: item.updatedAt || "", ts: Number(item.ts) || 0 } : null;
}
function getActiveUserAssignedApi() {
  return (state.user && state.user.email) ? getAssignedApiForEmail(state.user.email) : null;
}

/* ------------------------------ Tiers & Rank Enforcement ------------------------------ */
function isAdmin() {
  return !!(state.user && isAdminUser(state.user.email));
}
function assertAdmin() {
  if (!isAdmin()) {
    showToast("Truy c\u1eadp b\u1ecb t\u1eeb ch\u1ed1i! Ch\u1ec9 t\u00e0i kho\u1ea3n qu\u1ea3n tr\u1ecb phamduchieurobotics@gmail.com m\u1edbi c\u00f3 quy\u1ec1n th\u1ef1c hi\u1ec7n thao t\u00e1c n\u00e0y.", "error");
    return false;
  }
  return true;
}
function getActiveSub(email) {
  const s = loadObj(KEYS.subs)[String(email || "").trim().toLowerCase()];
  if (!s || typeof s !== "object") return null;
  const rank = TIER_ORDER.indexOf(s.tier);
  if (rank < 1) return null;
  if (s.tier === "unranked") return s;
  if (!(Number(s.expires) > Date.now())) return null;
  return s;
}
function currentTier() {
  if (!state.user) return "none";
  if (isAdmin()) {
    const s = getActiveSub(state.user.email);
    return s ? s.tier : "diamond";
  }
  const s = getActiveSub(state.user.email);
  return s ? s.tier : "none";
}
function tierRank() { return TIER_ORDER.indexOf(currentTier()); }
function effectiveLimits() {
  if (isAdmin()) return TIERS.diamond;
  const t = currentTier();
  return TIERS[t] || TIERS.unranked;
}
function can(feature) {
  if (isAdmin()) return true;
  const req = FEATURE_MIN[feature];
  if (req === undefined) return true;
  return tierRank() >= req;
}
function promptUpgrade(msg) {
  showConfirm("N\u00e2ng c\u1ea5p h\u1ea1ng g\u00f3i", msg + " B\u1ea1n c\u00f3 mu\u1ed1n xem c\u00e1c g\u00f3i n\u00e2ng c\u1ea5p kh\u00f4ng?", function () { showTab("pricing"); }, "Xem g\u00f3i n\u00e2ng c\u1ea5p");
}
function requireFeature(feature) {
  if (can(feature)) return true;
  const minRank = FEATURE_MIN[feature] || 2;
  const minTierName = TIERS[TIER_ORDER[minRank]] ? TIERS[TIER_ORDER[minRank]].name : "cao h\u01a1n";
  promptUpgrade("T\u00ednh n\u0103ng \"" + FEATURE_NAME[feature] + "\" y\u00eau c\u1ea7u g\u00f3i " + minTierName + " tr\u1edf l\u00ean.");
  return false;
}

/* ------------------------------ Authentication ------------------------------ */
function decodeJwtPayload(token) {
  try {
    if (typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length < 2) return null;
    let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4 !== 0) b64 += "=";
    const json = decodeURIComponent(atob(b64).split("").map(function (c) {
      return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(""));
    return JSON.parse(json);
  } catch (e) { return null; }
}
function isValidEmail(email) { return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()); }
function showLoginError(msg) { const b = $("loginError"); if (b) { b.textContent = msg; b.classList.remove("hidden"); } }
function hideLoginError() { toggleEl("loginError", false); }

function handleGoogleLogin(response) {
  try {
    const cred = response && response.credential;
    const payload = decodeJwtPayload(cred);
    if (payload && payload.email_verified === true && typeof payload.email === "string" && payload.email.trim().length > 0) {
      const user = {
        uid: payload.sub || payload.email.trim().toLowerCase(),
        email: payload.email.trim().toLowerCase(),
        name: typeof payload.name === "string" && payload.name ? payload.name : payload.email,
        picture: typeof payload.picture === "string" ? payload.picture : "",
        exp: typeof payload.exp === "number" ? payload.exp : Math.floor(Date.now() / 1000) + 3600,
        credential: cred
      };
      if (!saveJSON(KEYS.auth, user)) return;
      if (localStorage.getItem(legacyOwnerKey)===null) localStorage.setItem(legacyOwnerKey,"unassigned");
      recordLocalUserLogin(user, true);
      hideLoginError();
      location.reload();
    } else {
      showLoginError("\u0110\u0103ng nh\u1eadp th\u1ea5t b\u1ea1i! T\u00e0i kho\u1ea3n Google ch\u01b0a \u0111\u01b0\u1ee3c x\u00e1c minh email. Vui l\u00f2ng th\u1eed l\u1ea1i b\u1eb1ng t\u00e0i kho\u1ea3n kh\u00e1c.");
    }
  } catch (e) { showLoginError("\u0110\u0103ng nh\u1eadp th\u1ea5t b\u1ea1i. Vui l\u00f2ng th\u1eed l\u1ea1i."); }
}

function loadStoredAuth() {
  const u = loadJSON(KEYS.auth, null);
  if (!u || typeof u !== "object") return null;
  if (!isValidEmail(u.email)) { removeKey(KEYS.auth); return null; }
  if (typeof u.exp !== "number" || u.exp * 1000 <= Date.now()) { removeKey(KEYS.auth); return null; }
  return {
    uid: u.uid || u.email.trim().toLowerCase(),
    email: u.email.trim().toLowerCase(),
    name: u.name || u.email,
    picture: u.picture || "",
    exp: u.exp,
    credential: u.credential || ""
  };
}

function initGoogle() {
  if (state.user) return;
  let tries = 0;
  const timer = setInterval(function () {
    if (state.user) { clearInterval(timer); return; }
    tries++;
    if (typeof google !== "undefined" && google.accounts && google.accounts.id) {
      clearInterval(timer);
      try {
        google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: handleGoogleLogin, auto_select: false });
        const wrap = $("googleBtnWrap");
        if (wrap) google.accounts.id.renderButton(wrap, { theme: "outline", size: "large", text: "signin_with", locale: "vi", width: 280 });
      } catch (e) { showLoginError("Kh\u00f4ng th\u1ec3 kh\u1edfi t\u1ea1o \u0111\u0103ng nh\u1eadp Google. Vui l\u00f2ng t\u1ea3i l\u1ea1i trang."); }
    } else if (tries > 100) {
      clearInterval(timer);
      showLoginError("Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c d\u1ecbch v\u1ee5 \u0111\u0103ng nh\u1eadp Google. Vui l\u00f2ng ki\u1ec3m tra k\u1ebft n\u1ed1i m\u1ea1ng v\u00e0 t\u1ea3i l\u1ea1i trang.");
    }
  }, 100);
}

function closeDropdown() {
  toggleEl("userDropdown", false);
  const b = $("userMenuBtn"); if (b) b.setAttribute("aria-expanded", "false");
}
function closeDrawer() {
  toggleEl("mobileDrawer", false);
  toggleEl("drawerBackdrop", false);
  const b = $("hamburgerBtn"); if (b) b.setAttribute("aria-expanded", "false");
}
function enterGuestShareMode() {
  toggleEl("loginView", false);
  toggleEl("appShell", true);
  toggleEl("navTabs", true);
  toggleEl("hamburgerBtn", true);
  updateChrome();
}

function normalizeAuthEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  const parts = clean.split("@");
  if (parts.length === 2 && (parts[1] === "gmail.com" || parts[1] === "googlemail.com")) {
    return parts[0].replace(/\./g, "") + "@gmail.com";
  }
  return clean;
}
function getSessionStamp(user) {
  const u = user === undefined ? state.user : user;
  if (!u || typeof u !== "object") return null;
  const uid = String(u.uid || "").trim();
  const email = normalizeAuthEmail(u.email || "");
  if (!uid && !email) return null;
  return { gen: state.sessionGen || 0, uid: uid, email: email };
}
function isSameSession(stamp, user) {
  const u = user === undefined ? state.user : user;
  if (!stamp || !u || typeof u !== "object") return false;
  return (state.sessionGen || 0) === stamp.gen &&
    String(u.uid || "").trim() === stamp.uid &&
    normalizeAuthEmail(u.email || "") === stamp.email;
}
function refreshUserSession(nextUser) {
  if (!nextUser || typeof nextUser !== "object") return false;
  const cur = state.user;
  const samePrincipal = cur &&
    String(cur.uid || "").trim() === String(nextUser.uid || "").trim() &&
    normalizeAuthEmail(cur.email || "") === normalizeAuthEmail(nextUser.email || "");
  if (samePrincipal) {
    state.user = Object.assign({}, cur, nextUser);
    saveJSON(KEYS.auth, state.user);
    return true;
  }
  onAuthenticated(nextUser);
  return false;
}

function onAuthenticated(user) {
  state.sessionGen = (state.sessionGen || 0) + 1;
  state.user = user;
  recordLocalUserLogin(user, false);
  renderUserChrome();
  toggleEl("userChip", true);
  toggleEl("navTabs", true);
  toggleEl("hamburgerBtn", true);
  toggleEl("topbarDivider", true);
  toggleEl("topbarPageTitle", true);
  toggleEl("syncStatusChip", true);
  toggleEl("tierBadge", true);
  toggleEl("loginView", false);
  toggleEl("appShell", true);
  updateChrome();
  const initialPath = (window.location.pathname || "/") + (window.location.search || "");
  navigateTo(initialPath, { replace: true, initializing:true });
  initAppData();
}

function logout() {
  state.sessionGen = (state.sessionGen || 0) + 1;
  Features.cancel();
  window.UETConverter?.cancel();
  stopTimer();
  closeDropdown();
  closeDrawer();
  state.session = null; state.flash = null; state.user = null; state.checkout = null;
  state.decks = []; state.deckIndex=new Map(); state.manifestDecks = [];
  state.registeredSessionEmail = ""; state.adminStorageDriver = null; state.adminNotificationLogs = [];
  if (typeof sysKeysState !== "undefined") {
    sysKeysState.loaded = false; sysKeysState.keys = []; sysKeysState.envKeys = []; sysKeysState.preview = null; sysKeysState.rawDraft = "";
  }
  if (window.UETConverter && typeof window.UETConverter.resetAdminVerifyCache === "function") {
    window.UETConverter.resetAdminVerifyCache();
  }
  if (window.UETCloud && window.UETCloud.cloudStorageService && typeof window.UETCloud.cloudStorageService.resetSession === "function") {
    window.UETCloud.cloudStorageService.resetSession();
  }
  removeKey(KEYS.auth);
  location.replace("/");
  try { if (typeof google !== "undefined" && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) { /* b\u1ecf qua */ }
  ["userChip", "navTabs", "hamburgerBtn", "topbarDivider", "topbarPageTitle", "syncStatusChip", "tierBadge", "appShell"].forEach(function (id) { toggleEl(id, false); });
  document.body.classList.remove("focus-mode");
  toggleEl("loginView", true);
  hideLoginError();
  document.title = "\u0110\u0103ng nh\u1eadp | AI Tutor";
  ["configModal", "importModal", "checkoutModal", "profileModal", "confirmModal", "rejectModal", "receiptModal"].forEach(closeModal);
}

/* ------------------------------ Data & Decks ------------------------------ */
function normalizeQuestion(q, i) {
  try {
    if (!q || typeof q !== "object") return null;
    const rawInstr = typeof q.instruction === "string" ? q.instruction.trim() : "";
    const text = String(q.text === undefined || q.text === null ? "" : q.text).trim() || rawInstr.replace(/\*\*/g, "").trim();
    if (!text) return null;
    const rawQType = String(q.qType || q.type || "").toUpperCase();
    const isNonMcq = rawQType === "TF_GROUP" || rawQType === "SHORT_ANSWER" || rawQType === "ORDERING" || rawQType === "ESSAY";
    const t = parseInt(q.time, 10);
    const baseMeta = {
      ...q,
      id: q.id !== undefined && q.id !== null && String(q.id) ? String(q.id) : "q_" + Date.now() + "_" + i,
      text: text,
      time: t >= 0 && !isNaN(t) ? (t === 0 ? 0 : t) : 30,
      image: typeof q.image === "string" ? q.image.trim() : "",
      explanation: typeof q.explanation === "string" ? q.explanation.trim() : "",
      instruction: rawInstr,
      contextId: typeof q.contextId === "string" ? q.contextId.trim() : "",
      context: typeof q.context === "string" ? q.context.trim() : "",
      level: typeof q.level === "string" ? q.level.trim() : "",
      tag: typeof q.tag === "string" ? q.tag.trim() : ""
    };

    if (isNonMcq) {
      const tfStatements = Array.isArray(q.tfStatements) ? q.tfStatements.slice() : [];
      const tfAnswers = (q.tfAnswers && typeof q.tfAnswers === "object") ? Object.assign({}, q.tfAnswers) : {};
      const answerText = String(q.answerText??"").trim();
      if (rawQType === "TF_GROUP" && tfStatements.length === 0) return null;
      return Object.assign(baseMeta, {
        qType: rawQType,
        type: rawQType,
        options: Array.isArray(q.options) ? q.options.map(function (o) { return String(o == null ? "" : o).trim(); }).filter(Boolean) : [],
        correct: Array.isArray(q.correct) ? q.correct.slice() : [],
        tfStatements: tfStatements,
        tfAnswers: tfAnswers,
        answerText: answerText
      });
    }

    if (!Array.isArray(q.options)) return null;
    const options=[],mapping=new Map();
    q.options.forEach((v,i)=>{
      const text=String(v??"").trim();
      if(text){mapping.set(i,options.length);options.push(text);}
    });
    if(Array.isArray(q.optionIds) && q.optionIds.length===q.options.length)baseMeta.optionIds=[...mapping.keys()].map(i=>q.optionIds[i]);
    if (options.length < 2 || options.length > 5) return null;
    if(!["MCQ","single","multiple","Checkbox","Multiple Choice",undefined].includes(q.qType || q.type))return null;
    if(!Array.isArray(q.correct) || q.correct.some(c=>!Number.isInteger(c) && !(typeof c==="string" && /^\d+$/.test(c))))return null;
    if(new Set(q.correct.map(Number)).size!==q.correct.length || (["single","Multiple Choice"].includes(q.type) && q.correct.length!==1))return null;
    let correct = q.correct.map(c=>mapping.get(Number(c)));
    correct = Array.from(new Set(correct)).sort(function (a, b) { return a - b; });
    if (correct.length === 0 || correct.some(function (c) { return !Number.isInteger(c) || c < 0 || c >= options.length; })) return null;
    return Object.assign(baseMeta, {
      qType: "MCQ",
      type: q.type === "multiple" || String(q.type || "").toLowerCase() === "checkbox" || correct.length > 1 ? "multiple" : "single",
      options: options,
      correct: correct
    });
  } catch (e) { return null; }
}
function normalizeDeck(d, idx) {
  try {
    if (!d || typeof d !== "object" || !Array.isArray(d.questions)) return null;
    const questions = d.questions.map(normalizeQuestion).filter(Boolean);
    if (questions.length === 0) return null;
    return {
      id: d.id !== undefined && d.id !== null && String(d.id) ? String(d.id) : "deck_" + idx,
      title: String(d.title || "B\u1ed9 \u0111\u1ec1 kh\u00f4ng t\u00ean"),
      tag: String(d.tag || "Ch\u01b0a ph\u00e2n lo\u1ea1i"),
      gradeLevel: String(d.gradeLevel || d.grade_level || d.grade || ""),
      subject: String(d.subject || ""),
      createdAt: d.createdAt || "",
      updatedAt: d.updatedAt || "",
      isBuiltIn: false,
      questions: questions
    };
  } catch (e) { return null; }
}
function getUserDecks() { return loadArr(KEYS.decks).map(normalizeDeck).filter(Boolean); }

function migrateLegacyQuizzes() {
  try {
    const raw = loadArr(KEYS.quizzes);
    if (!Array.isArray(raw) || !raw.length) return [];
    let changed = false;
    const normalized = raw.map(function (q, idx) {
      if (!q || typeof q !== "object") { changed = true; return null; }
      const rawId = q.id !== undefined && q.id !== null && String(q.id).trim() !== ""
        ? String(q.id).trim()
        : ("qz_legacy_" + crypto.randomUUID());
      if (rawId !== q.id) changed = true;

      const rawQs = Array.isArray(q.questions) ? q.questions : (Array.isArray(q.items) ? q.items : []);
      if (!Array.isArray(q.questions)) changed = true;

      const isPub = typeof q.isPublic === "boolean"
        ? q.isPublic
        : (typeof q.is_public === "boolean"
          ? q.is_public
          : (q.visibility ? String(q.visibility).toLowerCase() !== "private" : true));
      if (typeof q.isPublic !== "boolean") changed = true;

      const explicitGrade = String(q.gradeLevel || q.grade_level || q.grade || "").trim();
      const explicitSubj = String(q.subject || "").trim();
      const tax = typeof CURRICULUM_CATALOG !== "undefined" && CURRICULUM_CATALOG
        ? CURRICULUM_CATALOG.detectTaxonomy({ title: q.title, tag: q.tag, gradeLevel: explicitGrade, subject: explicitSubj })
        : { gradeLevel: explicitGrade || "unclassified", subject: explicitSubj };

      const nextGrade = explicitGrade || tax.gradeLevel || "unclassified";
      const nextSubj = explicitSubj || tax.subject || "";
      if (q.gradeLevel !== nextGrade || q.subject !== nextSubj) changed = true;

      return Object.assign({}, q, {
        id: rawId,
        title: String(q.title || "Quiz kh\u00f4ng t\u00ean"),
        tag: String(q.tag || nextSubj || "T\u1ed5ng h\u1ee3p"),
        gradeLevel: nextGrade,
        subject: nextSubj,
        isPublic: isPub,
        shareCode: String(q.shareCode || q.share_code || ""),
        questions: rawQs
      });
    }).filter(Boolean);
    if (changed && normalized.length === raw.length) {
      const backupKey = KEYS.quizzes + ".before-v1." + (state.user?.email || "guest");
      if(localStorage.getItem(backupKey)===null && !saveJSON(backupKey,raw,true))return raw;
      if(!saveJSON(KEYS.quizzes,normalized,true))return raw;
    }
    return normalized;
  } catch (e) {
    console.warn("[AI Tutor] migrateLegacyQuizzes fallback:", e && e.message);
    return [];
  }
}

function rebuildDecks() {
  const seen = {}, result = [];
  const push = function (d, kind) { if (!d || seen[d.id]) return; seen[d.id] = true; d.kind = kind; result.push(d); };
  state.manifestDecks.forEach(function (d) { push(d, "manifest"); });
  getUserDecks().forEach(function (d) { push(d, "user"); });
  state.decks = result;
  state.deckIndex = new Map(result.map(d=>[String(d.id),d]));
}
function getDeck(id) {
  const sid = String(id == null ? "" : id);
  return state.deckIndex?.get(sid) || null;
}

async function initAppData() {
  window.__aiTutorInitDone = false;
  try {
    migrateLegacyQuizzes();
    rebuildDecks();
    renderTab();
    if (!state.user) return;
    try { await syncWithBackend(); } catch (e) { console.warn("[AI Tutor] syncWithBackend fallback:", e && e.message); }
    if (window.UETCloud && window.UETCloud.cloudStorageService) {
      try { await window.UETCloud.cloudStorageService.pull(); } catch (e) { console.warn("[AI Tutor] cloudStorageService.pull fallback:", e && e.message); }
    }
    migrateLegacyQuizzes();
    let vocabPromise = Promise.resolve();
    if (window.VocabStudio && typeof window.VocabStudio.onUserAuthenticated === "function") {
      try { vocabPromise = Promise.resolve(window.VocabStudio.onUserAuthenticated()); } catch (e) { /* handled */ }
    }
    try {
      const res = await fetch("/data/manifest.json", { cache: "no-cache" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data && Array.isArray(data.decks) ? data.decks : []);
      state.manifestDecks = list.map(normalizeDeck).filter(Boolean);
    } catch (e) { state.manifestDecks = []; }
    try { await vocabPromise; } catch (e) { /* handled */ }
    if (!state.user) return;
    rebuildDecks();
    renderTab();
  } finally {
    window.__aiTutorInitDone = true;
  }
}

function getPins() { return loadArr(KEYS.pins).map(String); }
function getStats() {
  const s = loadObj(KEYS.stats);
  return {
    attempts: Number.isFinite(s.attempts) ? s.attempts : 0,
    correct: Number.isFinite(s.correct) ? s.correct : 0,
    decks: s.decks && typeof s.decks === "object" && !Array.isArray(s.decks) ? s.decks : {}
  };
}
function deckProgressPct(deckId, progress = loadObj(KEYS.progress)) {
  const p = progress[deckId];
  if (!p || !Array.isArray(p.sessionQuestions) || p.sessionQuestions.length === 0) return 0;
  const done = p.submitted && typeof p.submitted === "object" ? Object.keys(p.submitted).length : 0;
  return clamp(Math.round(done / p.sessionQuestions.length * 100), 0, 100);
}
function isResumable(deckId, progress = loadObj(KEYS.progress)) {
  const p = progress[deckId];
  if (!p || !Array.isArray(p.sessionQuestions) || p.sessionQuestions.length === 0) return null;
  const done = p.submitted && typeof p.submitted === "object" ? Object.keys(p.submitted).length : 0;
  if (done >= p.sessionQuestions.length) return null;
  const valid = p.sessionQuestions.every(function (q) { return q && typeof q.text === "string" && Array.isArray(q.options) && Array.isArray(q.correct); });
  return valid ? { done: done, total: p.sessionQuestions.length } : null;
}
function mistakeCount() { return Object.keys(loadObj(KEYS.mistakes)).length; }

/* ------------------------------ SPA Router (History API) ------------------------------ */
const ROUTES = {
  "/": { tab: "dashboard", title: "T\u1ed5ng quan | AI Tutor" },
  "/dashboard": { tab: "dashboard", title: "T\u1ed5ng quan | AI Tutor" },
  "/practice": { tab: "study", title: "\u00d4n t\u1eadp & Thi | AI Tutor" },
  "/practice/session": { tab: "study", sub: "session", title: "\u0110ang l\u00e0m b\u00e0i | AI Tutor" },
  "/creator-studio": { tab: "studio", sub: "home", title: "Creator Studio | AI Tutor" },
  "/creator-studio/editor": { tab: "studio", sub: "editor", title: "Tr\u00ecnh so\u1ea1n th\u1ea3o Quiz | AI Tutor" },
  "/creator-studio/lobby": { tab: "studio", sub: "lobby", title: "C\u00e0i \u0111\u1eb7t Quiz | AI Tutor" },
  "/creator-studio/play": { tab: "studio", sub: "play", title: "\u0110ang ch\u01a1i Quiz | AI Tutor" },
  "/creator-studio/summary": { tab: "studio", sub: "summary", title: "T\u1ed5ng k\u1ebft Quiz | AI Tutor" },
  "/creator-studio/students": { tab: "studio", sub: "students", title: "H\u1ecdc sinh & L\u1edbp h\u1ecdc | AI Tutor" },
  "/creator-studio/assignments": { tab: "studio", sub: "assignments", title: "Giao b\u00e0i t\u1eadp | AI Tutor" },
  "/creator-studio/gradebook": { tab: "studio", sub: "gradebook", title: "S\u1ed5 \u0111i\u1ec3m & Ph\u00e2n t\u00edch | AI Tutor" },
  "/converter": { tab: "converter", sub: "upload", title: "AI Converter | AI Tutor" },
  "/converter/image": { tab: "converter", sub: "upload", title: "AI Converter | AI Tutor" },
  "/converter/markdown": { tab: "converter", sub: "upload", title: "AI Converter | AI Tutor" },
  "/converter/excel": { tab: "converter", sub: "upload", title: "AI Converter | AI Tutor" },
  "/converter/review": { tab: "converter", sub: "split", title: "Ki\u1ec3m duy\u1ec7t song song | AI Tutor" },
  "/vocab": { tab: "vocab", title: "Vocab Studio | AI Tutor" },
  "/vocab.html": { tab: "vocab", title: "Vocab Studio | AI Tutor" },
  "/flashcards": { tab: "flash", title: "L\u1eadt th\u1ebb | AI Tutor" },
  "/flashcards/play": { tab: "flash", sub: "play", title: "\u0110ang h\u1ecdc L\u1eadt th\u1ebb | AI Tutor" },
  "/mistakes": { tab: "mistake", title: "S\u1ed5 tay c\u00e2u hay sai | AI Tutor" },
  "/profile": { tab: "profile", title: "H\u1ed3 s\u01a1 c\u00e1 nh\u00e2n | AI Tutor" },
  "/pricing": { tab: "pricing", title: "G\u00f3i n\u00e2ng c\u1ea5p | AI Tutor" },
  "/api-settings": { tab: "api", title: "C\u00e0i \u0111\u1eb7t Gemini API | AI Tutor" },
  "/api-guide": { tab: "guide", title: "H\u01b0\u1edbng d\u1eabn l\u1ea5y API Key | AI Tutor" },
  "/backup": { tab: "backup", title: "Sao l\u01b0u & Kh\u00f4i ph\u1ee5c | AI Tutor" },
  "/admin": { tab: "admin", sub: "requests", title: "Qu\u1ea3n tr\u1ecb duy\u1ec7t \u0111\u01a1n | AI Tutor", adminOnly: true },
  "/admin/requests": { tab: "admin", sub: "requests", title: "Qu\u1ea3n tr\u1ecb – Duy\u1ec7t thanh to\u00e1n | AI Tutor", adminOnly: true },
  "/admin/members": { tab: "admin", sub: "members", title: "Qu\u1ea3n tr\u1ecb – Th\u00e0nh vi\u00ean | AI Tutor", adminOnly: true },
  "/admin/system-keys": { tab: "admin", sub: "syskeys", title: "Qu\u1ea3n tr\u1ecb – API Key H\u1ec7 th\u1ed1ng | AI Tutor", adminOnly: true },
  "/admin/vietqr": { tab: "admin", sub: "cfg", title: "Qu\u1ea3n tr\u1ecb – C\u1ea5u h\u00ecnh VietQR | AI Tutor", adminOnly: true },
  "/admin/vouchers": { tab: "admin", sub: "voucher", title: "Qu\u1ea3n tr\u1ecb – M\u00e3 gi\u1ea3m gi\u00e1 | AI Tutor", adminOnly: true },
  "/admin/backup": { tab: "admin", sub: "backup", title: "Qu\u1ea3n tr\u1ecb – Sao l\u01b0u h\u1ec7 th\u1ed1ng | AI Tutor", adminOnly: true },
  "/quiz": { tab: "studio", sub: "quiz", title: "L\u00e0m b\u00e0i chia s\u1ebb | AI Tutor" }
};
const TAB_TO_PATH = {
  dashboard: "/dashboard",
  study: "/practice",
  studio: "/creator-studio",
  converter: "/converter",
  vocab: "/vocab",
  flash: "/flashcards",
  mistake: "/mistakes",
  profile: "/profile",
  pricing: "/pricing",
  api: "/api-settings",
  guide: "/api-guide",
  backup: "/backup",
  admin: "/admin"
};
const ADMIN_SUB_TO_PATH = {
  requests: "/admin/requests",
  members: "/admin/members",
  syskeys: "/admin/system-keys",
  cfg: "/admin/vietqr",
  voucher: "/admin/vouchers",
  backup: "/admin/backup"
};

function cleanRoutePath(raw) {
  let str = String(raw || "/").trim();
  let search = "", hash = "";
  const hi = str.indexOf("#");
  if (hi !== -1) { hash = str.slice(hi); str = str.slice(0, hi); }
  const qi = str.indexOf("?");
  if (qi !== -1) { search = str.slice(qi); str = str.slice(0, qi); }
  if (!str.startsWith("/")) str = "/" + str;
  if (str.length > 1 && str.endsWith("/")) str = str.slice(0, -1);
  return { pathname: str.toLowerCase(), search: search, hash: hash };
}

function syncHistory(fullUrl, title, replace) {
  if (title) document.title = title;
  try {
    const cur = window.location.pathname + window.location.search + window.location.hash;
    if (cur === fullUrl) return;
    if (replace) window.history.replaceState({ path: fullUrl }, "", fullUrl);
    else window.history.pushState({ path: fullUrl }, "", fullUrl);
  } catch (e) { /* file:// fallback */ }
}

// Keep the active destination visible without scrolling the document or moving focus.
function revealActiveTab() {
  const bar = $("navTabs");
  const current = bar?.querySelector('[aria-current="page"]');
  if (!current || !bar.clientWidth || bar.scrollWidth <= bar.clientWidth) return;
  const box = bar.getBoundingClientRect();
  const tab = current.getBoundingClientRect();
  if (tab.left < box.left || tab.right > box.right) {
    bar.scrollLeft += (tab.left + tab.right - box.left - box.right) / 2;
  }
}
function navigateTo(rawPath, options) {
  const opts = options || {};
  // Keep the editor and its uncommitted IME text together until Save or Cancel.
  const question = $("qbModal");
  if (question && state.tab === "studio") {
    if (opts.fromPopState) syncHistory(question.dataset.editorUrl, document.title, false);
    showToast("Hãy lưu hoặc hủy câu hỏi trước khi chuyển trang.", "info");
    return;
  }
  closeDropdown();
  closeDrawer();
  const parsed = cleanRoutePath(rawPath);
  let route = ROUTES[parsed.pathname];
  let finalPath = parsed.pathname;
  let replace = !!opts.replace;

  if (!route) {
    route = ROUTES["/"];
    finalPath = "/";
    replace = true;
  }
  if (route.adminOnly && !isAdmin()) {
    if (!opts.silentGuard) showToast("Truy c\u1eadp b\u1ecb t\u1eeb ch\u1ed1i! B\u1ea1n kh\u00f4ng c\u00f3 quy\u1ec1n v\u00e0o trang Qu\u1ea3n tr\u1ecb.", "error");
    route = ROUTES["/"];
    finalPath = "/";
    replace = true;
  }

  const feature={vocab:"vocabulary",backup:"vocabulary",studio:"studio",converter:"converter",api:"converter",guide:"converter",profile:"converter"}[route.tab];
  if(feature&&!Features.ready(feature))return Features.screen(feature,()=>navigateTo(rawPath,options));
  Features.cancel();
  // Fallback for session-only sub-routes if refreshed without active in-memory session
  if (finalPath === "/practice/session" && !state.session && !recoverExam()) {
    route = ROUTES["/practice"]; finalPath = "/practice"; replace = true;
  }
  if (finalPath === "/flashcards/play" && !state.flash) {
    route = ROUTES["/flashcards"]; finalPath = "/flashcards"; replace = true;
  }

  let pageTitle = route.title;
  if (finalPath === "/practice/session" && state.session) {
    pageTitle = (state.session.review ? "Xem l\u1ea1i b\u00e0i thi" : (MODE_LABEL[state.session.mode] || "\u0110ang l\u00e0m b\u00e0i")) + " | AI Tutor";
  }

  let finalSearch = parsed.search || "";
  // Preserve ?assign=...&attempt=... across /creator-studio transitions whenever an assignment is active or booting
  if (route.tab === "studio" && !finalSearch) {
    const activeAssign = (window.UETLms && typeof window.UETLms.getActiveAssignCode === "function" && window.UETLms.getActiveAssignCode())
      || (!initialLmsConsumed ? INITIAL_LMS_PARAMS.assignCode : "");
    const activeAttempt = (window.UETLms && typeof window.UETLms.getActiveAttemptId === "function" && window.UETLms.getActiveAttemptId())
      || (!initialLmsConsumed ? INITIAL_LMS_PARAMS.attemptId : "");
    if (activeAssign && (opts.preserveScreen || finalPath === "/creator-studio" || finalPath === "/creator-studio/assignment")) {
      finalPath = "/creator-studio";
      finalSearch = "?assign=" + encodeURIComponent(activeAssign) + (activeAttempt ? ("&attempt=" + encodeURIComponent(activeAttempt)) : "");
    }
  }

  const fullUrl = finalPath + finalSearch + (parsed.hash || "");
  if (!opts.fromPopState) syncHistory(fullUrl, pageTitle, replace);
  else document.title = pageTitle;

  state.tab = route.tab;

  // Apply sub-tab state before rendering (NEVER overwrite student-assign when preserveScreen is set!)
  if (route.tab === "admin" && route.sub) state.adminTab = route.sub;
  if (route.tab === "converter" && route.sub && window.UETConverter && typeof window.UETConverter.applySubRoute === "function") {
    window.UETConverter.applySubRoute(route.sub);
  }
  if (!opts.preserveScreen && route.tab === "studio" && route.sub && route.sub !== "quiz" && window.UETStudio && typeof window.UETStudio.applySubRoute === "function") {
    window.UETStudio.applySubRoute(route.sub);
  }

  const map = {
    dashboard: "viewDashboard",
    study: "viewStudy",
    studio: "viewStudio",
    converter: "viewConverter",
    vocab: "viewVocab",
    flash: "viewFlash",
    mistake: "viewMistake",
    profile: "viewProfile",
    pricing: "viewPricing",
    api: "viewApi",
    guide: "viewApiGuide",
    backup: "viewBackup",
    admin: "viewAdmin"
  };
  Object.keys(map).forEach(function (k) { toggleEl(map[k], k === route.tab); });

  const tabs = document.querySelectorAll(".nav-tab, .drawer-item");
  for (let i = 0; i < tabs.length; i++) {
    const active = tabs[i].getAttribute("data-tab") === route.tab;
    tabs[i].classList.toggle("active", active);
    if (active) tabs[i].setAttribute("aria-current", "page"); else tabs[i].removeAttribute("aria-current");
  }
  requestAnimationFrame(revealActiveTab);
  const ddItems = document.querySelectorAll(".dd-item[data-dd]");
  for (let i = 0; i < ddItems.length; i++) {
    ddItems[i].classList.toggle("active", ddItems[i].getAttribute("data-dd") === route.tab);
  }

  const notice = $("noticeBanner");
  if (notice) notice.hidden = !["dashboard","backup"].includes(route.tab);
  if (!opts.skipRender) renderTab();
  if (!opts.initializing && state.user && (route.tab === "pricing" || route.tab === "admin" || route.tab === "dashboard")) {
    syncWithBackend().then(function (changed) {
      if (changed || route.tab === "pricing") { updateChrome(); renderTab(); }
    });
  }
  window.scrollTo(0, 0);
}

function showTab(name, options) {
  const path = TAB_TO_PATH[name] || "/";
  navigateTo(path, options);
}

function renderTab() {
  updateChrome();
  switch (state.tab) {
    case "dashboard": renderDashboard(); break;
    case "study":
      if (state.session) { toggleEl("studyIdle", false); toggleEl("studyActive", true); renderStudy(); }
      else { toggleEl("studyIdle", true); toggleEl("studyActive", false); renderPicker("studyPicker", "study"); }
      break;
    case "studio":
      if (window.UETStudio && typeof window.UETStudio.render === "function") window.UETStudio.render();
      break;
    case "converter":
      if (window.UETConverter && typeof window.UETConverter.renderConverter === "function") window.UETConverter.renderConverter();
      break;
    case "vocab":
      if (window.VocabStudio && typeof window.VocabStudio.mount === "function") window.VocabStudio.mount("vocabRoot");
      break;
    case "api":
      if (window.UETConverter && typeof window.UETConverter.renderApiPage === "function") window.UETConverter.renderApiPage();
      break;
    case "guide":
      if (window.UETConverter && typeof window.UETConverter.renderApiGuide === "function") window.UETConverter.renderApiGuide();
      break;
    case "backup":
      if (window.UETCloud && typeof window.UETCloud.renderBackupPage === "function") window.UETCloud.renderBackupPage();
      break;
    case "flash":
      if (state.flash) { toggleEl("flashIdle", false); toggleEl("flashActive", true); renderFlash(); }
      else { toggleEl("flashIdle", true); toggleEl("flashActive", false); renderPicker("flashPicker", "flash"); }
      break;
    case "mistake": renderMistakeTab(); break;
    case "profile": renderProfilePage(); break;
    case "pricing": renderPricing(); break;
    case "admin": renderAdmin(); break;
    default: break;
  }
  applyI18n(document.body);
}

function getPendingCount() {
  return loadArr(KEYS.payReqs).filter(function (r) { return r && r.status === "pending"; }).length;
}
function getUserPendingReqs(email) {
  const em = String(email || "").trim().toLowerCase();
  return loadArr(KEYS.payReqs).filter(function (r) { return r && String(r.userEmail || "").toLowerCase() === em && r.status === "pending"; });
}

function updateChrome() {
  const TAB_TITLES = {
    dashboard: "Tổng quan",
    study: "Ôn tập & Thi",
    studio: "Creator Studio",
    converter: "AI Converter",
    vocab: "Vocab Studio",
    flash: "Lật thẻ",
    mistake: "Sổ tay sai",
    profile: "Hồ sơ cá nhân",
    pricing: "Gói nâng cấp",
    api: "Cài đặt API",
    guide: "Hướng dẫn API Key",
    backup: "Sao lưu & Khôi phục",
    admin: "Quản trị hệ thống"
  };
  setText("topbarPageTitle", TAB_TITLES[state.tab] || "AI Tutor");
  const isFocus = state.tab === "study" && !!state.session;
  document.body.classList.toggle("focus-mode", isFocus);
  document.body.classList.toggle("show-font-tools", state.tab === "study" || state.tab === "flash" || state.tab === "vocab");
  const adm = isAdmin();
  const tier = currentTier();
  const info = adm ? TIERS.diamond : (TIERS[tier] || TIERS.none);
  const b = $("tierBadge");
  if (b) {
    b.textContent = adm ? "Admin · Diamond" : info.name;
    b.className = "tier-badge " + (adm ? "rank-diamond" : info.cls);
  }
  const mCnt = String(mistakeCount());
  setText("navMistakeBadge", mCnt);
  setText("drawerMistakeBadge", mCnt);
  const pCnt = getPendingCount();
  toggleEl("navAdmin", adm);
  toggleEl("drawerAdminBtn", adm);
  ["navAdminBadge", "drawerAdminBadge", "userAdminAlertDot"].forEach(function (id) {
    const el = $(id);
    if (el) { el.textContent = String(pCnt); el.classList.toggle("hidden", !adm || pCnt === 0); }
  });
  const dot = $("navApiDot");
  if (dot) {
    const hasPersonal = window.UETConverter?UETConverter.hasPersonalKeys():
      Object.values(loadJSON("uet_master_personal_keys_v2",{})?.keysByProvider||{}).some(a=>a?.length);
    const hasSysProxy = !!(state.user && state.user.credential);
    dot.classList.toggle("ok", hasPersonal || hasSysProxy);
    dot.title = hasPersonal
      ? "\u0110ang d\u00f9ng API Key c\u00e1 nh\u00e2n"
      : (hasSysProxy ? "\u0110ang d\u00f9ng System Key Pool mi\u1ec5n ph\u00ed m\u1eb7c \u0111\u1ecbnh" : "Ch\u01b0a c\u1ea5u h\u00ecnh API Key");
  }
  const curLang = getLang();
  const langBtns = document.querySelectorAll("[data-lang]");
  for (let i = 0; i < langBtns.length; i++) {
    langBtns[i].classList.toggle("active", langBtns[i].getAttribute("data-lang") === curLang);
  }
}

/* ------------------------------ Dashboard ------------------------------ */
function adaptiveKey(suffix) {
  return "adaptiveReview.v1."+(state.user?.email?.toLowerCase()||"guest")+"."+suffix;
}
function renderReview(box) {
  if(!window.AdaptiveReview)return;
  let node=$("dailyReview");
  if(!node){
    node=document.createElement("section");node.id="dailyReview";node.className="card";box.after(node);
  }
  const enabled=loadJSON(adaptiveKey("enabled"),false);
  node.innerHTML='<label><input type="checkbox" id="reviewToggle" '+(enabled?"checked":"")+'> Ôn hôm nay · thử nghiệm trên thiết bị này</label>';
  $("reviewToggle").onchange=e=>{
    saveJSON(adaptiveKey("enabled"),e.target.checked,true);
    renderReview(box);
  };
  if(!enabled)return;
  node.insertAdjacentHTML("beforeend",'<div><select aria-label="Thời lượng ôn" id="dailyMinutes"><option value="5">5 phút</option><option value="10">10 phút</option><option value="15">15 phút</option></select> <button id="dailyGo" type="button" class="btn btn-primary">Bắt đầu ôn</button></div><p id="dailyInfo" aria-live="polite"></p><details><summary>Vì sao chọn những câu này?</summary><ol id="dailyReason"></ol></details>');
  const events=loadArr(adaptiveKey("events"));
  const draft=loadJSON(adaptiveKey("draft"),null);
  const canResume=draft?.mode==="adaptive"&&draft.questions?.length&&draft.questions.every(q=>{
    const d=getDeck(q.deckId);
    return d&&(d.revision||0)===q.deckRevision&&d.questions.some(x=>x.id===q.origId);
  });
  if(canResume){
    node.insertAdjacentHTML("beforeend",'<button class="btn" id="dailyResume">Tiếp tục ôn câu '+(draft.currentIndex+1)+'</button>');
    $("dailyResume").onclick=()=>{
      state.session=draft;startTimer();navigateTo("/practice/session");
    };
  }
  const review=AdaptiveReview.prepare(events,Date.now());
  node.insertAdjacentHTML("beforeend",'<p>'+esc(review.summary)+'</p>');
  const pool=state.decks.map(d=>({...d,questions:d.questions.filter(q=>!QuizCore.issue(q)&&QuizCore.kind(q)!=="ESSAY")}));
  function refresh(){
    const now=Date.now();
    const {due,chosen}=review.plan(pool,now,Number($("dailyMinutes").value),Math.floor(now/86400000));
    $("dailyInfo").textContent=due+" câu đến hạn · "+chosen.length+" câu trong phiên · khoảng "+chosen.length+" phút (ước tính 1 phút/câu)";
    $("dailyReason").innerHTML=chosen.map(({q,card})=>'<li><span translate="no">'+esc(q.text.slice(0,80))+'</span> · '+(!card?"Câu mới":card.stage?"Đã đến lịch":"Cần ôn lại")+'</li>').join("");
    $("dailyGo").disabled=!chosen.length;
    $("dailyGo").onclick=()=>beginSession({mode:"adaptive",title:"Ôn hôm nay",deckId:"adaptive",questions:chosen.map(({q,deck})=>prepareQuestion(q,deck.id,false))});
  }
  $("dailyMinutes").onchange=refresh;
  refresh();
}
function logReview(s,i){
  if(!["practice","adaptive","mistake"].includes(s.mode)||!window.AdaptiveReview||!loadJSON(adaptiveKey("enabled"),false))return;
  const q=s.questions[i],result=gradeAnswer(q,getAnswer(s,i));
  if(["pending","invalid"].includes(result.status))return;
  const events=loadArr(adaptiveKey("events"));
  const deck=getDeck(q.deckId);
  measureActive();
  const event={id:s.attemptId+"."+i,session:s.attemptId,account:state.user?.email||"guest",deck:q.deckId,
    revision:q.deckRevision??deck?.revision??0,question:q.origId,mode:s.mode,topic:q.topic||deck?.subject||"",
    at:Date.now(),status:result.status,hits:result.hits,count:result.count,activeMs:s.active?.[i]||0,hint:false,attempt:1+events.filter(x=>x?.deck===q.deckId&&x.question===q.origId&&x.revision===(q.deckRevision||0)).length};
  if(events.some(x=>x?.id===event.id))return;
  events.push(event);
  if(!saveJSON(adaptiveKey("events"),events,true))return;
  if(s.mode==="adaptive" && Object.keys(s.submitted).length===s.questions.length){
    const current=events.filter(x=>x?.session===s.attemptId);
    const dates=[...AdaptiveReview.fold(events).values()].filter(x=>x.session===s.attemptId);
    const next=dates.length?new Date(Math.min(...dates.map(x=>x.due))).toLocaleDateString("vi-VN"):"Giữ lịch trước";
    const correct=current.filter(x=>x.status==="correct").length;
    const improved=current.filter(x=>x.status==="correct"&&events.some(y=>y && y.session!==x.session&&y.question===x.question&&y.deck===x.deck&&y.revision===x.revision&&y.status!=="correct")).length;
    s.reviewMessage="Đúng "+correct+"/"+current.length+" · Cải thiện "+improved+" câu · Cần ôn "+(current.length-correct)+" câu · Ôn tiếp "+next;
    showToast(s.reviewMessage,"info");
  }
}
function renderDashboard() {
  renderGreeting();
  // Pending banner on Dashboard
  const pbox = $("dashPendingBanner");
  if (pbox && state.user) {
    const pendings = getUserPendingReqs(state.user.email);
    if (pendings.length > 0 && !isAdmin()) {
      const names = pendings.map(function (r) { return TIERS[r.plan] ? TIERS[r.plan].name : r.plan; }).join(", ");
      pbox.innerHTML = '<span>⏳ \u0110ang ch\u1edd Qu\u1ea3n tr\u1ecb vi\u00ean x\u00e1c nh\u1eadn y\u00eau c\u1ea7u n\u00e2ng c\u1ea5p g\u00f3i <strong>' + esc(names) + '</strong>.</span>' +
        '<button type="button" class="btn btn-outline btn-sm" data-action="go-pricing">Xem chi ti\u1ebft</button>';
      pbox.classList.remove("hidden");
    } else { pbox.classList.add("hidden"); pbox.innerHTML = ""; }
  }
  const st = getStats();
  setText("kpiDecks", String(Object.keys(st.decks).length));
  setText("kpiAnswered", String(st.attempts));
  setText("kpiCorrect", String(st.correct));
  setText("kpiRate", (st.attempts > 0 ? Math.round(st.correct / st.attempts * 100) : 0) + "%");
  const progress=loadObj(KEYS.progress);
  let next=null;
  for (const deck of state.decks) {
    const p=progress[deck.id];
    if (p && (!next || (p.savedAt||0)>(next.p.savedAt||0)) && isResumable(deck.id,progress)) next={deck,p};
  }
  // Ensure #resumePanel stays inside .dash-top-grid when present
  let box=$("resumePanel");
  if (!box) {
    box=document.createElement("section");
    box.id="resumePanel";
    $("greetingCard").after(box);
  }
  const helper='<button type="button" class="btn" id="authorNow">Soạn &amp; giao bài</button>';
  if (next) {
    const {deck,p}=next;
    const current=clamp(Number(p.currentIndex)||0,0,p.sessionQuestions.length-1);
    const done=Object.keys(p.submitted || {}).length;
    box.innerHTML='<div><span>ĐANG HỌC · '+done+' / '+p.sessionQuestions.length+' câu</span>'+
      '<h2 translate="no">'+esc(deck.title)+'</h2><progress value="'+done+'" max="'+p.sessionQuestions.length+'"></progress></div>'+
      '<div><button type="button" class="btn" id="resumeNow">Tiếp tục câu '+(current+1)+' →</button>'+helper+'</div>';
    $("resumeNow").onclick=()=>startPractice(deck);
  } else {
    box.innerHTML='<div><span>AI TUTOR</span><h2>Bắt đầu buổi học</h2></div><div><button type="button" id="importNow" class="btn">Nhập đề</button>'+helper+'</div>';
    $("importNow").onclick=openImport;
  }
  $("authorNow").onclick=()=>navigateTo("/creator-studio");
  renderReview(box);
  renderDeckPanel(progress);
  renderHistPanel();
  renderChart();
}

function deckRowHTML(d, mode, progress, pins) {
  const pinned = pins.has(d.id);
  const pct = deckProgressPct(d.id,progress);
  const resume = isResumable(d.id,progress);
  const lockExam = can("exam") ? "" : " (Pro)";
  const lockExp = can("exportData") ? "" : " (Pro)";
  let actions = "";
  if (mode === "flash") {
    actions = '<button type="button" class="btn btn-primary btn-sm" data-action="flash">Lật thẻ</button>';
  } else {
    actions = '<button type="button" class="btn btn-primary btn-sm" data-action="practice">' + (resume ? "Tiếp tục ôn tập" : "Ôn tập") + "</button>" +
      '<button type="button" class="btn btn-outline btn-sm" data-action="exam">Thi thử' + lockExam + "</button>" +
      '<button type="button" class="btn btn-outline btn-sm" data-action="studio">Creator Studio</button>' +
      (d.kind === "user" ? '<button type="button" class="btn btn-outline btn-sm" data-action="edit-meta" title="Chỉnh sửa tên, khối lớp, môn học">Sửa thông tin</button>' : "");
    if (mode === "dash") {
      actions += '<button type="button" class="btn btn-outline btn-sm" data-action="flash">Lật thẻ</button>' +
        '<button type="button" class="btn btn-outline btn-sm" data-action="share" title="Chia sẻ bằng Link, Mã đề &amp; QR">Chia sẻ</button>' +
        '<button type="button" class="btn btn-outline btn-sm" data-action="pdf" title="Xuất PDF để in chuẩn A4">Xuất PDF</button>' +
        '<button type="button" class="btn btn-outline btn-sm" data-action="export-json" title="Xuất bộ đề ra file .json">JSON' + lockExp + "</button>" +
        '<button type="button" class="btn btn-outline btn-sm" data-action="export-xlsx" title="Xuất bộ đề ra file .xlsx">Excel' + lockExp + "</button>" +
        (d.kind === "user" ? '<button type="button" class="btn btn-danger btn-sm" data-action="delete" title="Xóa bộ đề này">Xóa</button>' : "");
    }
  }
  const tax = CURRICULUM_CATALOG ? CURRICULUM_CATALOG.detectTaxonomy(d) : { gradeLevel: "unclassified", gradeLabel: "", subject: "" };
  return '<div class="deck-row' + (pinned ? " pinned" : "") + '" data-deck-id="' + esc(d.id) + '">' +
    '<div class="deck-title-line"><span class="deck-title">' + esc(d.title) + "</span>" +
    (mode === "dash" ? '<button type="button" class="pin-btn' + (pinned ? " on" : "") + '" data-action="pin" aria-label="' + (pinned ? "Bỏ ghim " : "Ghim ") + esc(d.title) + '" aria-pressed="' + (pinned ? "true" : "false") + '" title="' + (pinned ? "B\u1ecf ghim b\u1ed9 \u0111\u1ec1" : "Ghim b\u1ed9 \u0111\u1ec1 l\u00ean \u0111\u1ea7u") + '">📌</button>' : "") + "</div>" +
    '<div class="deck-sub">' +
      (tax.gradeLevel && tax.gradeLevel !== "unclassified" ? '<span class="badge tax-badge-grade">' + esc(tax.gradeLabel) + '</span>' : '') +
      (tax.subject ? '<span class="badge tax-badge-subj">' + esc(tax.subject) + '</span>' : '<span class="badge">' + esc(d.tag) + '</span>') +
      "<span>" + d.questions.length + " c\u00e2u h\u1ecfi</span>" +
    '<span>Ti\u1ebfn \u0111\u1ed9 ' + pct + '%</span><span class="mini-bar"><i style="width:' + pct + '%"></i></span></div>' +
    '<div class="deck-actions">' + actions + "</div></div>";
}

function sortedDecks(list,pins=new Set(getPins())) {
  return list.map(function (d, i) { return { d: d, i: i, p: pins.has(d.id) }; })
    .sort(function (a, b) { return (b.p ? 1 : 0) - (a.p ? 1 : 0) || a.i - b.i; })
    .map(function (x) { return x.d; });
}

function renderDeckPanel(progress=loadObj(KEYS.progress)) {
  const tags = [];
  state.decks.forEach(function (d) { if (d.tag && tags.indexOf(d.tag) === -1) tags.push(d.tag); });
  if (state.filterTag !== "all" && tags.indexOf(state.filterTag) === -1) state.filterTag = "all";
  let pills = '<button type="button" class="pill ' + (state.filterTag === "all" ? "active" : "") + '" data-tag="all">T\u1ea5t c\u1ea3</button>';
  tags.forEach(function (t) {
    pills += '<button type="button" class="pill ' + (state.filterTag === t ? "active" : "") + '" data-tag="' + esc(t) + '">' + esc(t) + "</button>";
  });
  setHTML("tagPills", pills);
  toggleEl("tagPills", state.decks.length > 0);

  if (state.decks.length === 0) {
    setHTML("deckList", '<div class="empty-state"><p>Bạn chưa có bộ đề nào. Nhập từ Excel hoặc chuyển đề thi ngay bằng AI Converter.</p>' +
      '<div class="deck-actions" style="justify-content:center"><button type="button" class="btn btn-primary" data-action="import">+ Nhập đề từ Excel</button>' +
      '<button type="button" class="btn btn-outline" data-action="go-converter">Mở AI Converter</button></div></div>');
    setHTML("deckPager", "");
    return;
  }
  const q = state.deckQuery.trim().toLowerCase();
  let list = state.decks.filter(function (d) {
    return (state.filterTag === "all" || d.tag === state.filterTag) && (!q || d.title.toLowerCase().indexOf(q) !== -1);
  });
  const pins=new Set(getPins());
  list = sortedDecks(list,pins);
  if (list.length === 0) {
    setHTML("deckList", '<div class="empty-state">Kh\u00f4ng t\u00ecm th\u1ea5y b\u1ed9 \u0111\u1ec1 ph\u00f9 h\u1ee3p.</div>');
    setHTML("deckPager", "");
    return;
  }
  const pg = paginate(list, state.deckPage);
  state.deckPage = pg.page;
  setHTML("deckList", pg.items.map(function (d) { return deckRowHTML(d, "dash",progress,pins); }).join(""));
  renderPager("deckPager", "decks", pg.page, pg.pages);
}

function renderHistPanel() {
  const tier = currentTier();
  const tInfo = isAdmin() ? TIERS.diamond : (TIERS[tier] || TIERS.none);
  let info = '<span><strong>' + (isAdmin() ? "Admin · Diamond" : esc(tInfo.name)) + "</strong>";
  if (isAdmin()) info += " · To\u00e0n quy\u1ec1n kh\u00f4ng gi\u1edbi h\u1ea1n";
  else {
    const s = getActiveSub(state.user ? state.user.email : "");
    if (s && s.tier === "unranked") info += " · G\u00f3i mi\u1ec5n ph\u00ed 0\u0111/n\u0103m";
    else if (s) info += " · H\u1ebft h\u1ea1n: " + esc(fmtDate(s.expires));
    else info += " · Ch\u01b0a \u0111\u0103ng k\u00fd g\u00f3i (\u0110\u0103ng k\u00fd Unranked 0\u0111 mi\u1ec5n ph\u00ed)";
  }
  info += '</span><span class="deck-actions"><button type="button" class="btn btn-outline btn-sm" data-action="edit-profile">Ch\u1ec9nh s\u1eeda h\u1ed3 s\u01a1</button><button type="button" class="btn btn-primary btn-sm" data-action="go-pricing">G\u00f3i n\u00e2ng c\u1ea5p</button></span>';
  setHTML("tierInfo", info);

  const q = state.histQuery.trim().toLowerCase();
  const hist = loadArr(KEYS.history).filter(function (h) { return h && typeof h === "object"; }).slice().reverse()
    .filter(function (h) { return !q || String(h.deckTitle || "").toLowerCase().indexOf(q) !== -1; });
  if (hist.length === 0) {
    setHTML("histList", '<div class="empty-state">Ch\u01b0a c\u00f3 l\u1ecbch s\u1eed thi th\u1eed.</div>');
    setHTML("histPager", "");
    return;
  }
  const pg = paginate(hist, state.histPage);
  state.histPage = pg.page;
  setHTML("histList", pg.items.map(function (h) {
    return '<div class="hist-row"><span><strong>' + esc(h.deckTitle) + '</strong><br><span class="hist-date">' + esc(fmtDateTime(h.date)) + "</span></span>" +
      '<span class="hist-score">' + esc(h.score) + '/10</span><span class="hist-date">' + esc(h.correct) + "/" + esc(h.total) + " c\u00e2u</span></div>";
  }).join(""));
  renderPager("histPager", "hist", pg.page, pg.pages);
}

function renderChart() {
  const days = state.chartRange === "month" ? 30 : 7;
  const cutoff = Date.now() - days * DAY_MS;
  const items = loadArr(KEYS.history).filter(function (h) {
    if (!h || typeof h !== "object") return false;
    const t = new Date(h.date).getTime();
    return !isNaN(t) && t >= cutoff && Number.isFinite(parseFloat(h.score));
  }).slice(-12);
  const btns = document.querySelectorAll(".seg-btn");
  for (let i = 0; i < btns.length; i++) btns[i].classList.toggle("active", btns[i].getAttribute("data-range") === state.chartRange);
  if (items.length === 0) {
    setHTML("chartBox", '<div class="empty-state">Ch\u01b0a c\u00f3 d\u1eef li\u1ec7u \u0111i\u1ec3m thi trong ' + (days === 7 ? "tu\u1ea7n" : "th\u00e1ng") + " n\u00e0y. H\u00e3y l\u00e0m m\u1ed9t b\u00e0i thi th\u1eed ho\u1eb7c Creator Studio \u0111\u1ec3 xem bi\u1ec3u \u0111\u1ed3.</div>");
    return;
  }
  const W = 640, H = 250, pl = 36, pr = 12, pt = 24, pb = 40;
  const pw = W - pl - pr, ph = H - pt - pb;
  let svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Bi\u1ec3u \u0111\u1ed3 \u0111i\u1ec3m thi g\u1ea7n \u0111\u00e2y">';
  [0, 5, 10].forEach(function (v) {
    const y = pt + ph - (v / 10) * ph;
    svg += '<line class="ch-grid" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '"/><text class="ch-text" x="' + (pl - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + v + "</text>";
  });
  const slot = pw / items.length;
  const bw = Math.min(46, slot * 0.6);
  items.forEach(function (h, i) {
    const sc = clamp(parseFloat(h.score), 0, 10);
    const bh = (sc / 10) * ph;
    const x = pl + slot * i + (slot - bw) / 2;
    const y = pt + ph - bh;
    const d = new Date(h.date);
    const lab = ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2);
    svg += '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + Math.max(bh, 1) + '" rx="6" fill="' + CHART_COLORS[i % 4] + '"><title>' + esc(h.deckTitle) + ": " + esc(h.score) + "/10</title></rect>" +
      '<text class="ch-val" x="' + (x + bw / 2) + '" y="' + (y - 6) + '" text-anchor="middle">' + sc.toFixed(1) + "</text>" +
      '<text class="ch-text" x="' + (x + bw / 2) + '" y="' + (H - pb + 16) + '" text-anchor="middle">' + lab + "</text>";
  });
  svg += "</svg>";
  setHTML("chartBox", svg);
}

function onDeckListClick(e) {
  const btn = e.target.closest ? e.target.closest("[data-action]") : null;
  if (!btn) return;
  const action = btn.getAttribute("data-action");
  if (action === "import") { openImport(); return; }
  if (action === "go-pricing") { showTab("pricing"); return; }
  if (action === "go-converter") { showTab("converter"); return; }
  if (action === "edit-profile") { navigateTo("/profile"); return; }
  const row = btn.closest("[data-deck-id]");
  if (!row) return;
  const deck = getDeck(row.getAttribute("data-deck-id"));
  if (!deck) return;
  if (action === "pin") togglePin(deck.id);
  else if (action === "practice") startPractice(deck);
  else if (action === "exam") { if (requireFeature("exam")) openConfig("exam", deck); }
  else if (action === "studio") {
    if(!Features.ready("studio"))return Features.screen("studio",()=>UETStudio.openFromDeck(deck));
    UETStudio.openFromDeck(deck);
  }
  else if (action === "flash") openConfig("flash", deck);
  else if (action === "share") { if (window.UETCloud) window.UETCloud.openShareModal(deck); }
  else if (action === "pdf") { if (window.UETCloud) window.UETCloud.openPdfModal(deck); }
  else if (action === "export-json") { if (requireFeature("exportData")) exportJSON(deck); }
  else if (action === "export-xlsx") { if (requireFeature("exportData")) exportXLSX(deck); }
  else if (action === "edit-meta") { openDeckMetaModal(deck); }
  else if (action === "delete") {
    showConfirm("X\u00f3a b\u1ed9 \u0111\u1ec1", "B\u1ea1n c\u00f3 ch\u1eafc mu\u1ed1n x\u00f3a b\u1ed9 \u0111\u1ec1 \"" + deck.title + "\"? H\u00e0nh \u0111\u1ed9ng n\u00e0y kh\u00f4ng th\u1ec3 ho\u00e0n t\u00e1c.", function () { deleteDeck(deck.id); });
  }
}

function openDeckMetaModal(deck) {
  if (!deck) return;
  const host = $("extraModals");
  if (!host) return;
  const curr = CURRICULUM_CATALOG;
  const tax = curr ? curr.detectTaxonomy(deck) : { gradeLevel: "unclassified", subject: deck.subject || "" };
  const initGrade = deck.gradeLevel || tax.gradeLevel || "unclassified";
  const initSubj = deck.subject || tax.subject || "";

  const renderSubjField = function (gradeId, curSubj) {
    if (gradeId === "university") {
      const uniList = curr ? curr.getSubjectsForGrade("university") : [];
      return '<input type="text" id="dkMetaSubjCustom" list="dkMetaUniList" value="' + esc(curSubj) + '" placeholder="VD: Gi\u1ea3i t\u00edch 1, Ti\u1ebfng Anh..." maxlength="100">' +
        '<datalist id="dkMetaUniList">' + uniList.map(function (s) { return '<option value="' + esc(s) + '"></option>'; }).join("") + '</datalist>';
    }
    return '<select id="dkMetaSubj">' + (curr ? curr.renderSubjectOptionsHtml(gradeId, curSubj) : '') + '</select>' +
      '<input type="text" id="dkMetaSubjCustom" class="hidden" value="" placeholder="Nh\u1eadp t\u00ean m\u00f4n h\u1ecdc m\u1edbi..." maxlength="100" style="margin-top:6px">';
  };

  host.innerHTML =
    '<div class="modal-overlay" id="deckMetaModal" role="dialog" aria-modal="true"><div class="modal">' +
      '<h3>✏️ Ch\u1ec9nh s\u1eeda th\u00f4ng tin b\u1ed9 \u0111\u1ec1</h3>' +
      '<label class="field">T\u00ean b\u1ed9 \u0111\u1ec1<input type="text" id="dkMetaTitle" value="' + esc(deck.title || "") + '" maxlength="160"></label>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
        '<label class="field">Kh\u1ed1i / C\u1ea5p h\u1ecdc<select id="dkMetaGrade">' + (curr ? curr.renderGradeOptionsHtml(initGrade, true) : '<option value="unclassified">Ch\u01b0a ph\u00e2n lo\u1ea1i</option>') + '</select></label>' +
        '<label class="field">M\u00f4n h\u1ecdc<div id="dkMetaSubjHost">' + renderSubjField(initGrade, initSubj) + '</div></label>' +
      '</div>' +
      '<label class="field">Th\u1ebb / Tag (hi\u1ec3n th\u1ecb ph\u1ee5)<input type="text" id="dkMetaTag" value="' + esc(deck.tag || "") + '" placeholder="VD: Ti\u1ebfng Anh, Gi\u1eefa k\u00ec 1" maxlength="80"></label>' +
      '<div class="modal-actions">' +
        '<button type="button" class="btn btn-outline" id="dkMetaCancel">H\u1ee7y</button>' +
        '<button type="button" class="btn btn-primary" id="dkMetaSave">L\u01b0u thay \u0111\u1ed5i</button>' +
      '</div>' +
    '</div></div>';

  const bindSubj = function () {
    const sel = $("dkMetaSubj");
    const cust = $("dkMetaSubjCustom");
    if (sel && cust) {
      sel.addEventListener("change", function () {
        const isC = sel.value === "__custom__";
        cust.classList.toggle("hidden", !isC);
        if (isC) cust.focus();
      });
    }
  };
  bindSubj();

  on("dkMetaGrade", "change", function () {
    const g = $("dkMetaGrade").value;
    const h = $("dkMetaSubjHost");
    if (h) { h.innerHTML = renderSubjField(g, ""); bindSubj(); }
  });
  on("dkMetaCancel", "click", function () { host.innerHTML = ""; });
  on("dkMetaSave", "click", function () {
    const newTitle = ($("dkMetaTitle").value || "").trim();
    if (!newTitle) { showToast("Vui l\u00f2ng nh\u1eadp t\u00ean b\u1ed9 \u0111\u1ec1.", "warning"); return; }
    const newGrade = $("dkMetaGrade") ? $("dkMetaGrade").value : "unclassified";
    let newSubj = "";
    if (newGrade === "university") {
      newSubj = ($("dkMetaSubjCustom") ? $("dkMetaSubjCustom").value : "").trim();
    } else {
      const sel = $("dkMetaSubj");
      newSubj = sel ? (sel.value === "__custom__" ? ($("dkMetaSubjCustom") ? $("dkMetaSubjCustom").value : "").trim() : sel.value) : "";
    }
    if (newSubj && curr && typeof curr.addCustomSubject === "function") curr.addCustomSubject(newSubj);
    const newTag = ($("dkMetaTag").value || "").trim() || newSubj || "T\u1ed5ng h\u1ee3p";
    const nowIso = new Date().toISOString();

    const oldTitleNorm = String(deck.title || "").trim().toLowerCase();
    const oldLen = Array.isArray(deck.questions) ? deck.questions.length : -1;
    const list = loadArr(KEYS.decks);
    const updatedDecks = list.map(function (d) {
      if (d && String(d.id) === String(deck.id)) {
        return Object.assign({}, d, { title: newTitle, gradeLevel: newGrade, subject: newSubj, tag: newTag, updatedAt: nowIso });
      }
      return d;
    });
    saveJSON(KEYS.decks, updatedDecks);

    // Sync metadata to matching quiz in Creator Studio as well
    const qList = loadArr(KEYS.quizzes);
    let qChanged = false;
    const updatedQ = qList.map(function (q) {
      if (!q) return q;
      const qLen = Array.isArray(q.questions) ? q.questions.length : (Array.isArray(q.items) ? q.items.length : -2);
      const match = String(q.id) === String(deck.id) || String(q.id) === ("deck_" + deck.id) || String(q.sourceDeckId || "") === String(deck.id)
        || (oldTitleNorm && String(q.title || "").trim().toLowerCase() === oldTitleNorm && oldLen >= 0 && qLen === oldLen);
      if (match) {
        qChanged = true;
        return Object.assign({}, q, { title: newTitle, gradeLevel: newGrade, subject: newSubj, tag: newTag, updatedAt: nowIso });
      }
      return q;
    });
    if (qChanged) saveJSON(KEYS.quizzes, updatedQ);

    host.innerHTML = "";
    rebuildDecks();
    renderTab();
    showToast("\u0110\u00e3 c\u1eadp nh\u1eadt th\u00f4ng tin b\u1ed9 \u0111\u1ec1!", "success");
  });
}
function onPagerClick(e) {
  const b = e.target.closest ? e.target.closest("[data-pager]") : null;
  if (!b || b.disabled) return;
  const p = parseInt(b.getAttribute("data-page"), 10);
  if (!Number.isFinite(p)) return;
  if (b.getAttribute("data-pager") === "decks") { state.deckPage = p; renderDeckPanel(); }
  else { state.histPage = p; renderHistPanel(); }
}
function togglePin(id) {
  let pins = getPins();
  pins = pins.indexOf(id) === -1 ? pins.concat([id]) : pins.filter(function (p) { return p !== id; });
  saveJSON(KEYS.pins, pins);
  renderDeckPanel();
}
function deleteDeck(id) {
  const sid = String(id || "");
  const allDecks = loadArr(KEYS.decks);
  const target = allDecks.find(function (d) { return d && String(d.id) === sid; });
  saveJSON(KEYS.decks, allDecks.filter(function (d) { return !d || String(d.id) !== sid; }));
  // Also remove synced/cloned copies in Creator Studio quizzes so deleted decks never linger in "Tạo bài giao mới"
  const normTitle = target ? String(target.title || "").trim().toLowerCase() : "";
  const targetLen = target && Array.isArray(target.questions) ? target.questions.length : -1;
  const curQuizzes = loadArr(KEYS.quizzes);
  const nextQuizzes = curQuizzes.filter(function (q) {
    if (!q) return false;
    if (String(q.id) === sid || String(q.id) === ("deck_" + sid) || String(q.sourceDeckId || "") === sid) return false;
    if (normTitle && String(q.title || "").trim().toLowerCase() === normTitle) {
      const qLen = Array.isArray(q.questions) ? q.questions.length : (Array.isArray(q.items) ? q.items.length : -2);
      if (targetLen >= 0 && qLen === targetLen) return false;
    }
    return true;
  });
  if (nextQuizzes.length !== curQuizzes.length) {
    saveJSON(KEYS.quizzes, nextQuizzes);
  }
  const prog = loadObj(KEYS.progress); delete prog[id]; saveJSON(KEYS.progress, prog);
  saveJSON(KEYS.pins, getPins().filter(function (p) { return p !== id; }));
  if (state.session && state.session.deckId === id) { stopTimer(); state.session = null; }
  if (state.flash && state.flash.deckId === id) state.flash = null;
  rebuildDecks();
  renderTab();
  showToast("\u0110\u00e3 x\u00f3a b\u1ed9 \u0111\u1ec1 (v\u00e0 \u0111\u1ed3ng b\u1ed9 x\u00f3a trong Creator Studio).", "success");
}
function renderPicker(containerId, mode) {
  if (state.decks.length === 0) {
    setHTML(containerId, '<div class="empty-state"><div style="font-size:2.4rem">📚</div><p>B\u1ea1n ch\u01b0a c\u00f3 b\u1ed9 \u0111\u1ec1 n\u00e0o \u0111\u1ec3 h\u1ecdc.</p><button type="button" class="btn btn-primary" data-action="import">+ Nh\u1eadp \u0111\u1ec1 t\u1eeb Excel</button></div>');
    return;
  }
  const pins=new Set(getPins()),progress=loadObj(KEYS.progress);
  setHTML(containerId, sortedDecks(state.decks,pins).map(function (d) { return deckRowHTML(d, mode,progress,pins); }).join(""));
}

/* ------------------------------ Mistake Bank ------------------------------ */
function renderMistakeTab() {
  const mk = loadObj(KEYS.mistakes);
  const keys = Object.keys(mk);
  if (!can("mistake")) {
    setHTML("mistakeBody", '<div class="lock-card"><div class="lock-ico">🔒</div><h2>S\u1ed5 tay c\u00e2u hay sai (L\u00e0m l\u1ea1i c\u00e2u sai)</h2><p class="muted">T\u00ednh n\u0103ng n\u00e0y m\u1edf kh\u00f3a t\u1eeb G\u00f3i Bronze (100.000\u0111/n\u0103m) tr\u1edf l\u00ean.</p>' +
      '<button type="button" class="btn btn-primary" data-action="go-pricing">Xem g\u00f3i n\u00e2ng c\u1ea5p</button></div>');
    return;
  }
  const byDeck = {};
  keys.forEach(function (k) {
    const m = mk[k];
    if (!m || !m.deckId) return;
    byDeck[m.deckId] = (byDeck[m.deckId] || 0) + 1;
  });
  let rows = Object.keys(byDeck).map(function (id) {
    const d = getDeck(id);
    return '<div class="hist-row"><span><strong>' + esc(d ? d.title : "B\u1ed9 \u0111\u1ec1 \u0111\u00e3 b\u1ecb x\u00f3a") + '</strong></span><span class="badge badge-bad">' + byDeck[id] + " c\u00e2u</span><span></span></div>";
  }).join("");
  if (!rows) rows = '<div class="empty-state">S\u1ed5 tay \u0111ang tr\u1ed1ng. Nh\u1eefng c\u00e2u b\u1ea1n l\u00e0m sai s\u1ebd xu\u1ea5t hi\u1ec7n \u1edf \u0111\u00e2y.</div>';
  setHTML("mistakeBody", '<div class="mistake-hero"><div><h2>S\u1ed5 tay c\u00e2u hay sai (Mistake Bank)</h2>' +
    '<p class="muted">Tr\u1ea3 l\u1eddi \u0111\u00fang li\u00ean ti\u1ebfp 2 l\u1ea7n \u0111\u1ec3 lo\u1ea1i c\u00e2u kh\u1ecfi s\u1ed5 tay.</p></div>' +
    '<div><span class="mistake-count">' + keys.length + '</span> <span class="muted">c\u00e2u c\u1ea7n \u00f4n l\u1ea1i</span></div></div>' +
    '<div class="deck-actions" style="margin-bottom:14px">' +
    '<button type="button" class="btn btn-danger" data-action="mistake-start"' + (keys.length === 0 ? " disabled" : "") + ">Luy\u1ec7n t\u1eadp s\u1ed5 tay</button>" +
    '<button type="button" class="btn btn-outline" data-action="mistake-clear"' + (keys.length === 0 ? " disabled" : "") + ">X\u00f3a to\u00e0n b\u1ed9 s\u1ed5 tay</button></div>" +
    '<div class="list">' + rows + "</div>");
}
function onMistakeClick(e) {
  const b = e.target.closest ? e.target.closest("[data-action]") : null;
  if (!b || b.disabled) return;
  const a = b.getAttribute("data-action");
  if (a === "go-pricing") showTab("pricing");
  else if (a === "mistake-start") { if (requireFeature("mistake")) openConfig("mistake", null); }
  else if (a === "mistake-clear") {
    showConfirm("X\u00f3a s\u1ed5 tay", "B\u1ea1n c\u00f3 ch\u1eafc mu\u1ed1n x\u00f3a to\u00e0n b\u1ed9 c\u00e2u trong S\u1ed5 tay c\u00e2u hay sai?", function () {
      saveJSON(KEYS.mistakes, {}); renderTab(); showToast("\u0110\u00e3 x\u00f3a to\u00e0n b\u1ed9 s\u1ed5 tay.", "success");
    });
  }
}

/* ------------------------------ Session Splitter Helper ------------------------------ */
function describeSessions(total, perSession) {
  const t = Math.max(1, parseInt(total, 10) || 1);
  const sz = clamp(parseInt(perSession, 10) || 50, 1, t);
  const totalSessions = Math.ceil(t / sz);
  const fullSessions = Math.floor(t / sz);
  const remainder = t % sz;
  let summary = "";
  if (totalSessions === 1) {
    summary = "1 phi\u00ean duy nh\u1ea5t (" + t + " c\u00e2u).";
  } else if (remainder === 0) {
    summary = "T\u1ef1 \u0111\u1ed9ng chia th\u00e0nh " + totalSessions + " phi\u00ean × " + sz + " c\u00e2u.";
  } else {
    summary = "T\u1ef1 \u0111\u1ed9ng chia th\u00e0nh " + totalSessions + " phi\u00ean: " + fullSessions + " phi\u00ean × " + sz + " c\u00e2u + 1 phi\u00ean cu\u1ed1i × " + remainder + " c\u00e2u.";
  }
  return { total: t, size: sz, totalSessions: totalSessions, fullSessions: fullSessions, remainder: remainder, summary: summary };
}

function currentExamPickMode() {
  const rs = document.getElementsByName("examPickMode");
  for (let i = 0; i < rs.length; i++) if (rs[i].checked) return rs[i].value;
  return "sessions";
}

function syncExamConfigVisibility() {
  const p = state.pending;
  if (!p) return;
  if (p.mode === "exam") {
    const pickMode = currentExamPickMode();
    toggleEl("cfgPractice", pickMode === "sessions");
    toggleEl("cfgChunkRow", false);
    toggleEl("chunkOptions", pickMode === "sessions");
    toggleEl("examCountField", pickMode === "random");
  } else {
    toggleEl("cfgPractice", p.mode === "practice" || p.mode === "flash");
    toggleEl("cfgChunkRow", true);
    toggleEl("chunkOptions", !!($("cfgChunk") && $("cfgChunk").checked));
    toggleEl("examCountField", false);
  }
}

/* ------------------------------ Config Modal ------------------------------ */
function openConfig(mode, deck) {
  let total = 0;
  if (mode === "mistake") total = mistakeCount(); else if (deck) total = deck.questions.length;
  if (total === 0) { showToast("Kh\u00f4ng c\u00f3 c\u00e2u h\u1ecfi n\u00e0o \u0111\u1ec3 b\u1eaft \u0111\u1ea7u.", "warning"); return; }
  state.pending = { mode: mode, deckId: deck ? deck.id : null, total: total };
  const titles = { practice: "Thi\u1ebft l\u1eadp ch\u1ebf \u0111\u1ed9 \u00d4n t\u1eadp", exam: "Thi\u1ebft l\u1eadp ch\u1ebf \u0111\u1ed9 Thi th\u1eed (Ki\u1ec3m tra)", flash: "Thi\u1ebft l\u1eadp ch\u1ebf \u0111\u1ed9 L\u1eadt th\u1ebb", mistake: "Luy\u1ec7n t\u1eadp S\u1ed5 tay c\u00e2u hay sai" };
  setText("configTitle", titles[mode] || "Thi\u1ebft l\u1eadp");
  setText("configSub", (deck ? deck.title + " – " : "") + total + " c\u00e2u h\u1ecfi");
  const canShuffle = can("shuffle");
  const q = $("cfgShuffleQ"); if (q) { q.checked = false; q.disabled = !canShuffle; }
  const o = $("cfgShuffleO"); if (o) { o.checked = false; o.disabled = !canShuffle; }
  const c = $("cfgChunk"); if (c) { c.checked = total > 50; c.disabled = false; }
  toggleEl("cfgLockNote", !canShuffle);
  const sz = $("chunkSize"); if (sz) { sz.max = String(total); sz.value = String(Math.min(50, total)); }
  toggleEl("cfgExamModeRow", mode === "exam");
  const rs = document.getElementsByName("examPickMode");
  for (let i = 0; i < rs.length; i++) rs[i].checked = rs[i].value === (total > 50 ? "sessions" : "random");
  toggleEl("cfgExam", mode === "exam");
  toggleEl("cfgShuffleOptRow", mode !== "flash");
  const ec = $("examCount"); if (ec) { ec.max = String(total); ec.value = String(Math.min(40, total)); }
  const em = $("examMinutes"); if (em) em.value = "45";
  syncExamConfigVisibility();
  updateChunkSelector();
  openModal("configModal");
}
function updateChunkSelector() {
  const sel = $("chunkSelect"), sizeEl = $("chunkSize");
  if (!sel || !sizeEl || !state.pending) return;
  const info = describeSessions(state.pending.total, sizeEl.value);
  setText("chunkSummary", "📊 " + info.summary);
  let html = "";
  for (let c = 1; c <= info.totalSessions; c++) {
    const s = (c - 1) * info.size + 1;
    const e = Math.min(c * info.size, info.total);
    const cnt = e - s + 1;
    html += '<option value="' + c + '">Phi\u00ean ' + c + "/" + info.totalSessions + " (C\u00e2u " + s + "–" + e + " · " + cnt + " c\u00e2u)</option>";
  }
  sel.innerHTML = html;
}
function prepareQuestion(q, deckId, shuffleOptions) {
  return {...QuizCore.prepare(q,shuffleOptions && shuffleArray),
    id: String(deckId)+"_"+q.id, origId:q.id, deckId,deckRevision:getDeck(deckId)?.revision||0};
}
function toggleOrder(order,id) {
  return order.includes(id) ? order.filter(x=>x!==id) : [...order,id];
}
function orderControls(q,order,locked) {
  return '<p>Chọn các mục theo thứ tự. Bấm lại để bỏ chọn.</p>' + q.options.map((opt,i)=>{
    const id=q.optionIds[i], pos=order.indexOf(id);
    return '<button class="option-card" data-sact="order-item" data-id="'+esc(id)+'" aria-pressed="'+(pos>=0)+'" '+(locked?"disabled":"")+'>'+(pos>=0?(pos+1)+". ":"")+renderRich(opt)+'</button>';
  }).join("");
}
function sliceBySelectedSession(allQs) {
  const info = describeSessions(allQs.length, $("chunkSize") ? $("chunkSize").value : "50");
  const chunk = clamp(parseInt($("chunkSelect") ? $("chunkSelect").value : "1", 10) || 1, 1, info.totalSessions);
  const start = (chunk - 1) * info.size;
  const end = Math.min(chunk * info.size, allQs.length);
  return {
    items: allQs.slice(start, end),
    label: "Phi\u00ean " + chunk + "/" + info.totalSessions + " (" + (end - start) + " c\u00e2u)"
  };
}
function startFromConfig() {
  const p = state.pending;
  if (!p) return;
  const shuffleQ = can("shuffle") && !!($("cfgShuffleQ") && $("cfgShuffleQ").checked);
  const shuffleO = can("shuffle") && !!($("cfgShuffleO") && $("cfgShuffleO").checked);
  try {
    if (p.mode === "mistake") {
      if (!requireFeature("mistake")) return;
      const mk = loadObj(KEYS.mistakes);
      let base = [];
      Object.keys(mk).forEach(function (k, i) {
        const m = mk[k];
        const nq = m && normalizeQuestion(m.question, i);
        if (nq && m.deckId) base.push({ q: nq, deckId: String(m.deckId) });
      });
      if (base.length === 0) { showToast("S\u1ed5 tay hi\u1ec7n \u0111ang tr\u1ed1ng.", "warning"); return; }
      if (shuffleQ) base = shuffleArray(base);
      closeModal("configModal");
      beginSession({ mode: "mistake", deckId: "mistake_bank", title: "S\u1ed5 tay c\u00e2u hay sai",
        questions: base.map(function (b) { return prepareQuestion(b.q, b.deckId, shuffleO); }) });
      return;
    }
    const deck = getDeck(p.deckId);
    if (!deck) { showToast("Kh\u00f4ng t\u00ecm th\u1ea5y b\u1ed9 \u0111\u1ec1.", "error"); return; }
    if (p.mode === "flash") {
      let qs = deck.questions.slice();
      let title = deck.title;
      if ($("cfgChunk") && $("cfgChunk").checked) {
        const sl = sliceBySelectedSession(qs);
        qs = sl.items; title += " – " + sl.label;
      }
      if (shuffleQ) qs = shuffleArray(qs);
      closeModal("configModal");
      state.flash = { deckId: deck.id, questions: qs.map(function (q) { return prepareQuestion(q, deck.id, false); }), index: 0, flipped: false };
      setText("flashTitle", title);
      navigateTo("/flashcards/play");
      return;
    }
    if (p.mode === "exam") {
      if (!requireFeature("exam")) return;
      let minutes = parseInt($("examMinutes") ? $("examMinutes").value : "45", 10);
      if (!(minutes > 0)) minutes = 45;
      minutes = Math.min(minutes, 600);
      let picked = [];
      let title = deck.title;
      if (currentExamPickMode() === "sessions") {
        const sl = sliceBySelectedSession(deck.questions);
        picked = shuffleQ ? shuffleArray(sl.items) : sl.items;
        title += " – " + sl.label;
      } else {
        let count = parseInt($("examCount") ? $("examCount").value : "40", 10);
        if (!Number.isFinite(count)) count = 40;
        count = clamp(count, 1, deck.questions.length);
        picked = shuffleArray(deck.questions).slice(0, count);
      }
      closeModal("configModal");
      beginSession({ mode: "exam", deckId: deck.id, title: title,
        questions: picked.map(function (q) { return prepareQuestion(q, deck.id, shuffleO); }),
        endTime: Date.now() + minutes * 60000, minutes: minutes });
      return;
    }
    let base = deck.questions.slice();
    let pTitle = deck.title;
    if ($("cfgChunk") && $("cfgChunk").checked) {
      const sl = sliceBySelectedSession(base);
      base = sl.items; pTitle += " – " + sl.label;
    }
    if (shuffleQ) base = shuffleArray(base);
    closeModal("configModal");
    beginSession({ mode: "practice", deckId: deck.id, title: pTitle,
      questions: base.map(function (q) { return prepareQuestion(q, deck.id, shuffleO); }) });
  } catch (e) { showToast("Kh\u00f4ng th\u1ec3 b\u1eaft \u0111\u1ea7u phi\u00ean l\u00e0m b\u00e0i. Vui l\u00f2ng th\u1eed l\u1ea1i.", "error"); }
}

/* ------------------------------ Study Session ------------------------------ */
let studyLaunch=0;
async function beginSession(cfg) {
  const launch=++studyLaunch;
  const invalid=cfg.questions.findIndex(q=>QuizCore.issue(q));
  if (invalid>=0 || !cfg.questions.length) return showToast(invalid<0?"Đề trống":"Câu "+(invalid+1)+" • "+QuizCore.issue(cfg.questions[invalid]),"error");
  if(cfg.questions.some(q=>q.image)){
    const error=await QuizCore.checkImages(cfg.questions);
    if(launch!==studyLaunch)return;
    if(error)return showToast(error,"error");
  }
  stopTimer();
  state.palFilter = null;
  state.session = {
    attemptId:crypto.randomUUID(),rulesVersion:1,mode: cfg.mode, deckId: cfg.deckId, title: cfg.title, questions: cfg.questions,
    currentIndex: 0, answers: {}, submitted: {}, flags: {}, notes: {}, review: false,
    endTime: cfg.endTime || 0, minutes: cfg.minutes || 0, startedAt: Date.now(), result: null
  };
  saveProgress();
  startTimer();
  navigateTo("/practice/session");
}
function startPractice(deck) {
  const resume = isResumable(deck.id);
  if (!resume) { openConfig("practice", deck); return; }
  const p = loadObj(KEYS.progress)[deck.id];
  stopTimer();
  state.palFilter = null;
  state.session = {
    mode: "practice", deckId: deck.id, title: deck.title, questions: p.sessionQuestions,
    currentIndex: clamp(parseInt(p.currentIndex, 10) || 0, 0, p.sessionQuestions.length - 1),
    answers: p.answers && typeof p.answers === "object" ? p.answers : {},
    submitted: p.submitted && typeof p.submitted === "object" ? p.submitted : {},
    flags: p.flags && typeof p.flags === "object" ? p.flags : {},
    notes:p.notes || {},attemptId:p.attemptId || crypto.randomUUID(),rulesVersion:1, review: false, endTime: 0, minutes: 0, startedAt: Date.now(), result: null
  };
  startTimer();
  navigateTo("/practice/session");
  showToast("\u0110\u00e3 kh\u00f4i ph\u1ee5c ti\u1ebfn \u0111\u1ed9 l\u00e0m b\u00e0i tr\u01b0\u1edbc \u0111\u00f3.", "info");
}
function examKey() { return "uet.exam.v1."+(state.user?.email?.toLowerCase() || "guest"); }
function forgetExam(s) {
  try {
    if (JSON.parse(sessionStorage.getItem(examKey()))?.attemptId===s.attemptId) sessionStorage.removeItem(examKey());
  } catch { showToast("Không xóa được bản nháp thi.", "warning"); }
}
function recoverExam() {
  try {
    const s=JSON.parse(sessionStorage.getItem(examKey()));
    if (!s || s.mode!=="exam" || !s.attemptId || !Number.isFinite(s.endTime) || !s.questions?.length ||
        s.questions.some(q=>QuizCore.issue(q)) || !s.questions[s.currentIndex]) return false;
    const old=loadArr(KEYS.history).find(x=>x?.attemptId===s.attemptId);
    if (old) { forgetExam(s); return false; }
    state.session=s;
    startTimer();
    queueMicrotask(()=>{if(state.session===s)tick();});
    return true;
  } catch { showToast("Không thể mở bản nháp thi.", "error"); return false; }
}
function examExpired(s) {
  if(s.mode!=="exam" || s.review || Date.now()<s.endTime) return false;
  tick();
  return true;
}
window.addEventListener("pageshow",()=>{ if(state.session)tick(); });
document.addEventListener("visibilitychange",()=>{if(!document.hidden && state.session)tick();});
function saveProgress() {
  const s = state.session;
  if (s?.mode==="exam" && !s.review) {
    try {sessionStorage.setItem(examKey(),JSON.stringify(s));}
    catch {showToast("Chưa lưu nháp thi. Giữ tab này mở.", "error");}
    return;
  }
  if(s?.mode==="adaptive"){
    if(Object.keys(s.submitted).length===s.questions.length)saveJSON(adaptiveKey("draft"),null,true);
    else saveJSON(adaptiveKey("draft"),s,true);
    return;
  }
  if (!s || s.mode !== "practice" || s.review) return;
  const prog = loadObj(KEYS.progress);
  prog[s.deckId] = { notes:s.notes, attemptId:s.attemptId,rulesVersion:1,currentIndex: s.currentIndex, answers: s.answers, submitted: s.submitted, flags: s.flags, sessionQuestions: s.questions, savedAt: Date.now() };
  saveJSON(KEYS.progress, prog);
}
function gradeAnswer(q,answer) {
  return QuizCore.grade(q, ["MCQ","ORDERING"].includes(QuizCore.kind(q)) ? answer : answer[0]);
}
function gradeQ(q, selected) { return gradeAnswer(q,selected).status==="correct"; }
function getAnswer(s, i) { return Array.isArray(s.answers[i]) ? s.answers[i] : []; }
function isRevealed(s, i) { return s.review || (s.mode !== "exam" && !!s.submitted[i]); }
function questionState(s, i) {
  if (isRevealed(s, i)) return gradeAnswer(s.questions[i], getAnswer(s, i)).status;
  return getAnswer(s, i).length > 0 ? "selected" : "none";
}
function countDone(s) {
  let done = 0;
  for (let k = 0; k < s.questions.length; k++) {
    if (s.review) done++;
    else if (s.mode === "exam" ? getAnswer(s, k).length > 0 : !!s.submitted[k]) done++;
  }
  return done;
}
function renderStudy() {
  const s = state.session;
  if (!s || !$("qText")) return;
  const total = s.questions.length;
  const i = clamp(s.currentIndex, 0, total - 1);
  s.currentIndex = i;
  measureActive();
  const q = s.questions[i];
  if (!q) return;

  setText("statusMode", MODE_LABEL[s.mode] + (s.review ? " (Xem l\u1ea1i)" : ""));
  setText("statusDeck", s.reviewMessage || s.title);
  const done = countDone(s);
  const pct = Math.round(done / total * 100);
  setText("statusProgressText", done + "/" + total);
  setText("statusPct", pct + "%");
  const fill = $("statusFill"); if (fill) fill.style.width = pct + "%";
  toggleEl("resetBtn", s.mode === "practice");
  toggleEl("finishBtn", !s.review);
  setText("finishBtn", s.mode === "exam" ? "N\u1ed9p b\u00e0i" : "Ho\u00e0n th\u00e0nh");

  const rb = $("examResult");
  if (rb) {
    if (s.review && s.result) {
      rb.innerHTML = '<div class="score">' + esc(s.result.score) + "/10</div><div>B\u1ea1n tr\u1ea3 l\u1eddi \u0111\u00fang <strong>" + s.result.correct + "/" + s.result.total + "</strong> c\u00e2u" +
        (s.result.unanswered > 0 ? " (" + s.result.unanswered + " c\u00e2u ch\u01b0a tr\u1ea3 l\u1eddi)" : "") + ". H\u00e3y xem l\u1ea1i chi ti\u1ebft t\u1eebng c\u00e2u b\u00ean d\u01b0\u1edbi.</div>";
      if (s.result.pending) rb.textContent="Chờ chấm "+s.result.pending+(s.result.max!=="0"?" • Tạm tính "+s.result.earned+"/"+s.result.max:"");
      rb.classList.remove("hidden");
    } else { rb.classList.add("hidden"); rb.innerHTML = ""; }
  }

  setText("qBadge", "C\u00e2u h\u1ecfi: " + (i + 1));
  setText("qHint", q.type === "multiple" ? "(Ch\u1ecdn nhi\u1ec1u \u0111\u00e1p \u00e1n)" : "(Ch\u1ecdn m\u1ed9t \u0111\u00e1p \u00e1n)");
  const fb = $("flagBtn");
  if (fb) { fb.setAttribute("aria-pressed", s.flags[i] ? "true" : "false"); fb.title = s.flags[i] ? "B\u1ecf \u0111\u00e1nh d\u1ea5u (ph\u00edm F)" : "\u0110\u00e1nh d\u1ea5u c\u00e2u h\u1ecfi (ph\u00edm F)"; }
  setHTML("qText", [q.instruction,q.context,q.text].filter(Boolean).map(x=>renderRich(x)).join("<br>"));
  const qImgSrc = safeImageUrl(q.image);
  setHTML("qImage", qImgSrc ? '<img src="' + esc(qImgSrc) + '" alt="H\u00ecnh minh h\u1ecda c\u00e2u h\u1ecfi" data-hide-on-error="1">' : "");

  const revealed = isRevealed(s, i);
  const ans = getAnswer(s, i);
  let oh = "";
  q.options.forEach(function (opt, idx) {
    const isSel = ans.indexOf(idx) !== -1;
    const isCor = q.correct.indexOf(idx) !== -1;
    let cls = "";
    if (revealed) { if (isCor) cls = "correct"; else if (isSel) cls = "wrong"; }
    else if (isSel) cls = "selected";
    oh += '<button type="button" class="option-card ' + cls + (revealed ? " locked" : "") + '" data-idx="' + idx + '" aria-pressed="' + (isSel ? "true" : "false") + '">' +
      '<span class="opt-badge">' + LETTERS.charAt(idx) + '</span><span class="opt-text rich-text">' + renderRich(opt) + "</span></button>";
  });
  const type=QuizCore.kind(q);
  if (type!=="MCQ") {
    setText("qHint",({TF_GROUP:"Đúng / Sai",SHORT_ANSWER:"Trả lời ngắn",ORDERING:"Sắp xếp",ESSAY:"Tự luận"})[type]);
    if (type==="ORDERING") oh=orderControls(q,ans,revealed);
    else if (type==="TF_GROUP") oh=q.tfStatements.map(st=>'<p>'+renderRich(st.text)+'</p>'+[true,false].map(v=>
      '<button class="btn '+(ans[0]?.[st.key]===v?"btn-primary":"btn-outline")+'" data-statement="'+esc(st.key)+'" data-value="'+v+'" '+(revealed?"disabled":"")+'>'+(v?"Đúng":"Sai")+'</button>').join("")).join("");
    else oh='<textarea class="inline-edit-input" aria-label="Câu trả lời" rows="'+(type==="ESSAY"?5:2)+'" '+(revealed?"readonly":"")+'>'+esc(ans[0]??"")+'</textarea>';
  }
  setHTML("optionsList", oh);
  if (type!=="MCQ" && !revealed) {
    $("optionsList").oninput=e=>{
      if (s!==state.session || isRevealed(s,i) || examExpired(s)) return;
      s.answers[i]=e.target.value.trim()?[e.target.value]:[];
      saveProgress();
    };
    $("optionsList").onclick=e=>{
      const b=e.target.closest("button");
      if (!b || s!==state.session || isRevealed(s,i) || examExpired(s)) return;
      if (b.dataset.statement) s.answers[i]=[{...ans[0],[b.dataset.statement]:b.dataset.value==="true"}];
      else if (b.dataset.id) s.answers[i]=toggleOrder(ans,b.dataset.id);
      saveProgress();renderStudy();
    };
  } else $("optionsList").onclick=$("optionsList").oninput=null;
  toggleEl("multiActions", s.mode !== "exam" && !s.review && q.type !== "single" && !s.submitted[i]);

  const fbx = $("feedbackBox");
  if (fbx) {
    if (revealed && s.mode !== "exam" && !s.review) {
      const ok = gradeQ(q, ans);
      fbx.className = "feedback " + (ok ? "ok" : "bad");
      fbx.textContent = gradeAnswer(q,ans).status==="pending" ? "Chờ chấm" : (ok ? "Ch\u00ednh x\u00e1c! " : "Ch\u01b0a ch\u00ednh x\u00e1c. ") + (s.notes[i] || "");
    } else { fbx.className = "feedback hidden"; fbx.textContent = ""; }
  }
  const ex = $("explainBox");
  if (ex) {
    if (revealed && q.explanation) { ex.innerHTML = "<strong>Gi\u1ea3i th\u00edch:</strong> " + renderRich(q.explanation); ex.classList.remove("hidden"); }
    else { ex.classList.add("hidden"); ex.innerHTML = ""; }
  }

  setText("posLabel", (i + 1) + " / " + total);
  const atStart = i === 0, atEnd = i >= total - 1;
  ["firstBtn", "prevBtn"].forEach(function (id) { const b = $(id); if (b) b.disabled = atStart; });
  ["nextBtn", "lastBtn"].forEach(function (id) { const b = $(id); if (b) b.disabled = atEnd; });

  if (!$("questionMenu")) {
    const btn=document.createElement("button");
    btn.className="btn btn-outline"; btn.id="questionMenu"; btn.type="button";
    btn.textContent="Bảng câu";btn.setAttribute("aria-controls","paletteGrid");
    btn.setAttribute("aria-expanded","false");
    $("nextBtn").before(btn);
    btn.onclick=()=>{
      const open=$("studyActive").classList.toggle("show-palette");
      btn.setAttribute("aria-expanded",String(open));
      if (open) $("paletteGrid").scrollIntoView({block:"nearest"});
    };
  }
  renderPalette();
  updateTimerUI();
}
function renderPalette() {
  const s = state.session;
  if (!s) return;
  const f = state.palFilter;
  const pills = document.querySelectorAll("#palFilters .pill");
  for (let k = 0; k < pills.length; k++) pills[k].classList.toggle("active", pills[k].getAttribute("data-filter") === f);
  let html = "", shown = 0;
  for (let k = 0; k < s.questions.length; k++) {
    if (f === "answered" && getAnswer(s, k).length === 0) continue;
    if (f === "unanswered" && getAnswer(s, k).length > 0) continue;
    if (f === "flagged" && !s.flags[k]) continue;
    const st = questionState(s, k);
    shown++;
    html += '<button type="button" class="pal-btn ' + (st === "none" ? "" : st) + (s.flags[k] ? " flagged" : "") + (k === s.currentIndex ? " current" : "") +
      '" data-idx="' + k + '" aria-label="C\u00e2u ' + (k + 1) + (s.flags[k] ? " (\u0111\u00e3 c\u1eafm c\u1edd)" : "") + '">' + (k + 1) + "</button>";
  }
  if (shown === 0) html = '<span class="muted" style="grid-column:1/-1">Kh\u00f4ng c\u00f3 c\u00e2u n\u00e0o ph\u00f9 h\u1ee3p b\u1ed9 l\u1ecdc.</span>';
  setHTML("paletteGrid", html);
}
function goTo(i) {
  if ($("studyActive")?.classList.contains("show-palette")) {
    $("studyActive").classList.remove("show-palette");
    $("questionMenu")?.setAttribute("aria-expanded","false");
    $("qText")?.scrollIntoView({block:"center"});
  }
  const s = state.session; if (!s) return; s.currentIndex = clamp(i, 0, s.questions.length - 1); saveProgress(); renderStudy(); }
function toggleFlag() { const s = state.session; if (!s) return; const i = s.currentIndex; if (s.flags[i]) delete s.flags[i]; else s.flags[i] = true; saveProgress(); renderStudy(); }
function selectOption(idx) {
  const s = state.session;
  if (!s || s.review || examExpired(s)) return;
  const i = s.currentIndex;
  const q = s.questions[i];
  if (!q || QuizCore.kind(q)!=="MCQ" || idx < 0 || idx >= q.options.length) return;
  if (s.mode !== "exam" && s.submitted[i]) return;
  let sel = getAnswer(s, i).slice();
  if (q.type === "multiple") {
    const p = sel.indexOf(idx);
    if (p === -1) sel.push(idx); else sel.splice(p, 1);
    sel.sort(function (a, b) { return a - b; });
  } else sel = [idx];
  s.answers[i] = sel;
  if (s.mode !== "exam" && q.type === "single") { submitCurrent(); return; }
  saveProgress();
  renderStudy();
}
function recordResult(s, i, ctx) {
  const q = s.questions[i];
  const result=gradeAnswer(q,getAnswer(s,i));
  if (ctx.records) ctx.records.push({q,answer:getAnswer(s,i),result});
  if (result.status==="pending") return false;
  const ok=result.status==="correct";
  const key = q.deckId + "_" + q.origId;
  ctx.stats.attempts++;
  if (ok) ctx.stats.correct++;
  if (q.deckId) ctx.stats.decks[q.deckId] = true;
  if (s.mode === "mistake") {
    const m = ctx.mistakes[key];
    if (ok) {
      if (m) {
        m.streak = (Number(m.streak) || 0) + 1;
        if (m.streak >= 2 && !loadJSON(adaptiveKey("enabled"),false)) { delete ctx.mistakes[key]; s.notes[i] = "\u0110\u00e3 \u0111\u00fang 2 l\u1ea7n li\u00ean ti\u1ebfp – c\u00e2u n\u00e0y \u0111\u01b0\u1ee3c lo\u1ea1i kh\u1ecfi s\u1ed5 tay."; }
        else s.notes[i] = "Chu\u1ed7i \u0111\u00fang: " + m.streak + "/2.";
      }
    } else if (m) { m.streak = 0; s.notes[i] = "Chu\u1ed7i \u0111\u00fang \u0111\u00e3 \u0111\u01b0\u1ee3c \u0111\u1eb7t l\u1ea1i v\u1ec1 0."; }
  } else if (!ok) {
    ctx.indexes ||= new Map();
    if (!ctx.indexes.has(q.deckId)) {
      const byId=new Map();
      for (const item of getDeck(q.deckId)?.questions || []) if (!byId.has(item.id)) byId.set(item.id,item);
      ctx.indexes.set(q.deckId,byId);
    }
    let orig=ctx.indexes.get(q.deckId).get(q.origId);
    if (!orig) orig = { ...q,id: q.origId, text: q.text, type: q.type, options: q.options, correct: q.correct, time: q.time, image: q.image, explanation: q.explanation };
    ctx.mistakes[key] = { deckId: q.deckId, question: orig, streak: 0 };
  }
  return ok;
}
function submitCurrent() {
  const s = state.session;
  if (!s || s.review || s.mode === "exam") return;
  const i = s.currentIndex;
  if (s.submitted[i]) return;
  if (getAnswer(s, i).length === 0) { showToast("Vui l\u00f2ng ch\u1ecdn \u00edt nh\u1ea5t m\u1ed9t \u0111\u00e1p \u00e1n.", "warning"); return; }
  measureActive();
  s.submitted[i] = true;
  const ctx = { stats: getStats(), mistakes: loadObj(KEYS.mistakes) };
  recordResult(s, i, ctx);
  logReview(s,i);
  saveJSON(KEYS.stats, ctx.stats);
  saveJSON(KEYS.mistakes, ctx.mistakes);
  saveProgress();
  renderStudy();
  updateChrome();
  if (Object.keys(s.submitted).length === s.questions.length) showToast("Ch\u00fac m\u1eebng! B\u1ea1n \u0111\u00e3 ho\u00e0n th\u00e0nh t\u1ea5t c\u1ea3 c\u00e2u h\u1ecfi.", "success");
}
function nextQuestion() { const s = state.session; if (s) goTo(s.currentIndex + 1); }
function prevQuestion() { const s = state.session; if (s) goTo(s.currentIndex - 1); }
function handleEnterKey() {
  const s = state.session;
  if (!s) return;
  const q = s.questions[s.currentIndex];
  if (s.mode !== "exam" && !s.review && q && q.type === "multiple" && !s.submitted[s.currentIndex] && getAnswer(s, s.currentIndex).length > 0) submitCurrent();
  else nextQuestion();
}

/* Timer + exam */
let activity=null;
function measureActive(){
  const now=performance.now(),s=state.session;
  if(activity && s===activity.s && state.tab==="study" && !document.hidden && !s.submitted[activity.i]){
    const elapsed=now-activity.at;
    if(elapsed>0 && elapsed<2500){
      s.active ||= {};
      s.active[activity.i]=Math.round((s.active[activity.i]||0)+elapsed);
    }
  }
  activity=s&&s.mode!=="exam"&&state.tab==="study"&&!document.hidden&&loadJSON(adaptiveKey("enabled"),false)
    ? {s,i:s.currentIndex,at:now}:null;
}
document.addEventListener("visibilitychange",()=>{activity=null;measureActive();});
function startTimer() { stopTimer(); state.timerId = setInterval(tick, 1000); updateTimerUI(); }
function stopTimer() { activity=null; if (state.timerId) { clearInterval(state.timerId); state.timerId = null; } }
function remainingSeconds(s) { return Math.max(0, Math.ceil((s.endTime - Date.now()) / 1000)); }
function tick() {
  measureActive();
  const s = state.session;
  if (!s || s.review) { stopTimer(); return; }
  if (s.mode === "exam" && remainingSeconds(s) <= 0) {
    stopTimer(); closeModal("confirmModal"); state.confirmCb = null;
    showToast("\u0110\u00e3 h\u1ebft gi\u1edd! B\u00e0i thi \u0111\u01b0\u1ee3c n\u1ed9p t\u1ef1 \u0111\u1ed9ng.", "warning");
    finishExam();
    return;
  }
  updateTimerUI();
}
function fmtClock(sec) { return String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0"); }
function updateTimerUI() {
  const s = state.session;
  const ring = $("timerRing"), txt = $("timerText"), lab = $("timerLabel");
  if (!s || !ring || !txt || !lab) return;
  ring.style.strokeDasharray = String(RING_C);
  let frac = 1, warn = false;
  if (s.review) {
    const sc = s.result ? (parseFloat(s.result.score)||0) : 0;
    txt.textContent = s.result ? s.result.score : "—"; lab.textContent = "\u0110i\u1ec3m h\u1ec7 10"; frac = clamp(sc / 10, 0, 1);
  } else if (s.mode === "exam") {
    const rem = remainingSeconds(s);
    txt.textContent = fmtClock(rem); lab.textContent = "Th\u1eddi gian c\u00f2n l\u1ea1i"; frac = s.minutes > 0 ? clamp(rem / (s.minutes * 60), 0, 1) : 0; warn = rem <= 60;
  } else {
    txt.textContent = fmtClock(Math.max(0, Math.round((Date.now() - s.startedAt) / 1000)));
    lab.textContent = "Th\u1eddi gian phi\u00ean h\u1ecdc"; frac = s.questions.length ? clamp(countDone(s) / s.questions.length, 0, 1) : 0;
  }
  ring.style.strokeDashoffset = String(RING_C * (1 - frac));
  ring.classList.toggle("warn", warn);
}
function finishExam() {
  const s = state.session;
  if (!s || s.mode !== "exam" || s.review) return;
  stopTimer();
  const ctx = { stats: getStats(), mistakes: loadObj(KEYS.mistakes) };
  ctx.records=[];
  let correct = 0, unanswered = 0;
  s.questions.forEach(function (q, i) { if (recordResult(s, i, ctx)) correct++; if(ctx.records.at(-1).result.status==="blank") unanswered++; });
  const total = s.questions.length;
  const records=ctx.records;
  const totals=QuizCore.total(records);
  const score = totals.score ?? "Chờ chấm";
  const hist = loadArr(KEYS.history);
  const existing=hist.find(x=>x?.attemptId===s.attemptId);
  if (existing) {
    forgetExam(s);
    s.review=true; s.result=existing;
    renderStudy();
    return;
  }
  hist.push({ attemptId:s.attemptId,rulesVersion:1,records,totals,deckId: s.deckId, deckTitle: s.title, date: new Date().toISOString(), score: score, correct: correct, total: total });
  if (saveJSON(KEYS.history, hist)) {
    saveJSON(KEYS.stats, ctx.stats);
    saveJSON(KEYS.mistakes, ctx.mistakes);
    forgetExam(s);
  } else showToast("Chưa lưu lịch sử thi. Giữ tab để xem kết quả và thử lại sau khi giải phóng bộ nhớ.", "error");
  s.review = true;
  s.result = { ...totals,score: score, correct: correct, total: total, unanswered: unanswered };
  s.currentIndex = 0;
  state.palFilter = null;
  if (state.tab !== "study") showTab("study"); else renderTab();
  window.scrollTo(0, 0);
}
function requestFinish() {
  const s = state.session;
  if (!s || s.review) return;
  if (s.mode === "exam") {
    let un = 0;
    for (let i = 0; i < s.questions.length; i++) if (getAnswer(s, i).length === 0) un++;
    showConfirm("N\u1ed9p b\u00e0i thi", un > 0 ? "B\u1ea1n c\u00f2n " + un + " c\u00e2u ch\u01b0a tr\u1ea3 l\u1eddi. B\u1ea1n c\u00f3 ch\u1eafc ch\u1eafn mu\u1ed1n n\u1ed9p b\u00e0i?" : "B\u1ea1n c\u00f3 ch\u1eafc ch\u1eafn mu\u1ed1n n\u1ed9p b\u00e0i?", finishExam);
  } else {
    const done = countDone(s);
    showConfirm("Ho\u00e0n th\u00e0nh phi\u00ean h\u1ecdc", "B\u1ea1n \u0111\u00e3 ho\u00e0n th\u00e0nh " + done + "/" + s.questions.length + " c\u00e2u. K\u1ebft th\u00fac phi\u00ean h\u1ecdc b\u00e2y gi\u1edd?", function () {
      showToast("\u0110\u00e3 k\u1ebft th\u00fac phi\u00ean h\u1ecdc: " + done + "/" + s.questions.length + " c\u00e2u.", "success");
      leaveStudy();
    });
  }
}
function leaveStudy() { if(state.session?.mode==="exam")forgetExam(state.session); stopTimer(); state.session = null; navigateTo("/practice", { replace: true }); }
function requestExit() {
  const s = state.session;
  if (!s) return;
  if (s.mode === "exam" && !s.review) showConfirm("Tho\u00e1t b\u00e0i thi", "N\u1ebfu tho\u00e1t b\u00e2y gi\u1edd, b\u00e0i thi \u0111ang l\u00e0m s\u1ebd b\u1ecb h\u1ee7y v\u00e0 kh\u00f4ng \u0111\u01b0\u1ee3c l\u01b0u \u0111i\u1ec3m. B\u1ea1n c\u00f3 ch\u1eafc ch\u1eafn?", leaveStudy);
  else leaveStudy();
}
function requestReset() {
  const s = state.session;
  if (!s || s.mode !== "practice") return;
  const deck = getDeck(s.deckId);
  showConfirm("L\u00e0m l\u1ea1i t\u1eeb \u0111\u1ea7u", "To\u00e0n b\u1ed9 ti\u1ebfn \u0111\u1ed9 \u00f4n t\u1eadp c\u1ee7a b\u1ed9 \u0111\u1ec1 n\u00e0y s\u1ebd b\u1ecb x\u00f3a. B\u1ea1n c\u00f3 ch\u1eafc ch\u1eafn mu\u1ed1n l\u00e0m l\u1ea1i t\u1eeb \u0111\u1ea7u?", function () {
    const prog = loadObj(KEYS.progress); delete prog[s.deckId]; saveJSON(KEYS.progress, prog);
    stopTimer(); state.session = null; renderTab();
    if (deck) openConfig("practice", deck);
  });
}

/* ------------------------------ Flashcards ------------------------------ */
function renderFlash() {
  const f = state.flash;
  if (!f) return;
  const q = f.questions[f.index];
  if (!q) return;
  const card = $("flipCard"); if (card) card.classList.toggle("flipped", f.flipped);
  const fImgSrc = safeImageUrl(q.image);
  setHTML("flashFront", '<div class="f-text">' + renderRich(q.text) + "</div>" + (fImgSrc ? '<img src="' + esc(fImgSrc) + '" alt="H\u00ecnh minh h\u1ecda" data-hide-on-error="1">' : ""));
  const answers = q.correct.map(function (c) { return "<li>" + LETTERS.charAt(c) + ". " + renderRich(q.options[c]) + "</li>"; }).join("");
  setHTML("flashBack", "<strong>\u0110\u00e1p \u00e1n \u0111\u00fang:</strong><ul>" + answers + "</ul>" + (q.explanation ? '<div class="f-expl"><strong>Gi\u1ea3i th\u00edch:</strong> ' + renderRich(q.explanation) + "</div>" : ""));
  setText("flashCounter", (f.index + 1) + "/" + f.questions.length);
  const p = $("flashPrevBtn"); if (p) p.disabled = f.index === 0;
  const n = $("flashNextBtn"); if (n) n.disabled = f.index >= f.questions.length - 1;
}
function flashFlip() { if (state.flash) { state.flash.flipped = !state.flash.flipped; renderFlash(); } }
function flashMove(d) {
  const f = state.flash;
  if (!f) return;
  const ni = clamp(f.index + d, 0, f.questions.length - 1);
  if (ni === f.index) return;
  f.index = ni; f.flipped = false;
  renderFlash();
}

/* ------------------------------ Import / Export (Synced 11-Column) ------------------------------ */
function parseWorkbookRows(rows) {
  const out = { questions: [], errors: [], valid: 0 };
  if (!Array.isArray(rows) || rows.length === 0) { out.errors.push("File kh\u00f4ng c\u00f3 d\u1eef li\u1ec7u c\u00e2u h\u1ecfi."); return out; }
  const keys = Object.keys(rows[0]).map(function (k) { return k.trim(); });
  const missing = XLSX_HEADERS.filter(function (h) { return keys.indexOf(h) === -1; });
  if (missing.length > 0) { out.errors.push("File thi\u1ebfu c\u00e1c c\u1ed9t b\u1eaft bu\u1ed9c: " + missing.join(", ")); return out; }
  const ts = Date.now();
  rows.forEach(function (row, index) {
    const line = index + 2;
    const cell = function (h) {
      let v = row[h];
      if (v === undefined) {
        const matchKey = Object.keys(row).find(function (k) { return k.trim() === h; });
        if (matchKey) v = row[matchKey];
      }
      return v === undefined || v === null ? "" : v;
    };
    if (XLSX_HEADERS.every(function (h) { return String(cell(h)).replace(/\u00A0/g, " ").trim() === ""; })) return;
    const errs = [];
    const text = String(cell("Question Text")).replace(/\u00A0/g, " ").trim();
    if (!text) errs.push("D\u00f2ng " + line + ": Thi\u1ebfu n\u1ed9i dung c\u00e2u h\u1ecfi");
    const rawOpts = [];
    const origToCompact = {};
    for (let n = 1; n <= 5; n++) {
      const v = String(cell("Option " + n)).replace(/\u00A0/g, " ").trim();
      if (v) { origToCompact[n - 1] = rawOpts.length; rawOpts.push(v); }
    }
    if (rawOpts.length < 2) errs.push("D\u00f2ng " + line + ": C\u1ea7n \u00edt nh\u1ea5t 2 ph\u01b0\u01a1ng \u00e1n tr\u1ea3 l\u1eddi");
    const rawAns = String(cell("Correct Answer")).replace(/\u00A0/g, " ").trim();
    let tokens = rawAns.split(/[,;\/\s]+/).map(function (t) { return t.replace(/[.()]/g, "").trim(); }).filter(Boolean);
    let correct = tokens.map(function (t) {
      let origIdx = -1;
      if (/^[1-5]$/.test(t)) origIdx = Number(t) - 1;
      else if (/^[A-Ea-e]$/.test(t)) origIdx = "ABCDE".indexOf(t.toUpperCase());
      if (origIdx === -1) return -1;
      return origToCompact[origIdx] !== undefined ? origToCompact[origIdx] : (origIdx < rawOpts.length ? origIdx : -1);
    });
    correct = Array.from(new Set(correct)).sort(function (a, b) { return a - b; });
    if (correct.length === 0 || correct.some(function (c) { return c < 0 || c >= rawOpts.length; })) {
      errs.push("D\u00f2ng " + line + ": \u0110\u00e1p \u00e1n \u0111\u00fang kh\u00f4ng h\u1ee3p l\u1ec7 (\"" + rawAns + "\")");
    }
    if (errs.length > 0) { errs.forEach(function (e) { out.errors.push(e); }); return; }
    const rawType = String(cell("Question Type")).trim().toLowerCase();
    const type = (rawType === "checkbox" || correct.length > 1) ? "multiple" : "single";
    const tm = parseInt(cell("Time in seconds"), 10);
    out.questions.push({
      id: "q_" + ts + "_" + out.questions.length,
      text: text,
      type: type,
      options: rawOpts,
      correct: correct,
      time: tm > 0 ? tm : 30,
      image: String(cell("Image Link")).trim(),
      explanation: String(cell("Answer explanation")).trim()
    });
  });
  out.valid = out.questions.length;
  if (out.valid === 0 && out.errors.length === 0) out.errors.push("File kh\u00f4ng c\u00f3 d\u00f2ng c\u00e2u h\u1ecfi n\u00e0o.");
  return out;
}

function addOrMergeDeck(opts) {
  // opts: { mode: 'new'|'merge', title, tag, targetDeckId, questions }
  const qs = Array.isArray(opts.questions) ? opts.questions.map(normalizeQuestion).filter(Boolean) : [];
  if(qs.length!==opts.questions?.length||qs.some(q=>QuizCore.issue(q))){showToast("Đề còn câu lỗi. Hãy sửa trước khi lưu.","warning");return null;}
  if (qs.length === 0) { showToast("Ch\u01b0a c\u00f3 c\u00e2u h\u1ecfi h\u1ee3p l\u1ec7 \u0111\u1ec3 nh\u1eadp.", "warning"); return null; }
  const limits = effectiveLimits();
  const decks = loadArr(KEYS.decks);
  const ts = Date.now();
  let savedDeck = null;

  if (opts.mode === "merge") {
    if (!requireFeature("merge")) return null;
    const target = decks.filter(function (d) { return d && String(d.id) === String(opts.targetDeckId); })[0];
    if (!target || !Array.isArray(target.questions)) { showToast("Vui l\u00f2ng ch\u1ecdn m\u1ed9t b\u1ed9 \u0111\u1ec1 c\u00e1 nh\u00e2n \u0111\u1ec3 g\u1ed9p.", "warning"); return null; }
    if (target.questions.length + qs.length > limits.maxQ) {
      promptUpgrade("G\u00f3i " + limits.name + " ch\u1ec9 cho ph\u00e9p t\u1ed1i \u0111a " + limits.maxQ + " c\u00e2u m\u1ed7i b\u1ed9 \u0111\u1ec1.");
      return null;
    }
    const offset = target.questions.length;
    qs.forEach(function (q, i) { target.questions.push(Object.assign({}, q, { id: "q_" + ts + "_" + (offset + i) })); });
    savedDeck = target;
  } else {
    const title = String(opts.title || "").trim();
    const tag = String(opts.tag || "").trim();
    if (!title) { showToast("Vui l\u00f2ng nh\u1eadp t\u00ean b\u1ed9 \u0111\u1ec1.", "warning"); return null; }
    if (getUserDecks().length >= limits.maxDecks) {
      promptUpgrade("G\u00f3i " + limits.name + " ch\u1ec9 cho ph\u00e9p t\u1ed1i \u0111a " + limits.maxDecks + " b\u1ed9 \u0111\u1ec1 c\u00e1 nh\u00e2n.");
      return null;
    }
    if (qs.length > limits.maxQ) {
      promptUpgrade("G\u00f3i " + limits.name + " ch\u1ec9 cho ph\u00e9p t\u1ed1i \u0111a " + limits.maxQ + " c\u00e2u m\u1ed7i b\u1ed9 \u0111\u1ec1.");
      return null;
    }
    savedDeck = {
      id: "user_" + crypto.randomUUID(),gradeLevel:opts.gradeLevel || "",subject:opts.subject || "",
      title: title,
      tag: tag || "Ch\u01b0a ph\u00e2n lo\u1ea1i",
      isBuiltIn: false,
      questions: qs.map(q=>({...q,sourceId:q.id,id:crypto.randomUUID()}))
    };
    decks.push(savedDeck);
  }
  if (!saveJSON(KEYS.decks, decks)) return null;
  rebuildDecks();
  renderTab();
  showToast("\u0110\u00e3 nh\u1eadp " + qs.length + " c\u00e2u h\u1ecfi v\u00e0o Kho \u0111\u1ec1 th\u00e0nh c\u00f4ng!", "success");
  return savedDeck;
}

function openImport() {
  state.importResult = null;
  const f = $("importFile"); if (f) f.value = "";
  const n = $("importName"); if (n) n.value = "";
  const t = $("importTag"); if (t) t.value = "";
  const radios = document.getElementsByName("importMode");
  for (let i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === "new";
  toggleEl("newDeckFields", true);
  toggleEl("mergeFields", false);
  toggleEl("importPreview", false);
  setHTML("importPreview", "");
  const c = $("importConfirm"); if (c) c.disabled = true;
  const rm = $("radioMerge"); if (rm) rm.disabled = !can("merge");
  toggleEl("mergeLock", !can("merge"));
  const users = getUserDecks();
  const sel = $("mergeSelect");
  if (sel) {
    sel.innerHTML = users.length
      ? users.map(function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.title) + " (" + d.questions.length + " c\u00e2u)</option>"; }).join("")
      : '<option value="">Ch\u01b0a c\u00f3 b\u1ed9 \u0111\u1ec1 c\u00e1 nh\u00e2n n\u00e0o</option>';
  }
  openModal("importModal");
}
function currentImportMode() {
  const radios = document.getElementsByName("importMode");
  for (let i = 0; i < radios.length; i++) if (radios[i].checked) return radios[i].value;
  return "new";
}
function renderImportPreview() {
  const r = state.importResult;
  if (!r) return;
  let html = '<div class="ok-line">H\u1ee3p l\u1ec7: ' + r.valid + " c\u00e2u h\u1ecfi</div>";
  if (r.errors.length > 0) {
    html += '<div class="err-line">L\u1ed7i: ' + r.errors.length + " m\u1ee5c (c\u00e1c d\u00f2ng l\u1ed7i s\u1ebd b\u1ecb b\u1ecf qua)</div><ul>" +
      r.errors.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul>";
  }
  setHTML("importPreview", html);
  toggleEl("importPreview", true);
  const c = $("importConfirm"); if (c) c.disabled = r.valid === 0;
}
async function onImportFile(e) {
  const file = e.target && e.target.files ? e.target.files[0] : null;
  state.importResult = null;
  const c = $("importConfirm"); if (c) c.disabled = true;
  if (!file) { toggleEl("importPreview", false); return; }
  if (/\.(json|md)$/i.test(file.name)) {
    try {
      if(/\.md$/i.test(file.name)&&!(await Features.ensure("markdown")))return;
      const raw=await file.text();
      if ($("importFile").files[0]!==file) return;
      const deck=/\.json$/i.test(file.name)?JSON.parse(raw):AIDigitizer.createIncrementalParser().parseFull(raw);
      if (!Array.isArray(deck.questions) || !deck.questions.length) throw Error("Không có câu hỏi.");
      const seen=new Set();
      const questions=deck.questions.map((q,i)=>{
        if(q?.id && seen.has(q.id))throw Error("Câu "+(i+1)+" • Trùng ID");
        if(q?.id)seen.add(q.id);
        if(q?.contextId && deck.contexts?.[q.contextId])q={...q,context:deck.contexts[q.contextId].content};
        if(q?.type==="single" && q.correct?.length!==1)throw Error("Câu "+(i+1)+" • Cần một đáp án đúng");
        const item=normalizeQuestion(q,i);
        if (!item || QuizCore.issue(item)) throw Error("Câu "+(i+1)+" • "+(QuizCore.issue(item) || "Không hợp lệ"));
        return item;
      });
      const imageError=await QuizCore.checkImages(questions);
      if($("importFile").files[0]!==file)return;
      if(imageError)throw Error(imageError);
      state.importResult={questions,valid:questions.length,errors:[],gradeLevel:deck.gradeLevel,subject:deck.subject};
      $("importName").value=deck.title || deck.meta?.title || file.name.replace(/\.[^.]+$/,"");
      $("importTag").value=deck.tag || "";
    } catch (err) {
      state.importResult={questions:[],valid:0,errors:[err instanceof SyntaxError?"JSON không hợp lệ":err.message]};
    }
    renderImportPreview();
    return;
  }
  if(!window.XLSX && !(await Features.ensure("excel")))return;
  if (typeof XLSX === "undefined") { showToast("Th\u01b0 vi\u1ec7n \u0111\u1ecdc Excel ch\u01b0a t\u1ea3i xong. Vui l\u00f2ng th\u1eed l\u1ea1i.", "error"); return; }
  const reader = new FileReader();
  reader.onerror = function () { showToast("Kh\u00f4ng th\u1ec3 \u0111\u1ecdc file \u0111\u00e3 ch\u1ecdn.", "error"); };
  reader.onload = function (ev) {
    try {
      const wb = XLSX.read(new Uint8Array(ev.target.result), { type: "array" });
      const name = wb.SheetNames && wb.SheetNames[0];
      const ws = name ? wb.Sheets[name] : null;
      if (!ws) throw new Error("no sheet");
      const rows = XLSX.utils.sheet_to_json(ws, { defval: "" });
      state.importResult = parseWorkbookRows(rows);
      const nameEl = $("importName");
      if (nameEl && !nameEl.value.trim()) nameEl.value = file.name.replace(/\.[^.]+$/, "");
      renderImportPreview();
    } catch (err) {
      state.importResult = null;
      setHTML("importPreview", '<div class="err-line">Kh\u00f4ng th\u1ec3 \u0111\u1ecdc file Excel. Vui l\u00f2ng ki\u1ec3m tra l\u1ea1i \u0111\u1ecbnh d\u1ea1ng.</div>');
      toggleEl("importPreview", true);
    }
  };
  try { reader.readAsArrayBuffer(file); } catch (err) { showToast("Kh\u00f4ng th\u1ec3 \u0111\u1ecdc file \u0111\u00e3 ch\u1ecdn.", "error"); }
}
function confirmImport() {
  const r = state.importResult;
  if (!r || r.valid === 0) { showToast("Ch\u01b0a c\u00f3 c\u00e2u h\u1ecfi h\u1ee3p l\u1ec7 \u0111\u1ec3 nh\u1eadp.", "warning"); return; }
  const saved = addOrMergeDeck({
    mode: currentImportMode(),gradeLevel:r.gradeLevel,subject:r.subject,
    title: $("importName") ? $("importName").value.trim() : "",
    tag: $("importTag") ? $("importTag").value.trim() : "",
    targetDeckId: $("mergeSelect") ? $("mergeSelect").value : "",
    questions: r.questions
  });
  if (saved) closeModal("importModal");
}
async function downloadTemplate() {
  if(!window.XLSX && !(await Features.ensure("excel")))return;
  if (typeof XLSX === "undefined") { showToast("Th\u01b0 vi\u1ec7n Excel ch\u01b0a t\u1ea3i xong. Vui l\u00f2ng th\u1eed l\u1ea1i.", "error"); return; }
  try {
    const rows = [
      XLSX_HEADERS,
      ["T\u00ednh gi\u1edbi h\u1ea1n $L = \\lim_{x \\to 0} \\frac{\\sin 3x}{x}$:", "Multiple Choice", "1", "3", "$\\frac{1}{3}$", "0", "", "2", 30, "", "\u00c1p d\u1ee5ng $\\lim_{u \\to 0} \\frac{\\sin u}{u} = 1$, suy ra $L = 3$."],
      ["Choose the word whose underlined part differs in pronunciation:", "Multiple Choice", "biom<u>a</u>ss", "a<u>c</u>tivity", "effi<u>c</u>ient", "<u>a</u>lthough", "", "1", 30, "", "Ph\u1ea7n g\u1ea1ch ch\u00e2n \u1edf <b>biomass</b> ph\u00e1t \u00e2m kh\u00e1c c\u00e1c ph\u01b0\u01a1ng \u00e1n c\u00f2n l\u1ea1i."],
      ["Nh\u1eefng s\u1ed1 n\u00e0o l\u00e0 s\u1ed1 nguy\u00ean t\u1ed1?", "Checkbox", "2", "4", "5", "9", "", "1,3", 45, "", "2 v\u00e0 5 l\u00e0 s\u1ed1 nguy\u00ean t\u1ed1."]
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Questions");
    XLSX.writeFile(wb, "AI_Tutor.xlsx");
  } catch (e) { showToast("Kh\u00f4ng th\u1ec3 t\u1ea1o file m\u1eabu.", "error"); }
}
function exportJSON(deck) {
  try {
    downloadBlob(new Blob([JSON.stringify(deck, null, 2)], { type: "application/json" }), fileSafe(deck.title) + ".json");
  } catch (e) { showToast("Kh\u00f4ng th\u1ec3 xu\u1ea5t file .json.", "error"); }
}
async function exportXLSX(deck) {
  if (deck.questions.some(q=>QuizCore.kind(q)!=="MCQ" || q.context || q.instruction || q.weight!=null)) {
    showConfirm("Xuất bản đầy đủ","Excel thiếu kiểu câu, mã lựa chọn, ngữ liệu hoặc trọng số. Xuất JSON đầy đủ?",()=>exportJSON(deck));
    return;
  }
  if(!window.XLSX && !(await Features.ensure("excel")))return;
  if (typeof XLSX === "undefined") { showToast("Th\u01b0 vi\u1ec7n Excel ch\u01b0a t\u1ea3i xong. Vui l\u00f2ng th\u1eed l\u1ea1i.", "error"); return; }
  try {
    const rows = [XLSX_HEADERS];
    deck.questions.forEach(function (q) {
      const o = [];
      for (let n = 0; n < 5; n++) o.push(q.options[n] !== undefined ? q.options[n] : "");
      rows.push([q.text, q.type === "multiple" ? "Checkbox" : "Multiple Choice", o[0], o[1], o[2], o[3], o[4],
        q.correct.map(function (c) { return c + 1; }).join(","), q.time || 30, q.image || "", q.explanation || ""]);
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Questions");
    XLSX.writeFile(wb, fileSafe(deck.title) + ".xlsx");
  } catch (e) { showToast("Kh\u00f4ng th\u1ec3 xu\u1ea5t file .xlsx.", "error"); }
}

/* ------------------------------ 5-Tier Pricing & Manual Approval Checkout ------------------------------ */
function getPayCfg() {
  const c = loadObj(KEYS.payCfg);
  const d = DEFAULT_PAYMENT_CONFIG;
  const rawAcc = String(c.accountNo || "").trim();
  const rawBank = String(c.bankId || "").trim().toUpperCase();
  if (!rawAcc || rawAcc === "31122007" || rawBank === "970414" || rawBank === "MBV") {
    return {
      bankName: d.bankName,
      bankId: d.bankId,
      accountNo: d.accountNo,
      accountName: d.accountName
    };
  }
  return {
    bankName: String(c.bankName || d.bankName).trim(),
    bankId: String(c.bankId || d.bankId).trim(),
    accountNo: rawAcc,
    accountName: String(c.accountName || d.accountName).trim()
  };
}
function ensurePayCfg() { if (!loadJSON(KEYS.payCfg, null)) saveJSON(KEYS.payCfg, getPayCfg()); }
function getVouchers() {
  return loadArr(KEYS.vouchers).filter(function (v) { return v && typeof v.code === "string" && Number(v.discountPercent) > 0; });
}

async function activateUnranked() {
  if (!state.user) return;
  const email = state.user.email.toLowerCase();
  if (tierRank() >= 2) { showToast("B\u1ea1n \u0111ang s\u1edf h\u1eefu g\u00f3i cao h\u01a1n Unranked.", "info"); return; }
  const subs = loadObj(KEYS.subs);
  subs[email] = { tier: "unranked", since: Date.now(), expires: Date.now() + 365 * DAY_MS };
  const r = await apiCall("/api/subscriptions/unranked", "POST", { email: email });
  if (r && r._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + r._err, "error"); return; }
  saveJSON(KEYS.subs, subs);
  updateChrome();
  renderTab();
  showToast("\u0110\u00e3 k\u00edch ho\u1ea1t ngay g\u00f3i Unranked (0\u0111/n\u0103m) th\u00e0nh c\u00f4ng!", "success");
}

async function adminSwitchOwnTier(code) {
  if (!assertAdmin() || !state.user || !TIERS[code] || code === "none") return;
  const email = state.user.email.toLowerCase();
  const r = await apiCall("/api/admin/subscriptions", "POST", { email: email, tier: code });
  if (r && r._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + r._err, "error"); return; }
  adminActivatePaidTier(email, code);
  updateChrome();
  renderTab();
  showToast("\u0110\u00e3 k\u00edch ho\u1ea1t tr\u1ef1c ti\u1ebfp g\u00f3i " + TIERS[code].name + " cho t\u00e0i kho\u1ea3n Admin (kh\u00f4ng qua h\u00e0ng ch\u1edd duy\u1ec7t).", "success");
}

function renderPricing() {
  const adm = isAdmin();
  const cur = currentTier();
  const curRank = TIER_ORDER.indexOf(cur);
  const sub = state.user ? getActiveSub(state.user.email) : null;
  const pendings = state.user ? getUserPendingReqs(state.user.email) : [];
  const pendingPlans = {};
  pendings.forEach(function (r) { pendingPlans[r.plan] = r; });

  setText("pricingNote", adm
    ? "👑 Admin (Diamond): B\u1ea1n c\u00f3 m\u1eb7c \u0111\u1ecbnh to\u00e0n quy\u1ec1n Diamond VIP kh\u00f4ng gi\u1edbi h\u1ea1n. B\u1ea1n c\u00f3 th\u1ec3 b\u1ea5m \"K\u00edch ho\u1ea1t ngay (Admin)\" tr\u00ean b\u1ea5t k\u1ef3 g\u00f3i n\u00e0o \u0111\u1ec3 chuy\u1ec3n \u0111\u1ed5i th\u1eed nghi\u1ec7m tr\u1ef1c ti\u1ebfp."
    : (cur === "none"
      ? "K\u00edch ho\u1ea1t mi\u1ec5n ph\u00ed g\u00f3i Unranked (0\u0111/n\u0103m) ho\u1eb7c ch\u1ecdn 1 trong 4 h\u1ea1ng g\u00f3i cao c\u1ea5p — qu\u00e9t VietQR MB Bank \u0111\u1ec3 h\u1ec7 th\u1ed1ng API c\u1ee7a Ph\u1ea1m \u0110\u1ee9c Hi\u1ebfu t\u1ef1 \u0111\u1ed9ng k\u00edch ho\u1ea1t trong v\u00e0i gi\u00e2y."
      : "G\u00f3i hi\u1ec7n t\u1ea1i c\u1ee7a b\u1ea1n: " + TIERS[cur].icon + " " + TIERS[cur].full + (sub ? " • H\u1ebft h\u1ea1n: " + fmtDate(sub.expires) : "")));

  // Pending / Rejected status banner on Pricing (strictly reflects live server state)
  const pBox = $("pricingPendingBox");
  if (pBox) {
    const ownAllReqs = state.user
      ? loadArr(KEYS.payReqs).filter(function (r) { return r && String(r.userEmail || "").toLowerCase() === state.user.email.toLowerCase(); })
      : [];
    const latestReq = ownAllReqs.length > 0 ? ownAllReqs[ownAllReqs.length - 1] : null;
    if (pendings.length > 0 && !adm) {
      pBox.style.background = "";
      pBox.style.borderColor = "";
      pBox.style.color = "";
      pBox.innerHTML = pendings.map(function (r) {
        return "<div>⏳ <strong>\u0110ang ch\u1edd duy\u1ec7t g\u00f3i " + esc(TIERS[r.plan] ? TIERS[r.plan].name : r.plan) + "</strong> (" + esc(fmtMoney(r.amount)) + ") • G\u1eedi l\u00fac " + esc(fmtDateTime(r.createdAt)) + "</div>";
      }).join("");
      pBox.classList.remove("hidden");
    } else if (!adm && latestReq && latestReq.status === "rejected" && state.dismissedRejectReqId !== latestReq.id) {
      pBox.style.background = "rgba(244,63,94,0.08)";
      pBox.style.borderColor = "rgba(244,63,94,0.35)";
      pBox.style.color = "#9f1239";
      const planLabel = TIERS[latestReq.plan] ? TIERS[latestReq.plan].name : latestReq.plan;
      const reasonTxt = latestReq.rejectReason || "Y\u00eau c\u1ea7u thanh to\u00e1n kh\u00f4ng h\u1ee3p l\u1ec7";
      pBox.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px">' +
          '<div>\u274c <strong>Y\u00eau c\u1ea7u thanh to\u00e1n g\u00f3i ' + esc(planLabel) + ' b\u1ecb t\u1eeb ch\u1ed1i:</strong> ' + esc(reasonTxt) + '</div>' +
          '<button type="button" class="btn btn-outline btn-sm" id="dismissRejectNoticeBtn" aria-label="\u0110\u00f3ng th\u00f4ng b\u00e1o">\u00d7</button>' +
        '</div>';
      pBox.classList.remove("hidden");
      const dBtn = $("dismissRejectNoticeBtn");
      if (dBtn) {
        dBtn.onclick = function () {
          state.dismissedRejectReqId = latestReq.id;
          pBox.classList.add("hidden");
          pBox.innerHTML = "";
        };
      }
    } else {
      pBox.style.background = "";
      pBox.style.borderColor = "";
      pBox.style.color = "";
      pBox.classList.add("hidden");
      pBox.innerHTML = "";
    }
  }

  // Unranked Banner (Tier 1 - Free 0 VND / year)
  const unBtn = adm
    ? (cur === "unranked" ? '<span class="badge badge-ok">✓ \u0110ang b\u1eadt (Admin)</span>' : '<button type="button" class="btn btn-outline btn-sm" data-admin-switch="unranked">⚡ K\u00edch ho\u1ea1t ngay (Admin)</button>')
    : (cur === "unranked"
      ? '<button type="button" class="btn btn-outline" disabled>✓ G\u00f3i hi\u1ec7n t\u1ea1i (Mi\u1ec5n ph\u00ed)</button>'
      : (curRank > 1
        ? '<button type="button" class="btn btn-outline" disabled>B\u1ea1n \u0111\u00e3 c\u00f3 g\u00f3i cao h\u01a1n</button>'
        : '<button type="button" class="btn btn-emerald" data-activate-free="1">K\u00edch ho\u1ea1t mi\u1ec5n ph\u00ed (0\u0111/n\u0103m)</button>'));
  setHTML("unrankedBanner",
    '<div class="unranked-banner' + (cur === "unranked" ? " current" : "") + '">' +
      '<div style="flex:1;min-width:260px">' +
        '<div class="rank-head"><span class="rank-crest crest-unranked">🛡️</span><div>' +
          '<div class="price-name">Unranked <span class="muted" style="font-weight:500;font-size:.86rem">(Ch\u01b0a x\u1ebfp h\u1ea1ng)</span> • <strong style="color:var(--emerald)">0\u0111 / n\u0103m (Mi\u1ec5n ph\u00ed)</strong></div>' +
          '<div class="price-sub">B\u1eaft \u0111\u1ea7u h\u1ecdc t\u1eadp mi\u1ec5n ph\u00ed ngay l\u1eadp t\u1ee9c — kh\u00f4ng c\u1ea7n thanh to\u00e1n</div>' +
        '</div></div>' +
        '<ul class="unranked-feats">' + PRICING_FEATURES.unranked.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" +
      "</div>" +
      '<div>' + unBtn + "</div>" +
    "</div>");

  // 4 Paid Rank Cards
  let html = "";
  ["bronze", "silver", "gold", "diamond"].forEach(function (code) {
    const t = TIERS[code];
    const r = TIER_ORDER.indexOf(code);
    const isPend = !!pendingPlans[code];
    let btn;
    if (adm) {
      btn = cur === code
        ? '<button type="button" class="btn btn-emerald" disabled>👑 \u0110ang k\u00edch ho\u1ea1t (Admin)</button>'
        : '<button type="button" class="btn btn-primary" data-admin-switch="' + code + '">⚡ K\u00edch ho\u1ea1t ngay (Admin)</button>';
    }
    else if (isPend) btn = '<button type="button" class="btn btn-amber" disabled>⏳ \u0110ang ch\u1edd Admin duy\u1ec7t</button>';
    else if (cur === code) btn = '<button type="button" class="btn btn-outline" data-buy="' + code + '">✓ G\u00f3i hi\u1ec7n t\u1ea1i (Gia h\u1ea1n)</button>';
    else if (r < curRank) btn = '<button type="button" class="btn btn-outline" disabled>B\u1ea1n \u0111\u00e3 c\u00f3 g\u00f3i cao h\u01a1n</button>';
    else btn = '<button type="button" class="btn btn-primary" data-buy="' + code + '">Ch\u1ecdn g\u00f3i ' + esc(t.name) + "</button>";

    html += '<article class="price-card ' + t.cls + (cur === code ? " current" : "") + '">' +
      (code === "gold" ? '<span class="price-ribbon gold">Ph\u1ed5 bi\u1ebfn</span>' : "") +
      (code === "diamond" ? '<span class="price-ribbon diamond">Diamond VIP</span>' : "") +
      '<div class="rank-head"><span class="rank-crest crest-' + code + '">' + t.icon + '</span><div>' +
        '<div class="price-name">' + esc(t.name) + '</div><div class="price-sub">' + esc(t.sub) + "</div>" +
      "</div></div>" +
      '<div class="price-amount">' + t.price.toLocaleString("vi-VN") + "\u0111 <small>/ n\u0103m</small></div>" +
      '<ul class="price-feats">' + PRICING_FEATURES[code].map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" +
      btn + "</article>";
  });
  setHTML("pricingGrid", html);

  renderUserPaymentHistory();
}

function renderUserPaymentHistory() {
  if (!state.user) return;
  const email = state.user.email.toLowerCase();
  const list = loadArr(KEYS.payReqs).filter(function (r) {
    return r && String(r.userEmail || "").toLowerCase() === email;
  }).slice().reverse();
  if (list.length === 0) {
    setHTML("userPayHistoryBody", '<p class="muted" style="margin:0">B\u1ea1n ch\u01b0a g\u1eedi y\u00eau c\u1ea7u thanh to\u00e1n n\u00e0o.</p>');
    return;
  }
  const stBadge = function (st) {
    if (st === "approved") return '<span class="badge badge-ok">✅ \u0110\u00e3 duy\u1ec7t</span>';
    if (st === "rejected") return '<span class="badge badge-bad">❌ B\u1ecb t\u1eeb ch\u1ed1i</span>';
    return '<span class="badge badge-warn">⏳ Ch\u1edd duy\u1ec7t</span>';
  };
  setHTML("userPayHistoryBody", '<table class="data-table"><thead><tr><th>Th\u1eddi gian g\u1eedi</th><th>G\u00f3i</th><th>S\u1ed1 ti\u1ec1n</th><th>Ghi ch\u00fa / M\u00e3 GD</th><th>Tr\u1ea1ng th\u00e1i</th><th>Ph\u1ea3n h\u1ed3i t\u1eeb Admin</th></tr></thead><tbody>' +
    list.map(function (r) {
      let note = "—";
      if (r.status === "approved") note = "\u0110\u00e3 duy\u1ec7t l\u00fac " + fmtDateTime(r.reviewedAt);
      else if (r.status === "rejected") note = '<span style="color:var(--rose);font-weight:600">' + esc(r.rejectReason || "Y\u00eau c\u1ea7u b\u1ecb t\u1eeb ch\u1ed1i") + '</span> <button type="button" class="btn btn-outline btn-sm" data-buy="' + esc(r.plan) + '">G\u1eedi l\u1ea1i</button>';
      else note = "\u0110ang ch\u1edd Qu\u1ea3n tr\u1ecb vi\u00ean x\u00e1c nh\u1eadn";
      return "<tr><td>" + esc(fmtDateTime(r.createdAt)) + "</td><td><strong>" + esc(TIERS[r.plan] ? TIERS[r.plan].name : r.plan) + "</strong></td><td>" +
        esc(fmtMoney(r.amount)) + "</td><td>" + esc(r.transferNote || r.memo || "—") + "</td><td>" + stBadge(r.status) + "</td><td>" + note + "</td></tr>";
    }).join("") + "</tbody></table>");
}

function checkoutAmount() {
  const c = state.checkout;
  if (!c) return 0;
  const pct = c.voucher ? clamp(Number(c.voucher.discountPercent) || 0, 0, 100) : 0;
  return Math.max(0, Math.round(TIERS[c.tier].price * (100 - pct) / 100));
}
let _checkoutPollTimer = null;
let _checkoutPollStartedAt = 0;

function stopCheckoutPolling() {
  if (_checkoutPollTimer) {
    clearInterval(_checkoutPollTimer);
    _checkoutPollTimer = null;
  }
  _checkoutPollStartedAt = 0;
}

function setCheckoutNotice(html, tone) {
  const modal = $("checkoutModal");
  if (!modal) return;
  const notice = modal.querySelector(".checkout-notice");
  if (!notice) return;
  notice.innerHTML = html;
  notice.style.borderColor = tone === "ok" ? "#10b981" : tone === "warn" ? "#f59e0b" : "";
  notice.style.background = tone === "ok" ? "rgba(16,185,129,0.10)" : tone === "warn" ? "rgba(245,158,11,0.10)" : "";
}

function startCheckoutOrderPolling(orderCode) {
  stopCheckoutPolling();
  if (!orderCode) return;
  _checkoutPollStartedAt = Date.now();
  const MAX_POLL_MS = 15 * 60 * 1000;

  async function pollOnce() {
    const modal = $("checkoutModal");
    if (!modal || modal.classList.contains("hidden") || !state.checkout || state.checkout.orderCode !== orderCode) {
      stopCheckoutPolling();
      return;
    }
    if (Date.now() - _checkoutPollStartedAt > MAX_POLL_MS) {
      stopCheckoutPolling();
      setCheckoutNotice("H\u1ebft th\u1eddi gian ch\u1edd t\u1ef1 \u0111\u1ed9ng (15 ph\u00fat). N\u1ebfu b\u1ea1n \u0111\u00e3 chuy\u1ec3n kho\u1ea3n, h\u00e3y b\u1ea5m <strong>\"T\u00f4i \u0111\u00e3 thanh to\u00e1n\"</strong> \u0111\u1ec3 Admin h\u1ed7 tr\u1ee3.", "warn");
      return;
    }
    try {
      const resp = await fetch("/api/orders/status?code=" + encodeURIComponent(orderCode), {
        headers: authHeaders(),
        credentials: "same-origin"
      });
      if (!resp.ok) return;
      const data = await resp.json();
      const orderObj = data && (data.order || data);
      if (!orderObj || !orderObj.status) return;
      const status = String(orderObj.status || "").toUpperCase();
      if (status === "PAID") {
        stopCheckoutPolling();
        setCheckoutNotice("\u2705 <strong>Thanh to\u00e1n th\u00e0nh c\u00f4ng!</strong> G\u00f3i c\u1ee7a b\u1ea1n \u0111\u00e3 \u0111\u01b0\u1ee3c t\u1ef1 \u0111\u1ed9ng k\u00edch ho\u1ea1t (365 ng\u00e0y).", "ok");
        showToast("Thanh to\u00e1n th\u00e0nh c\u00f4ng! G\u00f3i \u0111\u00e3 \u0111\u01b0\u1ee3c t\u1ef1 \u0111\u1ed9ng k\u00edch ho\u1ea1t.", "success");
        await syncWithBackend();
        if (typeof renderAll === "function") renderAll();
        else { renderPricing(); if (typeof updateUserUI === "function") updateUserUI(); }
        setTimeout(function () {
          state.checkout = null;
          closeModal("checkoutModal");
        }, 900);
      } else if (status === "UNDERPAID") {
        const paid = Number(orderObj.paidAmount || 0);
        const expected = Number(orderObj.expectedAmount || 0);
        setCheckoutNotice("\u26a0\ufe0f H\u1ec7 th\u1ed1ng ghi nh\u1eadn b\u1ea1n \u0111\u00e3 chuy\u1ec3n <strong>" + fmtMoney(paid) + "</strong> / <strong>" + fmtMoney(expected) + "</strong> (ch\u01b0a \u0111\u1ee7 s\u1ed1 ti\u1ec1n). Vui l\u00f2ng li\u00ean h\u1ec7 Admin ho\u1eb7c chuy\u1ec3n b\u1ed5 sung.", "warn");
      }
    } catch (e) {}
  }

  _checkoutPollTimer = setInterval(pollOnce, 3000);
}

async function createCheckoutServerOrder() {
  const c = state.checkout;
  if (!c || !state.user) return;
  const amount = checkoutAmount();
  if (amount <= 0) {
    stopCheckoutPolling();
    c.orderCode = "";
    c.qrUrl = "";
    renderCheckout();
    return;
  }
  c.creatingOrder = true;
  renderCheckout();
  try {
    const resp = await fetch("/api/orders", {
      method: "POST",
      headers: authHeaders(),
      credentials: "same-origin",
      body: JSON.stringify({
        planId: c.tier,
        voucherCode: c.voucher ? c.voucher.code : "",
        userEmail: state.user.email
      })
    });
    const data = await resp.json().catch(function () { return null; });
    if (!state.checkout || state.checkout !== c) return;
    c.creatingOrder = false;
    if (resp.ok && data && data.order && data.order.orderCode) {
      c.orderCode = data.order.orderCode;
      c.qrUrl = data.qrUrl || "";
      c.expectedAmount = Number(data.order.expectedAmount || amount);
      setCheckoutNotice("\u26a1 Qu\u00e9t m\u00e3 VietQR MB Bank b\u00ean d\u01b0\u1edbi (gi\u1eef nguy\u00ean n\u1ed9i dung <strong>" + esc(c.orderCode) + "</strong>). H\u1ec7 th\u1ed1ng <strong>t\u1ef1 \u0111\u1ed9ng k\u00edch ho\u1ea1t g\u00f3i trong 5\u201315 gi\u00e2y</strong> ngay khi nh\u1eadn ti\u1ec1n, ho\u1eb7c b\u1ea5m <em>\"T\u00f4i \u0111\u00e3 thanh to\u00e1n\"</em> \u0111\u1ec3 g\u1eedi Admin duy\u1ec7t th\u1ee7 c\u00f4ng.");
      renderCheckout();
      startCheckoutOrderPolling(c.orderCode);
    } else {
      renderCheckout();
    }
  } catch (e) {
    if (state.checkout === c) {
      c.creatingOrder = false;
      renderCheckout();
    }
  }
}

function checkoutMemo() {
  const c = state.checkout;
  if (c && c.orderCode) return c.orderCode;
  const prefix = state.user ? state.user.email.split("@")[0].replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 8) : "USER";
  return "AITUTOR" + prefix;
}
function openCheckout(code) {
  if (!state.user || !TIERS[code] || code === "none" || code === "unranked") return;
  if (isAdmin()) { adminSwitchOwnTier(code); return; }
  const dup = getUserPendingReqs(state.user.email).some(function (r) { return r.plan === code; });
  if (dup) {
    showToast("B\u1ea1n \u0111\u00e3 c\u00f3 y\u00eau c\u1ea7u \u0111ang ch\u1edd duy\u1ec7t cho g\u00f3i " + TIERS[code].name + ". Vui l\u00f2ng ch\u1edd Qu\u1ea3n tr\u1ecb vi\u00ean x\u00e1c nh\u1eadn.", "warning");
    return;
  }
  stopCheckoutPolling();
  state.checkout = { tier: code, voucher: null, receiptImage: "", busy: false, orderCode: "", qrUrl: "", creatingOrder: false };
  const vi = $("voucherInput"); if (vi) vi.value = "";
  const vm = $("voucherMsg"); if (vm) { vm.textContent = ""; vm.className = "voucher-msg"; }
  const tn = $("coTransferNote"); if (tn) tn.value = "";
  const rf = $("coReceiptFile"); if (rf) rf.value = "";
  const rp = $("coReceiptPreview"); if (rp) { rp.src = ""; rp.classList.add("hidden"); }
  toggleEl("coReceiptClear", false);
  setCheckoutNotice("Tr\u1ea1ng th\u00e1i: \u0110ang kh\u1edfi t\u1ea1o \u0111\u01a1n h\u00e0ng VietQR MB Bank (t\u1ef1 \u0111\u1ed9ng duy\u1ec7t qua API c\u1ee7a Ph\u1ea1m \u0110\u1ee9c Hi\u1ebfu)...");
  renderCheckout();
  openModal("checkoutModal");
  createCheckoutServerOrder();
}
function renderCheckout() {
  const c = state.checkout;
  if (!c) return;
  const t = TIERS[c.tier];
  const cfg = getPayCfg();
  const bankId = cfg.bankId || "MB";
  const bankName = cfg.bankName || "MB Bank";
  const accountNo = cfg.accountNo || "316463";
  const accountName = cfg.accountName || "PHAM DUC HIEU";
  const amount = checkoutAmount();
  const memo = checkoutMemo();
  const pct = c.voucher ? c.voucher.discountPercent : 0;
  setText("checkoutTitle", "Thanh to\u00e1n \u2013 " + t.full);
  setText("coTier", t.icon + " " + t.name + " (365 ng\u00e0y)");
  setText("coBase", fmtMoney(t.price));
  setText("coDiscount", pct > 0 ? "-" + pct + "% (" + c.voucher.code + ")" : "Kh\u00f4ng c\u00f3");
  setText("coFinal", fmtMoney(amount));
  setText("coBank", bankName + " (" + bankId + " \u00b7 970422)");
  setText("coAcc", accountNo);
  setText("coHolder", accountName);
  setText("coMemo", c.creatingOrder ? "\u0110ang t\u1ea1o m\u00e3 \u0111\u01a1n..." : memo);
  const img = $("qrImg"), fb = $("qrFallback"), pay = $("payBtn");
  const configured = !!(bankId && accountNo);
  if (img) img.classList.add("hidden");
  if (fb) fb.classList.remove("hidden");
  if (amount === 0) {
    if (fb) fb.textContent = "M\u00e3 gi\u1ea3m gi\u00e1 100% \u2013 b\u1ea1n kh\u00f4ng c\u1ea7n chuy\u1ec3n kho\u1ea3n. B\u1ea5m \"T\u00f4i \u0111\u00e3 thanh to\u00e1n\" \u0111\u1ec3 g\u1eedi Qu\u1ea3n tr\u1ecb vi\u00ean x\u00e1c nh\u1eadn.";
  } else if (c.creatingOrder) {
    if (fb) fb.textContent = "\u0110ang t\u1ea1o m\u00e3 VietQR t\u1ef1 \u0111\u1ed9ng...";
  } else if (!configured) {
    if (fb) fb.textContent = "Qu\u1ea3n tr\u1ecb vi\u00ean ch\u01b0a c\u1ea5u h\u00ecnh t\u00e0i kho\u1ea3n VietQR.";
  } else if (img) {
    const url = c.qrUrl || ("https://img.vietqr.io/image/" + encodeURIComponent(bankId) + "-" + encodeURIComponent(accountNo) + "-compact2.png?amount=" + amount +
      "&addInfo=" + encodeURIComponent(memo) + (accountName ? "&accountName=" + encodeURIComponent(accountName) : ""));
    img.onload = function () { img.classList.remove("hidden"); if (fb) fb.classList.add("hidden"); };
    img.onerror = function () { img.classList.add("hidden"); if (fb) { fb.classList.remove("hidden"); fb.textContent = "Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c m\u00e3 QR. Vui l\u00f2ng chuy\u1ec3n kho\u1ea3n th\u1ee7 c\u00f4ng theo th\u00f4ng tin b\u00ean c\u1ea1nh."; } };
    if (fb) fb.textContent = "\u0110ang t\u1ea3i m\u00e3 QR...";
    img.src = url;
  }
  if (pay) {
    pay.disabled = c.busy || (amount > 0 && !configured);
    pay.innerHTML = c.busy ? '<span class="spinner"></span>\u0110ang g\u1eedi y\u00eau c\u1ea7u...' : "T\u00f4i \u0111\u00e3 thanh to\u00e1n";
  }
}
function onReceiptFile(e) {
  const f = e.target && e.target.files ? e.target.files[0] : null;
  if (!f || !state.checkout) return;
  if (!/^image\//.test(f.type)) { showToast("Vui l\u00f2ng ch\u1ecdn file \u1ea3nh bi\u00ean lai.", "warning"); return; }
  const reader = new FileReader();
  reader.onload = function (ev) {
    const im = new Image();
    im.onload = function () {
      try {
        const MAX = 800;
        const scale = Math.min(1, MAX / Math.max(im.width, im.height));
        const cw = Math.round(im.width * scale), ch = Math.round(im.height * scale);
        const cv = document.createElement("canvas");
        cv.width = cw; cv.height = ch;
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(im, 0, 0, cw, ch);
        state.checkout.receiptImage = cv.toDataURL("image/jpeg", 0.72);
        const rp = $("coReceiptPreview");
        if (rp) { rp.src = state.checkout.receiptImage; rp.classList.remove("hidden"); }
        toggleEl("coReceiptClear", true);
      } catch (err) { showToast("Kh\u00f4ng th\u1ec3 x\u1eed l\u00fd \u1ea3nh bi\u00ean lai.", "error"); }
    };
    im.src = ev.target.result;
  };
  reader.readAsDataURL(f);
}
async function applyVoucher() {
  const c = state.checkout;
  if (!c || c.busy) return;
  const code = ($("voucherInput") ? $("voucherInput").value : "").trim().toUpperCase();
  const vm = $("voucherMsg");
  if (!code) { if (vm) { vm.textContent = "Vui l\u00f2ng nh\u1eadp m\u00e3 gi\u1ea3m gi\u00e1."; vm.className = "voucher-msg bad"; } return; }
  let v = getVouchers().filter(function (x) { return x.code.toUpperCase() === code; })[0];
  if (!v) {
    await syncWithBackend();
    v = getVouchers().filter(function (x) { return x.code.toUpperCase() === code; })[0];
  }
  if (!v) { c.voucher = null; if (vm) { vm.textContent = "M\u00e3 gi\u1ea3m gi\u00e1 kh\u00f4ng h\u1ee3p l\u1ec7 ho\u1eb7c \u0111\u00e3 b\u1ecb x\u00f3a."; vm.className = "voucher-msg bad"; } renderCheckout(); return; }
  c.voucher = { code: v.code.toUpperCase(), discountPercent: clamp(Number(v.discountPercent), 1, 100) };
  if (vm) { vm.textContent = "\u00c1p d\u1ee5ng th\u00e0nh c\u00f4ng: gi\u1ea3m " + c.voucher.discountPercent + "%."; vm.className = "voucher-msg ok"; }
  renderCheckout();
  createCheckoutServerOrder();
}

/* STRICT MANUAL APPROVAL: NEVER UPGRADES TIER IMMEDIATELY */
async function submitPaymentRequest() {
  const c = state.checkout;
  if (!c || c.busy || !state.user) return;
  const email = state.user.email.toLowerCase();
  if (getUserPendingReqs(email).some(function (r) { return r.plan === c.tier; })) {
    showToast("B\u1ea1n \u0111\u00e3 c\u00f3 m\u1ed9t \u0111\u01a1n \u0111ang ch\u1edd duy\u1ec7t cho g\u00f3i " + TIERS[c.tier].name + ".", "warning");
    closeModal("checkoutModal");
    return;
  }
  c.busy = true;
  renderCheckout();
  const uEff = effectiveUser();
  const reqObj = {
    id: "req_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    userId: state.user.uid || email,
    userEmail: email,
    userName: uEff ? uEff.name : state.user.name,
    plan: c.tier,
    amount: checkoutAmount(),
    voucher: c.voucher ? c.voucher.code : "",
    memo: checkoutMemo(),
    transferNote: ($("coTransferNote") ? $("coTransferNote").value : "").trim(),
    receiptImage: c.receiptImage || "",
    status: "pending",
    createdAt: new Date().toISOString(),
    reviewedAt: null,
    reviewedBy: null,
    rejectReason: ""
  };
  try {
    const res = await apiCall("/api/payment-requests", "POST", reqObj);
    if (res && res._err) { showToast("Kh\u00f4ng th\u1ec3 g\u1eedi y\u00eau c\u1ea7u: " + res._err, "error"); c.busy = false; renderCheckout(); return; }
    const savedRec = (res && res.request && res.request.id) ? res.request : reqObj;
    const list = loadArr(KEYS.payReqs).filter(function (r) { return r && r.id !== savedRec.id; });
    list.push(savedRec);
    if (!saveJSON(KEYS.payReqs, list)) { c.busy = false; renderCheckout(); return; }
    const planName = TIERS[c.tier].name;
    state.checkout = null;
    closeModal("checkoutModal");
    renderTab();
    showToast("Y\u00eau c\u1ea7u thanh to\u00e1n g\u00f3i " + planName + " \u0111\u00e3 \u0111\u01b0\u1ee3c ghi nh\u1eadn v\u00e0 \u0111ang ch\u1edd Qu\u1ea3n tr\u1ecb vi\u00ean x\u00e1c nh\u1eadn. G\u00f3i s\u1ebd t\u1ef1 \u0111\u1ed9ng k\u00edch ho\u1ea1t ngay sau khi \u0111\u01b0\u1ee3c duy\u1ec7t.", "info");
  } catch (e) {
    c.busy = false;
    renderCheckout();
    showToast("\u0110\u00e3 x\u1ea3y ra l\u1ed7i khi g\u1eedi y\u00eau c\u1ea7u thanh to\u00e1n.", "error");
  }
}

/* ------------------------------ Admin Panel (phamduchieurobotics@gmail.com ONLY) ------------------------------ */
function adminActivatePaidTier(email, plan) {
  if (!assertAdmin()) return false;
  const subs = loadObj(KEYS.subs);
  const key = String(email).trim().toLowerCase();
  const old = getActiveSub(key);
  const start = old && old.tier === plan ? Number(old.expires) : Date.now();
  subs[key] = { tier: plan, since: old && old.since ? old.since : Date.now(), expires: Math.max(start, Date.now()) + 365 * DAY_MS };
  return saveJSON(KEYS.subs, subs);
}

function getAllRegisteredUsers() {
  const usersObj = loadObj(KEYS.users);
  const subs = loadObj(KEYS.subs);
  const apis = loadObj(KEYS.userApis);
  const profiles = loadObj(KEYS.profiles);
  const reqs = loadArr(KEYS.payReqs);
  const map = {};

  const upsert = function (rawEmail, info) {
    const em = String(rawEmail || "").trim().toLowerCase();
    if (!em || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return;
    if (!map[em]) {
      map[em] = {
        email: em,
        name: em.split("@")[0],
        picture: "",
        createdAt: "",
        lastLoginAt: ""
      };
    }
    const cur = map[em];
    if (info.name && String(info.name).trim() && (cur.name === em.split("@")[0] || cur.name === em || info.preferName)) {
      cur.name = String(info.name).trim();
    }
    if (info.picture && String(info.picture).trim() && (!cur.picture || info.preferPic)) {
      cur.picture = String(info.picture).trim();
    }
    if (info.createdAt) {
      if (!cur.createdAt || String(info.createdAt) < String(cur.createdAt)) cur.createdAt = String(info.createdAt);
    }
    if (info.lastLoginAt) {
      if (!cur.lastLoginAt || String(info.lastLoginAt) > String(cur.lastLoginAt)) cur.lastLoginAt = String(info.lastLoginAt);
    }
  };

  Object.keys(usersObj).forEach(function (em) {
    const u = usersObj[em];
    if (u && typeof u === "object") {
      upsert(em, {
        name: u.name,
        picture: u.picture,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt || u.createdAt,
        preferName: true
      });
    }
  });
  Object.keys(profiles).forEach(function (em) {
    const p = profiles[em];
    if (p && typeof p === "object") {
      upsert(em, { name: p.displayName, picture: p.customAvatar, preferName: !!p.displayName, preferPic: !!p.customAvatar });
    }
  });
  Object.keys(subs).forEach(function (em) {
    const s = subs[em];
    const sinceIso = s && s.since ? new Date(Number(s.since)).toISOString() : "";
    upsert(em, { createdAt: sinceIso, lastLoginAt: sinceIso });
  });
  reqs.forEach(function (r) {
    if (r && r.userEmail) {
      upsert(r.userEmail, { name: r.userName, createdAt: r.createdAt, lastLoginAt: r.createdAt });
    }
  });
  Object.keys(apis).forEach(function (em) {
    const a = apis[em];
    upsert(em, { createdAt: a && a.updatedAt, lastLoginAt: a && a.updatedAt });
  });
  if (state.user && state.user.email) {
    upsert(state.user.email, {
      name: state.user.name,
      picture: state.user.picture,
      lastLoginAt: new Date().toISOString()
    });
  }

  return Object.keys(map).map(function (em) {
    const u = map[em];
    const sub = getActiveSub(em);
    const tier = isAdminUser(em) ? (sub ? sub.tier : "diamond") : (sub ? sub.tier : "none");
    const apiEntry = apis[em] && (apis[em].maskedKey || apis[em].apiKey) ? apis[em] : null;
    return {
      email: em,
      name: u.name || em.split("@")[0],
      picture: u.picture || "",
      createdAt: u.createdAt || u.lastLoginAt || "",
      lastLoginAt: u.lastLoginAt || u.createdAt || "",
      tier: tier,
      sub: sub,
      isAdminAccount: isAdminUser(em),
      hasAssignedApi: !!apiEntry,
      assignedApi: apiEntry
    };
  });
}

const sysKeysState = {
  loaded: false,
  loading: false,
  busy: false,
  error: "",
  encryptionConfigured: false,
  driver: null,
  keys: [],
  envKeys: [],
  auditLogs: [],
  preview: null,
  rawDraft: ""
};

async function adminSystemKeysFetch(subPath, method, body) {
  const token = (state.user && state.user.credential) ? String(state.user.credential).trim() : "";
  if (!token) {
    return { _err: "Thi\u1ebfu ph\u00ean \u0111\u0103ng nh\u1eadp Google (ID Token). Vui l\u00f2ng \u0111\u0103ng xu\u1ea5t v\u00e0 \u0111\u0103ng nh\u1eadp l\u1ea1i.", _status: 401 };
  }
  try {
    const res = await fetch("/api/admin/system-keys" + (subPath || ""), {
      method: method || "GET",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const ct = String((res.headers && res.headers.get && res.headers.get("content-type")) || "").toLowerCase();
    if (ct.indexOf("application/json") === -1) {
      return { _err: "M\u00e1y ch\u1ee7 API kh\u00f4ng kh\u1ea3 d\u1ee5ng (HTTP " + res.status + "). H\u00e3y ch\u1ea1y qua Vercel / npm start.", _status: res.status };
    }
    const data = await res.json().catch(function () { return null; });
    if (!res.ok) {
      const msg = (data && data.error && (data.error.message || data.error)) || ("HTTP " + res.status);
      return { _err: msg, _status: res.status, data: data };
    }
    return { ok: true, data: data };
  } catch (e) {
    return { _err: (e && e.message) || "L\u1ed7i k\u1ebft n\u1ed1i m\u00e1y ch\u1ee7.", _status: 0 };
  }
}

async function loadAdminSysKeys(force) {
  if (sysKeysState.loading && !force) return;
  sysKeysState.loading = true;
  sysKeysState.error = "";
  const resp = await adminSystemKeysFetch("", "GET");
  sysKeysState.loading = false;
  sysKeysState.loaded = true;
  if (resp && resp._err) {
    sysKeysState.error = resp._err;
  } else if (resp && resp.data) {
    sysKeysState.encryptionConfigured = !!resp.data.encryptionConfigured;
    sysKeysState.driver = resp.data.driver || null;
    sysKeysState.keys = Array.isArray(resp.data.keys) ? resp.data.keys : [];
    sysKeysState.envKeys = Array.isArray(resp.data.envKeys) ? resp.data.envKeys : [];
    sysKeysState.auditLogs = Array.isArray(resp.data.auditLogs) ? resp.data.auditLogs : [];
  }
  if (state.tab === "admin" && state.adminTab === "syskeys") renderAdmin();
}

function renderAdmin() {
  if (!isAdmin()) { setHTML("adminBody", ""); return; }
  const reqs = loadArr(KEYS.payReqs);
  const pendingCnt = reqs.filter(function (r) { return r && r.status === "pending"; }).length;
  const approvedList = reqs.filter(function (r) { return r && r.status === "approved"; });
  const revenue = approvedList.reduce(function (acc, r) { return acc + (Number(r.amount) || 0); }, 0);
  const allUsers = getAllRegisteredUsers();

  const tabs = [
    ["requests", "Duy\u1ec7t thanh to\u00e1n (" + pendingCnt + ")"],
    ["members", "Th\u00e0nh vi\u00ean & C\u1ea5p g\u00f3i"],
    ["syskeys", "🔑 API Key H\u1ec7 th\u1ed1ng"],
    ["cfg", "C\u1ea5u h\u00ecnh VietQR"],
    ["voucher", "M\u00e3 gi\u1ea3m gi\u00e1"],
    ["backup", "Sao l\u01b0u h\u1ec7 th\u1ed1ng"]
  ];
  let h = '<h2>B\u1ea3ng \u0111i\u1ec1u khi\u1ec3n Qu\u1ea3n tr\u1ecb (Admin Panel)</h2>' +
    '<div class="admin-grid">' +
      '<div class="kpi-card"><span class="kpi-label">T\u1ed5ng ng\u01b0\u1eddi d\u00f9ng \u0111\u0103ng k\u00fd</span><span class="kpi-value" style="color:var(--primary)">' + allUsers.length + '</span></div>' +
      '<div class="kpi-card"><span class="kpi-label">\u0110\u01a1n \u0111ang ch\u1edd duy\u1ec7t</span><span class="kpi-value" style="color:var(--amber)">' + pendingCnt + '</span></div>' +
      '<div class="kpi-card"><span class="kpi-label">\u0110\u01a1n \u0111\u00e3 duy\u1ec7t</span><span class="kpi-value" style="color:var(--emerald)">' + approvedList.length + '</span></div>' +
      '<div class="kpi-card"><span class="kpi-label">T\u1ed5ng doanh thu \u0111\u00e3 duy\u1ec7t</span><span class="kpi-value">' + esc(fmtMoney(revenue)) + '</span></div>' +
    '</div>' +
    '<div class="admin-tabs" role="tablist">' + tabs.map(function (t) {
      return '<button type="button" class="admin-tab' + (state.adminTab === t[0] ? " active" : "") + '" data-act="subtab" data-sub="' + t[0] + '">' + t[1] + "</button>";
    }).join("") + "</div>";

  if (state.adminTab === "requests") h += adminRequestsHTML();
  else if (state.adminTab === "members") h += adminMembersHTML();
  else if (state.adminTab === "syskeys") {
    if (!sysKeysState.loaded && !sysKeysState.loading) {
      setTimeout(function () { loadAdminSysKeys(false); }, 0);
    }
    h += adminSysKeysHTML();
  }
  else if (state.adminTab === "cfg") h += adminCfgHTML();
  else if (state.adminTab === "voucher") h += adminVoucherHTML();
  else h += adminBackupHTML();

  setHTML("adminBody", h);
  if (state.adminTab === "requests") renderAdminRequestsTable();
  else if (state.adminTab === "members") renderAdminMembersTable();
  applyI18n($("adminBody"));
}

function adminRequestsHTML() {
  return '<div class="filter-bar">' +
    '<select id="admStatusFilter" aria-label="L\u1ecdc tr\u1ea1ng th\u00e1i">' +
      '<option value="all"' + (state.adminStatusFilter === "all" ? " selected" : "") + '>T\u1ea5t c\u1ea3 tr\u1ea1ng th\u00e1i</option>' +
      '<option value="pending"' + (state.adminStatusFilter === "pending" ? " selected" : "") + '>⏳ Ch\u1edd duy\u1ec7t</option>' +
      '<option value="approved"' + (state.adminStatusFilter === "approved" ? " selected" : "") + '>✅ \u0110\u00e3 duy\u1ec7t</option>' +
      '<option value="rejected"' + (state.adminStatusFilter === "rejected" ? " selected" : "") + '>❌ T\u1eeb ch\u1ed1i</option>' +
    '</select>' +
    '<select id="admPlanFilter" aria-label="L\u1ecdc theo g\u00f3i">' +
      '<option value="all"' + (state.adminPlanFilter === "all" ? " selected" : "") + '>T\u1ea5t c\u1ea3 g\u00f3i</option>' +
      ["bronze", "silver", "gold", "diamond"].map(function (c) {
        return '<option value="' + c + '"' + (state.adminPlanFilter === c ? " selected" : "") + '>' + esc(TIERS[c].name) + '</option>';
      }).join("") +
    '</select>' +
    '<input type="search" id="admQuery" placeholder="T\u00ecm theo email, t\u00ean, m\u00e3 \u0111\u01a1n..." value="' + esc(state.adminQuery) + '" style="flex:1;min-width:200px">' +
  '</div><div class="table-scroll" id="admReqTableWrap"></div>';
}

function renderAdminRequestsTable() {
  const wrap = $("admReqTableWrap");
  if (!wrap) return;
  const q = state.adminQuery.trim().toLowerCase();
  const list = loadArr(KEYS.payReqs).filter(function (r) { return r && typeof r === "object"; }).slice().reverse().filter(function (r) {
    if (state.adminStatusFilter !== "all" && r.status !== state.adminStatusFilter) return false;
    if (state.adminPlanFilter !== "all" && r.plan !== state.adminPlanFilter) return false;
    if (q && [r.userEmail, r.userName, r.id, r.transferNote, r.memo].join(" ").toLowerCase().indexOf(q) === -1) return false;
    return true;
  });
  if (list.length === 0) { wrap.innerHTML = '<div class="empty-state">Kh\u00f4ng c\u00f3 y\u00eau c\u1ea7u thanh to\u00e1n n\u00e0o ph\u00f9 h\u1ee3p.</div>'; return; }
  wrap.innerHTML = '<table class="data-table"><thead><tr><th>Th\u1eddi gian g\u1eedi</th><th>Ng\u01b0\u1eddi d\u00f9ng</th><th>G\u00f3i</th><th>S\u1ed1 ti\u1ec1n</th><th>Ghi ch\u00fa / M\u00e3 GD</th><th>Bi\u00ean lai</th><th>Tr\u1ea1ng th\u00e1i</th><th>H\u00e0nh \u0111\u1ed9ng</th></tr></thead><tbody>' +
    list.map(function (r) {
      const st = r.status === "approved" ? '<span class="badge badge-ok">✅ \u0110\u00e3 duy\u1ec7t</span>'
        : (r.status === "rejected" ? '<span class="badge badge-bad">❌ T\u1eeb ch\u1ed1i</span>' : '<span class="badge badge-warn">⏳ Ch\u1edd duy\u1ec7t</span>');
      const receiptBtn = r.receiptImage ? '<button type="button" class="btn btn-outline btn-sm" data-act="view-receipt" data-id="' + esc(r.id) + '">Xem \u1ea3nh</button>' : '<span class="muted">—</span>';
      let actHtml = "";
      if (r.status === "pending") {
        actHtml = '<div class="deck-actions">' +
          '<button type="button" class="btn btn-emerald btn-sm" data-act="approve-req" data-id="' + esc(r.id) + '">✅ Duy\u1ec7t</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-act="reject-req" data-id="' + esc(r.id) + '">❌ T\u1eeb ch\u1ed1i</button></div>';
      } else if (r.status === "rejected" && r.rejectReason) {
        actHtml = '<span class="muted" style="font-size:.76rem">L\u00fd do: ' + esc(r.rejectReason) + "</span>";
      } else if (r.reviewedAt) {
        actHtml = '<span class="muted" style="font-size:.76rem">Duy\u1ec7t: ' + esc(fmtDateTime(r.reviewedAt)) + "</span>";
      }
      return "<tr><td>" + esc(fmtDateTime(r.createdAt)) + "</td><td><strong>" + esc(r.userName || "") + '</strong><br><span class="muted">' + esc(r.userEmail) + "</span></td>" +
        "<td><strong>" + esc(TIERS[r.plan] ? TIERS[r.plan].name : r.plan) + "</strong></td><td>" + esc(fmtMoney(r.amount)) + "</td>" +
        "<td>" + esc(r.transferNote || "—") + (r.memo ? '<br><span class="muted" style="font-size:.74rem">' + esc(r.memo) + "</span>" : "") + "</td>" +
        "<td>" + receiptBtn + "</td><td>" + st + "</td><td>" + actHtml + "</td></tr>";
    }).join("") + "</tbody></table>";
}

function maskApiKeyDisplay(key) {
  const s = String(key || "").trim();
  if (!s) return "—";
  if (s.length <= 10) return s.slice(0, 3) + "••••••";
  return s.slice(0, 6) + "••••••••" + s.slice(-4);
}

function renderAdminMembersTable() {
  const wrap = $("admAllUsersTableWrap");
  if (!wrap) return;
  const q = String(state.adminMemberQuery || "").trim().toLowerCase();
  const sortMode = state.adminMemberSort || "newest";
  const allUsers = getAllRegisteredUsers().filter(function (u) {
    if (!q) return true;
    return [u.email, u.name, u.tier].join(" ").toLowerCase().indexOf(q) !== -1;
  });

  allUsers.sort(function (a, b) {
    if (sortMode === "login") {
      return String(b.lastLoginAt || "").localeCompare(String(a.lastLoginAt || ""));
    }
    if (sortMode === "tier") {
      const rDiff = (TIER_ORDER.indexOf(b.tier) || 0) - (TIER_ORDER.indexOf(a.tier) || 0);
      if (rDiff !== 0) return rDiff;
      return String(a.email).localeCompare(String(b.email));
    }
    if (sortMode === "email") {
      return String(a.email).localeCompare(String(b.email));
    }
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });

  if (allUsers.length === 0) {
    wrap.innerHTML = '<div class="empty-state">Ch\u01b0a c\u00f3 ng\u01b0\u1eddi d\u00f9ng n\u00e0o ph\u00f9 h\u1ee3p v\u1edbi b\u1ed9 l\u1ecdc.</div>';
    if (typeof applyI18n === "function") applyI18n(wrap);
    return;
  }

  wrap.innerHTML = '<table class="data-table"><thead><tr>' +
    '<th>Ng\u01b0\u1eddi d\u00f9ng</th>' +
    '<th>G\u00f3i hi\u1ec7n t\u1ea1i</th>' +
    '<th>Ng\u00e0y \u0111\u0103ng k\u00fd</th>' +
    '<th>\u0110\u0103ng nh\u1eadp g\u1ea7n nh\u1ea5t</th>' +
    '<th>H\u00e0nh \u0111\u1ed9ng</th>' +
  '</tr></thead><tbody>' +
  allUsers.map(function (u) {
    const avSrc = u.picture || placeholderAvatar(u.name || u.email);
    const tierInfo = TIERS[u.tier] || TIERS.none;
    const planLabel = u.isAdminAccount
      ? '<span class="tier-badge rank-diamond">👑 Admin (Diamond)</span>'
      : '<span class="tier-badge ' + tierInfo.cls + '">' + tierInfo.icon + " " + esc(tierInfo.name) + '</span>';
    const expSub = u.isAdminAccount
      ? '<div class="muted" style="font-size:.75rem;margin-top:3px">To\u00e0n quy\u1ec1n kh\u00f4ng gi\u1edbi h\u1ea1n</div>'
      : (u.sub && u.tier !== "unranked" && u.tier !== "none"
          ? '<div class="muted" style="font-size:.75rem;margin-top:3px">H\u1ebft h\u1ea1n: ' + esc(fmtDate(u.sub.expires)) + '</div>'
          : (u.tier === "unranked" ? '<div class="muted" style="font-size:.75rem;margin-top:3px">Mi\u1ec5n ph\u00ed</div>' : '<div class="muted" style="font-size:.75rem;margin-top:3px">Ch\u01b0a \u0111\u0103ng k\u00fd g\u00f3i</div>'));
    const apiBadge = u.hasAssignedApi
      ? ' <span class="badge badge-ok" title="\u0110\u00e3 g\u00e1n Gemini API">🔑 \u0110\u00e3 g\u00e1n API</span>'
      : "";
    return '<tr>' +
      '<td><div style="display:flex;align-items:center;gap:10px">' +
        '<img src="' + esc(avSrc) + '" alt="" class="avatar" style="width:34px;height:34px;flex-shrink:0" referrerpolicy="no-referrer">' +
        '<div><strong>' + esc(u.name) + '</strong>' + apiBadge + '<br><span class="muted" style="font-size:.8rem">' + esc(u.email) + '</span></div>' +
      '</div></td>' +
      '<td>' + planLabel + expSub + '</td>' +
      '<td>' + esc(u.createdAt ? fmtDateTime(u.createdAt) : "—") + '</td>' +
      '<td>' + esc(u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "—") + '</td>' +
      '<td><div class="deck-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" data-act="prefill-grant" data-email="' + esc(u.email) + '" data-tier="' + esc(u.tier !== "none" ? u.tier : "diamond") + '">C\u1ea5p / n\u00e2ng c\u1ea5p</button>' +
        '<button type="button" class="btn btn-outline btn-sm" data-act="prefill-api" data-email="' + esc(u.email) + '">🔑 G\u00e1n API</button>' +
        (u.sub ? '<button type="button" class="btn btn-outline btn-sm" data-act="revoke" data-email="' + esc(u.email) + '">Thu h\u1ed3i g\u00f3i</button>' : "") +
      '</div></td>' +
    '</tr>';
  }).join("") +
  '</tbody></table>';
  if (typeof applyI18n === "function") applyI18n(wrap);
}

function adminMembersHTML() {
  const subs = loadObj(KEYS.subs);
  const apis = loadObj(KEYS.userApis);
  const allUsers = getAllRegisteredUsers();
  const members = Object.keys(subs).filter(function (e) { return getActiveSub(e); });
  const rows = members.length ? members.map(function (e) {
    const s = subs[e];
    const hasApi = !!(apis[e] && (apis[e].maskedKey || apis[e].apiKey));
    return "<tr><td>" + esc(e) + (hasApi ? ' <span class="badge badge-ok" title="\u0110\u00e3 g\u00e1n Gemini API">🔑 \u0110\u00e3 g\u00e1n API</span>' : "") + "</td><td><strong>" + esc(TIERS[s.tier] ? TIERS[s.tier].name : s.tier) + "</strong></td><td>" +
      (s.tier === "unranked" ? "Mi\u1ec5n ph\u00ed" : esc(fmtDate(s.expires))) +
      '</td><td><div class="deck-actions">' +
        '<button type="button" class="btn btn-outline btn-sm" data-act="prefill-api" data-email="' + esc(e) + '">🔑 G\u00e1n API</button>' +
        '<button type="button" class="btn btn-outline btn-sm" data-act="revoke" data-email="' + esc(e) + '">Thu h\u1ed3i g\u00f3i</button>' +
      '</div></td></tr>';
  }).join("") : '<tr><td colspan="4" class="muted">Ch\u01b0a c\u00f3 th\u00e0nh vi\u00ean n\u00e0o k\u00edch ho\u1ea1t g\u00f3i.</td></tr>';
  const opts = ["unranked", "bronze", "silver", "gold", "diamond"].map(function (c) {
    return '<option value="' + c + '">' + esc(TIERS[c].name) + "</option>";
  }).join("");

  const apiEmails = Object.keys(apis).filter(function (e) { return apis[e] && (apis[e].maskedKey || apis[e].apiKey); });
  const apiRows = apiEmails.length ? apiEmails.map(function (e) {
    const item = apis[e];
    const maskedDisp = item.maskedKey || maskApiKeyDisplay(item.apiKey || "");
    return "<tr><td><strong>" + esc(e) + "</strong></td>" +
      "<td><code>" + esc(maskedDisp) + "</code></td>" +
      "<td>" + esc(item.model || "gemini-2.5-flash") + "</td>" +
      "<td>" + esc(item.updatedAt ? fmtDateTime(item.updatedAt) : "—") + "</td>" +
      '<td><div class="deck-actions">' +
        '<button type="button" class="btn btn-outline btn-sm" data-act="prefill-api" data-email="' + esc(e) + '">C\u1eadp nh\u1eadt</button>' +
        '<button type="button" class="btn btn-danger btn-sm" data-act="revoke-user-api" data-email="' + esc(e) + '">Thu h\u1ed3i API</button>' +
      '</div></td></tr>';
  }).join("") : '<tr><td colspan="5" class="muted">Ch\u01b0a c\u00f3 t\u00e0i kho\u1ea3n n\u00e0o \u0111\u01b0\u1ee3c Admin g\u00e1n Gemini API Key.</td></tr>';

  const drvWarn = (state.adminStorageDriver && !state.adminStorageDriver.persistentAcrossDeploys)
    ? '<div class="pending-banner" style="border-color:var(--amber);margin-bottom:12px"><span>⚠️ <strong>L\u01b0u \u00fd l\u01b0u tr\u1eef:</strong> M\u00e1y ch\u1ee7 \u0111ang d\u00f9ng <code>' + esc(state.adminStorageDriver.label || "/tmp JSON") + '</code> (kh\u00f4ng b\u1ec1n v\u1eefng qua cold-start/deploy). H\u00e3y c\u1ea5u h\u00ecnh <code>KV_REST_API_URL</code>/<code>UPSTASH_REDIS_REST_URL</code> ho\u1eb7c <code>SUPABASE_URL</code> + <code>SUPABASE_SERVICE_ROLE_KEY</code> tr\u00ean Vercel \u0111\u1ec3 danh s\u00e1ch ng\u01b0\u1eddi d\u00f9ng &amp; ch\u1ed1ng tr\u00f9ng email t\u1ed3n t\u1ea1i v\u0129nh vi\u1ec5n.</span></div>'
    : "";
  const lastLog = (Array.isArray(state.adminNotificationLogs) && state.adminNotificationLogs.length)
    ? state.adminNotificationLogs[state.adminNotificationLogs.length - 1]
    : null;
  const mailStatusLine = lastLog
    ? ('<div class="muted" style="font-size:.76rem;margin:-4px 0 10px">📬 Email g\u1ea7n nh\u1ea5t: <code>' + esc(lastLog.status || "") + '</code> (' + esc(lastLog.provider || "none") + ') \u2014 ' + esc(lastLog.subject || "") + (lastLog.error ? (' <span style="color:var(--rose)">(' + esc(lastLog.error) + ')</span>') : "") + '</div>')
    : "";

  return '<h3>Danh s\u00e1ch t\u1ea5t c\u1ea3 ng\u01b0\u1eddi d\u00f9ng \u0111\u00e3 \u0111\u0103ng k\u00fd (' + allUsers.length + ')</h3>' +
    '<p class="muted" style="font-size:.82rem;margin:0 0 10px">Hi\u1ec3n th\u1ecb to\u00e0n b\u1ed9 t\u00e0i kho\u1ea3n \u0111\u00e3 \u0111\u0103ng k\u00fd tr\u00ean h\u1ec7 th\u1ed1ng. Khi c\u00f3 ng\u01b0\u1eddi d\u00f9ng m\u1edbi \u0111\u0103ng k\u00fd ho\u1eb7c g\u1eedi y\u00eau c\u1ea7u x\u00e1c nh\u1eadn thanh to\u00e1n, h\u1ec7 th\u1ed1ng s\u1ebd t\u1ef1 \u0111\u1ed9ng g\u1eedi th\u00f4ng b\u00e1o v\u1ec1 email qu\u1ea3n tr\u1ecb (<strong>phamduchieu.robotics@gmail.com</strong>).</p>' +
    drvWarn + mailStatusLine +
    '<div class="filter-bar">' +
      '<input type="search" id="admMemberQuery" placeholder="T\u00ecm ng\u01b0\u1eddi d\u00f9ng theo email ho\u1eb7c t\u00ean..." value="' + esc(state.adminMemberQuery) + '" style="flex:1;min-width:220px">' +
      '<select id="admMemberSort" aria-label="S\u1eafp x\u1ebfp ng\u01b0\u1eddi d\u00f9ng">' +
        '<option value="newest"' + (state.adminMemberSort === "newest" ? " selected" : "") + '>M\u1edbi \u0111\u0103ng k\u00fd nh\u1ea5t</option>' +
        '<option value="login"' + (state.adminMemberSort === "login" ? " selected" : "") + '>\u0110\u0103ng nh\u1eadp g\u1ea7n nh\u1ea5t</option>' +
        '<option value="tier"' + (state.adminMemberSort === "tier" ? " selected" : "") + '>H\u1ea1ng g\u00f3i cao nh\u1ea5t</option>' +
        '<option value="email"' + (state.adminMemberSort === "email" ? " selected" : "") + '>Email (A-Z)</option>' +
      '</select>' +
      '<button type="button" class="btn btn-outline btn-sm" data-act="test-admin-email">✉️ Test Email SMTP</button>' +
    '</div>' +
    '<div class="table-scroll" id="admAllUsersTableWrap" style="margin-bottom:24px"></div>' +

    '<div style="padding-top:16px;border-top:2px dashed var(--border)">' +
    '<h3>1. C\u1ea5p / n\u00e2ng c\u1ea5p / thu h\u1ed3i g\u00f3i th\u1ee7 c\u00f4ng</h3><div class="admin-form">' +
    '<label class="field">Email ng\u01b0\u1eddi d\u00f9ng<input type="email" id="grantEmail" placeholder="email@example.com"></label>' +
    '<label class="field">H\u1ea1ng g\u00f3i<select id="grantTier">' + opts + "</select></label>" +
    '<button type="button" class="btn btn-primary" data-act="grant">C\u1ea5p / n\u00e2ng c\u1ea5p</button>' +
    '<button type="button" class="btn btn-danger" data-act="revoke-form">Thu h\u1ed3i g\u00f3i</button></div>' +
    '<h3>Danh s\u00e1ch th\u00e0nh vi\u00ean \u0111ang ho\u1ea1t \u0111\u1ed9ng</h3><div class="table-scroll" style="margin-bottom:20px"><table class="data-table"><thead><tr><th>Email</th><th>G\u00f3i</th><th>H\u1ebft h\u1ea1n</th><th>H\u00e0nh \u0111\u1ed9ng</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
    '</div>' +

    '<div style="padding-top:16px;border-top:2px dashed var(--border)">' +
      '<h3>2. 🔑 G\u00e1n h\u1ed9 Google Gemini API Key theo Email ng\u01b0\u1eddi d\u00f9ng</h3>' +
      '<p class="muted" style="font-size:.82rem;margin:0 0 10px">Key g\u00e1n \u0111\u01b0\u1ee3c m\u00e3 h\u00f3a tr\u00ean m\u00e1y ch\u1ee7 v\u00e0 ch\u1ec9 hi\u1ec3n th\u1ecb d\u1ea1ng \u1ea9n b\u1edbt tr\u00ean giao di\u1ec7n (\u0111\u1ec3 c\u1ea5p System Default Key d\u00f9ng chung qua <code>/api/ai/proxy</code>, h\u00e3y d\u00f9ng tab <strong>🔑 API Key H\u1ec7 th\u1ed1ng</strong>).</p>' +
      '<div class="admin-form" style="align-items:flex-start">' +
        '<label class="field">Email ng\u01b0\u1eddi d\u00f9ng<input type="email" id="assignApiEmail" placeholder="email@example.com"></label>' +
        '<label class="field" style="min-width:240px">API Key ch\u00ednh (Gemini / Groq / OpenAI / OpenRouter / DeepSeek)' +
          '<div class="key-input-wrap">' +
            '<input type="password" id="assignApiKey" autocomplete="off" spellcheck="false" placeholder="AIza..., gsk_..., sk-or-... ho\u1eb7c sk-...">' +
            '<button type="button" class="eye-btn" data-act="toggle-assign-eye" title="Hi\u1ec7n / \u1ea8n API Key">👁️</button>' +
          '</div>' +
        '</label>' +
        '<label class="field">Model m\u1eb7c \u0111\u1ecbnh<select id="assignApiModel">' +
          ((window.AI_PROVIDERS_CONFIG && Array.isArray(window.AI_PROVIDERS_CONFIG.PROVIDERS))
            ? window.AI_PROVIDERS_CONFIG.PROVIDERS.map(function (p) {
                return '<optgroup label="' + esc(p.name + " (" + (p.prefixHint || "") + ")") + '">' +
                  (p.models || []).map(function (m) {
                    return '<option value="' + esc(m.id) + '">' + esc(m.label) + '</option>';
                  }).join("") +
                '</optgroup>';
              }).join("")
            : '<option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite</option>') +
        '</select></label>' +
        '<label class="field" style="width:100%;flex-basis:100%">📦 H\u1ed9p ch\u1ee9a nhi\u1ec1u API Key d\u1ef1 ph\u00f2ng g\u00e1n cho ng\u01b0\u1eddi d\u00f9ng (t\u00f9y ch\u1ecdn – m\u1ed7i d\u00f2ng 1 Key ho\u1eb7c c\u00e1ch b\u1eb1ng d\u1ea5u ph\u1ea9y)' +
          '<textarea id="assignApiPool" class="multi-key-textarea" rows="5" spellcheck="false" placeholder="D\u00e1n th\u00eam nhi\u1ec1u API Key d\u1ef1 ph\u00f2ng (AIza..., gsk_..., sk-or-..., sk-...) \u0111\u1ec3 t\u1ef1 \u0111\u1ed9ng xoay v\u00f2ng khi Key ch\u00ednh h\u1ebft Quota 429"></textarea>' +
        '</label>' +
        '<button type="button" class="btn btn-primary" data-act="assign-user-api">🔑 G\u00e1n API cho Email</button>' +
        '<button type="button" class="btn btn-danger" data-act="revoke-user-api-form">Thu h\u1ed3i API</button>' +
      '</div>' +
      '<h3>Danh s\u00e1ch t\u00e0i kho\u1ea3n \u0111\u00e3 \u0111\u01b0\u1ee3c Admin g\u00e1n Gemini API (' + apiEmails.length + ')</h3>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>Email ng\u01b0\u1eddi d\u00f9ng</th><th>API Key (\u1ea8n)</th><th>Model</th><th>C\u1eadp nh\u1eadt</th><th>H\u00e0nh \u0111\u1ed9ng</th></tr></thead><tbody>' + apiRows + "</tbody></table></div>" +
    '</div>';
}

function adminSysKeysHTML() {
  const s = sysKeysState;
  const allRows = s.keys.concat(s.envKeys);
  const driverLabel = s.driver ? ((s.driver.label || s.driver.driver) + (s.driver.persistentAcrossDeploys ? " (B\u1ec1n v\u1eefng)" : " (T\u1ea1m th\u1eddi / Local)")) : "\u0110ang ki\u1ec3m tra...";

  const renderStatusBadge = function (rec) {
    if (rec.enabled === false) return '<span class="syskey-status disabled">Disabled</span>';
    if (rec.status === "invalid") return '<span class="syskey-status invalid">Invalid</span>';
    if (rec.status === "cooldown") {
      const rem = rec.cooldownUntil ? Math.max(1, Math.ceil((Number(rec.cooldownUntil) - Date.now()) / 1000)) : 60;
      return '<span class="syskey-status cooldown">Cooldown (' + rem + 's)</span>';
    }
    return '<span class="syskey-status healthy">Healthy</span>';
  };

  let previewHtml = "";
  if (s.preview) {
    const p = s.preview;
    const provSum = Object.keys(p.summaryByProvider || {})
      .filter(function (k) { return p.summaryByProvider[k] > 0; })
      .map(function (k) { return k + ": " + p.summaryByProvider[k]; })
      .join(" • ") || "0";
    const accSum = (p.summaryByAccount || []).map(function (a) {
      return esc(a.accountLabel) + " (" + a.count + ")";
    }).join(" • ");
    const prevRows = (p.previewItems || []).map(function (it) {
      return '<li><strong>' + esc(it.accountLabel) + '</strong> — <code>' + esc(it.provider) + '</code>: <code>' + esc(it.maskedKey) + '</code></li>';
    }).join("");
    const dupHtml = (p.duplicates && p.duplicates.length)
      ? '<div class="muted" style="margin-top:6px;font-size:.78rem">🔁 Tr\u00f9ng l\u1eb7p b\u1ecf qua (' + p.duplicates.length + '): ' + p.duplicates.map(function (d) { return esc(d.provider + " " + d.maskedKey); }).join(", ") + '</div>'
      : "";
    const skipHtml = (p.skipped && p.skipped.length)
      ? '<div class="muted" style="margin-top:4px;font-size:.78rem">⏭️ D\u00f2ng tr\u1ed1ng b\u1ecf qua (' + p.skipped.length + '): ' + p.skipped.map(function (x) { return esc(x.label || x.accountLabel || ""); }).join(", ") + '</div>'
      : "";

    previewHtml = '<div class="syskey-preview-box">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<strong>📋 K\u1ebft qu\u1ea3 ph\u00e2n t\u00edch (Preview): ' + p.totalValid + ' Key h\u1ee3p l\u1ec7 s\u1eb5n s\u00e0ng m\u00e3 h\u00f3a &amp; l\u01b0u</strong>' +
        '<span class="muted" style="font-size:.8rem">' + esc(provSum) + '</span>' +
      '</div>' +
      (accSum ? '<div class="muted" style="font-size:.78rem;margin:6px 0">T\u00e0i kho\u1ea3n: ' + accSum + '</div>' : '') +
      (prevRows ? '<ul style="margin:6px 0 8px 18px;font-size:.8rem;max-height:180px;overflow:auto">' + prevRows + '</ul>' : '') +
      dupHtml + skipHtml +
      '<div class="muted" style="font-size:.76rem;margin-top:6px">ℹ️ Kh\u00f4ng ki\u1ec3m tra ti\u1ec1n t\u1ed1 / \u0111\u1ecbnh d\u1ea1ng chu\u1ed7i (h\u1ed7 tr\u1ee3 m\u1ecdi Key nh\u01b0 <code>AQ.Ab8...</code>, <code>AIza...</code>, <code>gsk_...</code>...). Khi b\u1ea5m X\u00e1c nh\u1eadn, m\u00e1y ch\u1ee7 s\u1ebd m\u00e3 h\u00f3a v\u00e0 ki\u1ec3m tra k\u1ebft n\u1ed1i tr\u1ef1c ti\u1ebfp (Live Health Check) t\u1edbi t\u1eebng h\u00e3ng AI.</div>' +
      '<div class="deck-actions" style="margin-top:10px">' +
        '<button type="button" class="btn btn-emerald" data-act="syskey-confirm-import"' + ((s.busy || !p.totalValid) ? " disabled" : "") + '>✅ X\u00e1c nh\u1eadn M\u00e3 h\u00f3a, L\u01b0u &amp; Ki\u1ec3m tra Live (' + p.totalValid + ' Key)</button>' +
        '<button type="button" class="btn btn-outline" data-act="syskey-cancel-preview"' + (s.busy ? " disabled" : "") + '>H\u1ee7y</button>' +
      '</div>' +
    '</div>';
  }

  const keyTableRows = allRows.length ? allRows.map(function (k) {
    const isEnv = k.source === "env";
    const srcBadge = isEnv
      ? ' <span class="badge" style="font-size:.68rem">ENV</span>'
      : ' <span class="badge badge-ok" style="font-size:.68rem">DB</span>';
    const actCell = isEnv
      ? '<span class="muted" style="font-size:.76rem">Qu\u1ea3n l\u00fd qua ENV</span>'
      : ('<div class="deck-actions">' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="syskey-test-one" data-id="' + esc(k.id) + '"' + (s.busy ? " disabled" : "") + '>🧪 Test</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="syskey-toggle" data-id="' + esc(k.id) + '" data-enabled="' + (k.enabled !== false ? "1" : "0") + '"' + (s.busy ? " disabled" : "") + '>' + (k.enabled !== false ? "T\u1ea1m t\u1eaft" : "B\u1eadt l\u1ea1i") + '</button>' +
          ((k.status === "cooldown" || k.status === "invalid")
            ? '<button type="button" class="btn btn-outline btn-sm" data-act="syskey-reset" data-id="' + esc(k.id) + '"' + (s.busy ? " disabled" : "") + '>Reset</button>'
            : '') +
          '<button type="button" class="btn btn-danger btn-sm" data-act="syskey-delete" data-id="' + esc(k.id) + '" data-masked="' + esc(k.maskedKey) + '"' + (s.busy ? " disabled" : "") + '>X\u00f3a</button>' +
        '</div>');

    return '<tr>' +
      '<td><strong>' + esc(k.accountLabel) + '</strong>' + srcBadge + '</td>' +
      '<td><code>' + esc(k.provider) + '</code></td>' +
      '<td><code>' + esc(k.maskedKey) + '</code></td>' +
      '<td>' + renderStatusBadge(k) + (k.lastError ? '<div class="muted" style="font-size:.7rem;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(k.lastError) + '">' + esc(k.lastError) + '</div>' : '') + '</td>' +
      '<td>' + (Number(k.usageCount) || 0) + ' OK / ' + (Number(k.errorCount) || 0) + ' Err</td>' +
      '<td>' + actCell + '</td>' +
    '</tr>';
  }).join("") : '<tr><td colspan="6" class="muted">' + (s.loading ? "\u0110ang t\u1ea3i danh s\u00e1ch System Key..." : "Ch\u01b0a c\u00f3 System Key n\u00e0o trong Pool.") + '</td></tr>';

  const auditRows = (s.auditLogs && s.auditLogs.length)
    ? s.auditLogs.map(function (a) {
        return '<div class="audit-log-row">' +
          '<span class="muted">' + esc(a.createdAt ? fmtDateTime(a.createdAt) : "") + '</span>' +
          '<strong>' + esc(a.adminEmail || "") + '</strong>' +
          '<code>' + esc(a.action || "") + '</code>' +
          '<span>' + esc(a.detail || "") + '</span>' +
        '</div>';
      }).join("")
    : '<div class="muted">Ch\u01b0a c\u00f3 nh\u1eadt k\u00fd thao t\u00e1c n\u00e0o.</div>';

  return '<h3>🔑 Qu\u1ea3n l\u00fd API Key H\u1ec7 th\u1ed1ng (System Key Pool — Zero Client Exposure)</h3>' +
    '<div class="checkout-notice" style="margin-bottom:12px">' +
      '🔒 <strong>B\u1ea3o m\u1eadt m\u00e3 h\u00f3a:</strong> ' +
        (s.encryptionConfigured
          ? '<span class="syskey-status healthy">✅ AES-256-GCM \u0110\u00e3 b\u1eadt (ENCRYPTION_SECRET)</span>'
          : '<span class="syskey-status invalid">⚠️ Ch\u01b0a c\u1ea5u h\u00ecnh ENCRYPTION_SECRET tr\u00ean server</span>') +
      ' &nbsp;|&nbsp; <strong>L\u01b0u tr\u1eef:</strong> <code>' + esc(driverLabel) + '</code>' +
      (s.driver && !s.driver.persistentAcrossDeploys ? '<div class="muted" style="font-size:.78rem;margin-top:4px">⚠️ C\u1ea3nh b\u00e1o: Vercel Serverless kh\u00f4ng l\u01b0u \u0111\u0129a c\u1ee9ng l\u00e2u d\u00e0i n\u1ebfu ch\u01b0a c\u1ea5u h\u00ecnh <code>KV_REST_API_URL</code>/<code>UPSTASH_REDIS_REST_URL</code> ho\u1eb7c <code>SUPABASE_URL</code> + <code>SUPABASE_SERVICE_ROLE_KEY</code>.</div>' : '') +
    '</div>' +

    (s.error ? '<div class="pending-banner" style="border-color:var(--rose);margin-bottom:12px"><span>❌ <strong>L\u1ed7i m\u00e1y ch\u1ee7:</strong> ' + esc(s.error) + '</span></div>' : '') +

    '<div style="margin-bottom:20px">' +
      '<h4>1. Nh\u1eadp h\u00e0ng lo\u1ea1t theo nh\u00f3m t\u00e0i kho\u1ea3n (2-Step Smart Importer)</h4>' +
      '<p class="muted" style="font-size:.8rem;margin:0 0 8px">D\u00e1n danh s\u00e1ch theo c\u1ea5u tr\u00fac <code>Account: email</code> + nh\u00e3n t\u1eebng h\u00e3ng (<code>Google AI Studio (Gemini):</code>, <code>Groq Cloud:</code>, <code>OpenRouter:</code>, <code>OpenAI:</code>, <code>DeepSeek:</code>). Kh\u00f4ng gi\u1edbi h\u1ea1n ti\u1ec1n t\u1ed1 Key (h\u1ed7 tr\u1ee3 c\u1ea3 <code>AQ.Ab8...</code>), t\u1ef1 b\u1ecf qua d\u00f2ng tr\u1ed1ng, ch\u1ed1ng tr\u00f9ng b\u1eb1ng HMAC-SHA256 v\u00e0 x\u00e1c minh tr\u1ea1ng th\u00e1i s\u1ed1ng/ch\u1ebft qua Live API Health Check.</p>' +
      '<textarea id="sysKeysRawInput" class="multi-key-textarea" rows="7" spellcheck="false" autocomplete="off" placeholder="Account: user1@gmail.com&#10;Google AI Studio (Gemini): AQ.Ab8...&#10;Groq Cloud: gsk_...&#10;OpenRouter: sk-or-...&#10;OpenAI:&#10;DeepSeek:">' + esc(s.rawDraft) + '</textarea>' +
      '<div class="deck-actions" style="margin-top:8px">' +
        '<button type="button" class="btn btn-primary" data-act="syskey-preview"' + (s.busy ? " disabled" : "") + '>🔍 Ph\u00e2n t\u00edch &amp; Xem tr\u01b0\u1edbc (Preview)</button>' +
        '<button type="button" class="btn btn-outline" data-act="syskey-clear-input"' + (s.busy ? " disabled" : "") + '>X\u00f3a \u00f4 d\u00e1n</button>' +
      '</div>' +
      previewHtml +
    '</div>' +

    '<div style="padding-top:16px;border-top:2px dashed var(--border);margin-bottom:20px">' +
      '<div class="panel-head" style="margin-bottom:8px">' +
        '<h4 style="margin:0">2. Danh s\u00e1ch System Key trong Pool (' + allRows.length + ')</h4>' +
        '<div class="deck-actions">' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="syskey-refresh"' + (s.busy ? " disabled" : "") + '>🔄 T\u1ea3i l\u1ea1i</button>' +
          '<button type="button" class="btn btn-emerald btn-sm" data-act="syskey-test-all"' + (s.busy ? " disabled" : "") + '>🧪 Test All Keys</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-act="syskey-remove-invalid"' + (s.busy ? " disabled" : "") + '>🧹 Remove All Invalid Keys</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-act="syskey-delete-all"' + ((s.busy || s.keys.length === 0) ? " disabled" : "") + '>🗑️ X\u00f3a to\u00e0n b\u1ed9 Key H\u1ec7 th\u1ed1ng</button>' +
        '</div>' +
      '</div>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>T\u00e0i kho\u1ea3n</th><th>H\u00e3ng</th><th>Key (\u1ea8n)</th><th>Tr\u1ea1ng th\u00e1i</th><th>Th\u1ed1ng k\u00ea</th><th>H\u00e0nh \u0111\u1ed9ng</th></tr></thead><tbody>' + keyTableRows + '</tbody></table></div>' +
    '</div>' +

    '<div style="padding-top:16px;border-top:2px dashed var(--border)">' +
      '<h4 style="margin:0 0 8px">3. Nh\u1eadt k\u00fd Qu\u1ea3n tr\u1ecb (Audit Log)</h4>' +
      '<div class="audit-log-box">' + auditRows + '</div>' +
    '</div>';
}

function adminCfgHTML() {
  const c = getPayCfg();
  return '<h3>C\u1ea5u h\u00ecnh t\u00e0i kho\u1ea3n nh\u1eadn ti\u1ec1n VietQR</h3><div class="admin-form" style="flex-direction:column;align-items:stretch;max-width:440px">' +
    '<label class="field">T\u00ean ng\u00e2n h\u00e0ng<input type="text" id="cfgBankName" value="' + esc(c.bankName) + '" maxlength="60"></label>' +
    '<label class="field">M\u00e3 ng\u00e2n h\u00e0ng VietQR (BIN, v\u00ed d\u1ee5 970414, MB, VCB)<input type="text" id="cfgBankId" value="' + esc(c.bankId) + '" maxlength="20"></label>' +
    '<label class="field">S\u1ed1 t\u00e0i kho\u1ea3n<input type="text" id="cfgAccNo" value="' + esc(c.accountNo) + '" maxlength="30" inputmode="numeric"></label>' +
    '<label class="field">T\u00ean ch\u1ee7 t\u00e0i kho\u1ea3n<input type="text" id="cfgAccName" value="' + esc(c.accountName) + '" maxlength="80"></label>' +
    '<button type="button" class="btn btn-primary" data-act="save-cfg">L\u01b0u c\u1ea5u h\u00ecnh</button></div>';
}

function adminVoucherHTML() {
  const list = getVouchers();
  const rows = list.length ? list.map(function (v) {
    return "<tr><td><strong>" + esc(v.code) + "</strong></td><td>" + esc(v.discountPercent) + '%</td><td><button type="button" class="btn btn-outline btn-sm" data-act="del-voucher" data-code="' + esc(v.code) + '">X\u00f3a</button></td></tr>';
  }).join("") : '<tr><td colspan="3" class="muted">Ch\u01b0a c\u00f3 m\u00e3 gi\u1ea3m gi\u00e1 n\u00e0o.</td></tr>';
  return '<h3>T\u1ea1o m\u00e3 gi\u1ea3m gi\u00e1</h3><div class="admin-form">' +
    '<label class="field">M\u00e3 gi\u1ea3m gi\u00e1<input type="text" id="vCode" maxlength="30" placeholder="AITUTOR20"></label>' +
    '<label class="field">Ph\u1ea7n tr\u0103m gi\u1ea3m (1–100)<input type="number" id="vPercent" min="1" max="100" value="10"></label>' +
    '<button type="button" class="btn btn-primary" data-act="add-voucher">Th\u00eam m\u00e3</button></div>' +
    '<div class="table-scroll"><table class="data-table"><thead><tr><th>M\u00e3</th><th>Gi\u1ea3m gi\u00e1</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>";
}

function adminBackupHTML() {
  const subs = loadObj(KEYS.subs);
  const paidActive = Object.keys(subs).filter(function (e) { const s = getActiveSub(e); return s && s.tier !== "unranked"; }).length;
  return '<p class="muted">Th\u00e0nh vi\u00ean tr\u1ea3 ph\u00ed \u0111ang ho\u1ea1t \u0111\u1ed9ng: <strong>' + paidActive + '</strong>. Xu\u1ea5t to\u00e0n b\u1ed9 d\u1eef li\u1ec7u qu\u1ea3n tr\u1ecb (th\u00e0nh vi\u00ean, y\u00eau c\u1ea7u thanh to\u00e1n, m\u00e3 gi\u1ea3m gi\u00e1, c\u1ea5u h\u00ecnh VietQR) d\u01b0\u1edbi d\u1ea1ng JSON.</p>' +
    '<button type="button" class="btn btn-primary" data-act="export-backup">Xu\u1ea5t d\u1eef li\u1ec7u h\u1ec7 th\u1ed1ng (.json)</button>';
}

async function approvePaymentRequest(id) {
  if (!assertAdmin()) return;
  const list = loadArr(KEYS.payReqs);
  const req = list.filter(function (r) { return r && r.id === id; })[0];
  if (!req || req.status !== "pending") return;
  const now = new Date().toISOString();
  const res = await apiCall("/api/admin/payment-requests/" + encodeURIComponent(id) + "/approve", "POST", { request: req });
  if (res && res._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + res._err, "error"); return; }
  if (!adminActivatePaidTier(req.userEmail, req.plan)) return;
  req.status = "approved";
  req.reviewedAt = now;
  req.reviewedBy = state.user.email.toLowerCase();
  req.rejectReason = "";
  saveJSON(KEYS.payReqs, list);
  showToast("\u0110\u00e3 duy\u1ec7t \u0111\u01a1n v\u00e0 k\u00edch ho\u1ea1t g\u00f3i " + TIERS[req.plan].name + " (365 ng\u00e0y) cho " + req.userEmail + ".", "success");
  updateChrome();
  renderAdmin();
}

async function confirmRejectRequest() {
  if (!assertAdmin()) return;
  const id = state.rejectReqId;
  const reason = ($("rejectReasonInput") ? $("rejectReasonInput").value : "").trim();
  if (!reason) { showToast("Vui l\u00f2ng nh\u1eadp l\u00fd do t\u1eeb ch\u1ed1i.", "warning"); return; }
  const list = loadArr(KEYS.payReqs);
  const req = list.filter(function (r) { return r && r.id === id; })[0];
  if (!req || req.status !== "pending") { closeModal("rejectModal"); return; }
  const res = await apiCall("/api/admin/payment-requests/" + encodeURIComponent(id) + "/reject", "POST", { request: req, rejectReason: reason });
  if (res && res._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + res._err, "error"); return; }
  req.status = "rejected";
  req.reviewedAt = new Date().toISOString();
  req.reviewedBy = state.user.email.toLowerCase();
  req.rejectReason = reason;
  saveJSON(KEYS.payReqs, list);
  state.rejectReqId = null;
  closeModal("rejectModal");
  showToast("\u0110\u00e3 t\u1eeb ch\u1ed1i y\u00eau c\u1ea7u c\u1ee7a " + req.userEmail + ".", "info");
  updateChrome();
  renderAdmin();
}

async function onAdminClick(e) {
  if (!isAdmin()) return;
  const b = e.target.closest ? e.target.closest("[data-act]") : null;
  if (!b) return;
  const act = b.getAttribute("data-act");
  try {
    if (act === "subtab") {
      const sub = b.getAttribute("data-sub");
      state.adminTab = sub;
      navigateTo(ADMIN_SUB_TO_PATH[sub] || "/admin");
    }
    else if (act === "approve-req") {
      const id = b.getAttribute("data-id");
      const req = loadArr(KEYS.payReqs).find(function (r) { return r && r.id === id; });
      if (!req) return;
      showConfirm("Duy\u1ec7t thanh to\u00e1n", "X\u00e1c nh\u1eadn duy\u1ec7t \u0111\u01a1n " + fmtMoney(req.amount) + " v\u00e0 k\u00edch ho\u1ea1t g\u00f3i " + TIERS[req.plan].name + " (+365 ng\u00e0y) cho " + req.userEmail + "?", function () {
        approvePaymentRequest(id);
      }, "Duy\u1ec7t ngay");
    } else if (act === "reject-req") {
      const id = b.getAttribute("data-id");
      const req = loadArr(KEYS.payReqs).find(function (r) { return r && r.id === id; });
      if (!req) return;
      state.rejectReqId = id;
      setText("rejectMeta", "Ng\u01b0\u1eddi d\u00f9ng: " + req.userEmail + " • G\u00f3i " + TIERS[req.plan].name + " (" + fmtMoney(req.amount) + ")");
      const inp = $("rejectReasonInput"); if (inp) inp.value = "";
      openModal("rejectModal");
    } else if (act === "view-receipt") {
      const id = b.getAttribute("data-id");
      const req = loadArr(KEYS.payReqs).find(function (r) { return r && r.id === id; });
      if (!req || !req.receiptImage) return;
      const im = $("receiptModalImg"); if (im) im.src = req.receiptImage;
      setText("receiptModalTitle", "Bi\u00ean lai – " + req.userEmail + " (" + TIERS[req.plan].name + ")");
      openModal("receiptModal");
    } else if (act === "grant") {
      const email = ($("grantEmail") ? $("grantEmail").value : "").trim().toLowerCase();
      const tier = $("grantTier") ? $("grantTier").value : "";
      if (!isValidEmail(email)) { showToast("Vui l\u00f2ng nh\u1eadp m\u1ed9t \u0111\u1ecba ch\u1ec9 email h\u1ee3p l\u1ec7.", "warning"); return; }
      if (!TIERS[tier] || tier === "none") { showToast("G\u00f3i kh\u00f4ng h\u1ee3p l\u1ec7.", "warning"); return; }
      const r = await apiCall("/api/admin/subscriptions", "POST", { email: email, tier: tier });
      if (r && r._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + r._err, "error"); return; }
      if (!adminActivatePaidTier(email, tier)) return;
      showToast("\u0110\u00e3 c\u1ea5p g\u00f3i " + TIERS[tier].name + " cho " + email + ".", "success");
      updateChrome(); renderAdmin();
    } else if (act === "revoke-form" || act === "revoke") {
      const email = act === "revoke" ? b.getAttribute("data-email") : ($("grantEmail") ? $("grantEmail").value : "").trim().toLowerCase();
      if (!isValidEmail(email)) { showToast("Vui l\u00f2ng nh\u1eadp m\u1ed9t \u0111\u1ecba ch\u1ec9 email h\u1ee3p l\u1ec7.", "warning"); return; }
      showConfirm("Thu h\u1ed3i g\u00f3i", "B\u1ea1n c\u00f3 ch\u1eafc mu\u1ed1n thu h\u1ed3i g\u00f3i c\u1ee7a " + email + "?", async function () {
        const r = await apiCall("/api/admin/subscriptions/" + encodeURIComponent(email), "DELETE");
        if (r && r._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + r._err, "error"); return; }
        const s2 = loadObj(KEYS.subs); delete s2[email]; saveJSON(KEYS.subs, s2);
        showToast("\u0110\u00e3 thu h\u1ed3i g\u00f3i c\u1ee7a " + email + ".", "success");
        updateChrome(); renderTab();
      });
    } else if (act === "save-cfg") {
      const bankName = ($("cfgBankName") ? $("cfgBankName").value : "").trim();
      const bankId = ($("cfgBankId") ? $("cfgBankId").value : "").trim().toUpperCase();
      const acc = ($("cfgAccNo") ? $("cfgAccNo").value : "").trim();
      const name = ($("cfgAccName") ? $("cfgAccName").value : "").trim().toUpperCase();
      if (!bankName || !/^[A-Z0-9]{2,20}$/.test(bankId) || !/^[0-9]{6,20}$/.test(acc) || !name) {
        showToast("Th\u00f4ng tin ng\u00e2n h\u00e0ng/STK ch\u01b0a h\u1ee3p l\u1ec7.", "warning"); return;
      }
      const cfg = { bankName: bankName, bankId: bankId, accountNo: acc, accountName: name };
      const r = await apiCall("/api/admin/payment-config", "PUT", cfg);
      if (r && r._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + r._err, "error"); return; }
      if (saveJSON(KEYS.payCfg, cfg)) showToast("\u0110\u00e3 l\u01b0u c\u1ea5u h\u00ecnh VietQR.", "success");
    } else if (act === "add-voucher") {
      const code = ($("vCode") ? $("vCode").value : "").trim().toUpperCase();
      const pct = parseInt($("vPercent") ? $("vPercent").value : "", 10);
      if (!/^[A-Z0-9_-]{2,30}$/.test(code) || !(pct >= 1 && pct <= 100)) { showToast("M\u00e3 gi\u1ea3m gi\u00e1 ho\u1eb7c ph\u1ea7n tr\u0103m kh\u00f4ng h\u1ee3p l\u1ec7.", "warning"); return; }
      const list = getVouchers();
      if (list.some(function (v) { return v.code.toUpperCase() === code; })) { showToast("M\u00e3 gi\u1ea3m gi\u00e1 \u0111\u00e3 t\u1ed3n t\u1ea1i.", "warning"); return; }
      list.push({ code: code, discountPercent: pct });
      const r = await apiCall("/api/admin/vouchers", "PUT", { vouchers: list });
      if (r && r._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + r._err, "error"); return; }
      if (saveJSON(KEYS.vouchers, list)) { showToast("\u0110\u00e3 th\u00eam m\u00e3 gi\u1ea3m gi\u00e1 " + code + " (-" + pct + "%).", "success"); renderAdmin(); }
    } else if (act === "del-voucher") {
      const code = b.getAttribute("data-code");
      const list = getVouchers().filter(function (v) { return v.code !== code; });
      const r = await apiCall("/api/admin/vouchers", "PUT", { vouchers: list });
      if (r && r._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + r._err, "error"); return; }
      saveJSON(KEYS.vouchers, list);
      showToast("\u0110\u00e3 x\u00f3a m\u00e3 gi\u1ea3m gi\u00e1.", "success");
      renderAdmin();
    } else if (act === "toggle-assign-eye") {
      const inp = $("assignApiKey");
      if (!inp) return;
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      b.textContent = show ? "🙈" : "👁️";
    } else if (act === "prefill-grant") {
      const em = String(b.getAttribute("data-email") || "").trim().toLowerCase();
      const tr = String(b.getAttribute("data-tier") || "diamond").trim().toLowerCase();
      const emInp = $("grantEmail");
      const trSel = $("grantTier");
      if (emInp) { emInp.value = em; emInp.focus(); }
      if (trSel && TIERS[tr] && tr !== "none") trSel.value = tr;
      showToast("\u0110\u00e3 ch\u1ecdn email " + em + " \u0111\u1ec3 c\u1ea5p / n\u00e2ng c\u1ea5p g\u00f3i.", "info");
    } else if (act === "prefill-api") {
      const em = String(b.getAttribute("data-email") || "").trim().toLowerCase();
      const emInp = $("assignApiEmail");
      const keyInp = $("assignApiKey");
      const poolInp = $("assignApiPool");
      const modSel = $("assignApiModel");
      const cur = getAssignedApiForEmail(em);
      if (emInp) emInp.value = em;
      if (keyInp) { keyInp.value = ""; keyInp.type = "password"; keyInp.focus(); }
      if (poolInp) poolInp.value = "";
      if (modSel && cur && cur.model) modSel.value = cur.model;
      showToast("\u0110\u00e3 ch\u1ecdn email " + em + " \u0111\u1ec3 c\u1eadp nh\u1eadt Gemini API Key.", "info");
    } else if (act === "assign-user-api") {
      const email = ($("assignApiEmail") ? $("assignApiEmail").value : "").trim().toLowerCase();
      const rawKey = ($("assignApiKey") ? $("assignApiKey").value : "").trim();
      const apiPool = ($("assignApiPool") ? $("assignApiPool").value : "").trim();
      const model = ($("assignApiModel") ? $("assignApiModel").value : "gemini-2.5-flash").trim();
      const apiKey = rawKey || (apiPool.split(/[\r\n,;]+/).map(function (x) { return x.trim(); }).filter(Boolean)[0] || "");
      if (!isValidEmail(email)) { showToast("Vui l\u00f2ng nh\u1eadp \u0111\u1ecba ch\u1ec9 email ng\u01b0\u1eddi d\u00f9ng h\u1ee3p l\u1ec7.", "warning"); return; }
      if (!apiKey) { showToast("Vui l\u00f2ng d\u00e1n Google Gemini API Key \u0111\u1ec3 g\u00e1n cho ng\u01b0\u1eddi d\u00f9ng.", "warning"); return; }
      const r = await apiCall("/api/admin/user-apis", "POST", { email: email, apiKey: apiKey, apiPool: apiPool, model: model });
      if (r && r._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + r._err, "error"); return; }
      const now = Date.now();
      const all = loadObj(KEYS.userApis);
      all[email] = {
        email: email,
        maskedKey: (r && r.entry && r.entry.maskedKey) ? r.entry.maskedKey : maskApiKeyDisplay(apiKey),
        model: model,
        assignedBy: ADMIN_EMAIL,
        updatedAt: new Date(now).toISOString(),
        ts: now
      };
      saveJSON(KEYS.userApis, all);
      if ($("assignApiKey")) $("assignApiKey").value = "";
      if ($("assignApiPool")) $("assignApiPool").value = "";
      showToast("\u0110\u00e3 m\u00e3 h\u00f3a & g\u00e1n API Key cho t\u00e0i kho\u1ea3n " + email + " th\u00e0nh c\u00f4ng!", "success");
      updateChrome();
      renderAdmin();
    } else if (act === "revoke-user-api" || act === "revoke-user-api-form") {
      const email = act === "revoke-user-api"
        ? String(b.getAttribute("data-email") || "").trim().toLowerCase()
        : ($("assignApiEmail") ? $("assignApiEmail").value : "").trim().toLowerCase();
      if (!isValidEmail(email)) { showToast("Vui l\u00f2ng nh\u1eadp ho\u1eb7c ch\u1ecdn email c\u1ea7n thu h\u1ed3i API Key.", "warning"); return; }
      showConfirm("Thu h\u1ed3i Gemini API Key", "B\u1ea1n c\u00f3 ch\u1eafc mu\u1ed1n thu h\u1ed3i Gemini API Key \u0111\u00e3 g\u00e1n cho " + email + "?", async function () {
        const r = await apiCall("/api/admin/user-apis/" + encodeURIComponent(email), "DELETE");
        if (r && r._err) { showToast("L\u1ed7i m\u00e1y ch\u1ee7: " + r._err, "error"); return; }
        const all = loadObj(KEYS.userApis);
        delete all[email];
        saveJSON(KEYS.userApis, all);
        showToast("\u0110\u00e3 thu h\u1ed3i Gemini API Key c\u1ee7a " + email + ".", "info");
        updateChrome();
        renderAdmin();
      });
    } else if (act === "syskey-preview") {
      const ta = $("sysKeysRawInput");
      const rawText = ta ? ta.value : sysKeysState.rawDraft;
      sysKeysState.rawDraft = rawText;
      if (!String(rawText || "").trim()) { showToast("Vui l\u00f2ng d\u00e1n danh s\u00e1ch API Key tr\u01b0\u1edbc khi ph\u00e2n t\u00edch.", "warning"); return; }
      sysKeysState.busy = true;
      renderAdmin();
      const resp = await adminSystemKeysFetch("/preview", "POST", { rawText: rawText });
      sysKeysState.busy = false;
      if (resp._err) {
        sysKeysState.error = resp._err;
        showToast("L\u1ed7i ph\u00e2n t\u00edch Key: " + resp._err, "error");
      } else if (resp.data) {
        sysKeysState.error = "";
        sysKeysState.preview = resp.data;
        sysKeysState.encryptionConfigured = !!resp.data.encryptionConfigured;
      }
      renderAdmin();
    } else if (act === "syskey-clear-input") {
      sysKeysState.rawDraft = "";
      sysKeysState.preview = null;
      renderAdmin();
    } else if (act === "syskey-cancel-preview") {
      sysKeysState.preview = null;
      renderAdmin();
    } else if (act === "syskey-confirm-import") {
      const ta = $("sysKeysRawInput");
      const rawText = sysKeysState.rawDraft || (ta ? ta.value : "");
      if (!String(rawText || "").trim()) { showToast("Kh\u00f4ng c\u00f3 d\u1eef li\u1ec7u \u0111\u1ec3 nh\u1eadp.", "warning"); return; }
      sysKeysState.busy = true;
      renderAdmin();
      const resp = await adminSystemKeysFetch("/import", "POST", { rawText: rawText });
      sysKeysState.busy = false;
      if (resp._err) {
        sysKeysState.error = resp._err;
        showToast("L\u1ed7i nh\u1eadp System Key: " + resp._err, "error");
      } else if (resp.data) {
        sysKeysState.error = "";
        sysKeysState.rawDraft = "";
        sysKeysState.preview = null;
        sysKeysState.keys = Array.isArray(resp.data.keys) ? resp.data.keys : sysKeysState.keys;
        sysKeysState.auditLogs = Array.isArray(resp.data.auditLogs) ? resp.data.auditLogs : sysKeysState.auditLogs;
        const hs = resp.data.healthSummary;
        const hsTxt = hs ? (" (Live Check: " + (hs.healthy || 0) + " Healthy \u2022 " + (hs.cooldown || 0) + " Cooldown \u2022 " + (hs.invalid || 0) + " Invalid)") : "";
        showToast("\u0110\u00e3 m\u00e3 h\u00f3a AES-256-GCM & l\u01b0u " + (resp.data.importedCount || 0) + " API Key!" + hsTxt, (hs && hs.invalid > 0 && !hs.healthy) ? "warning" : "success");
      }
      renderAdmin();
    } else if (act === "syskey-test-one") {
      const id = b.getAttribute("data-id");
      if (!id) return;
      sysKeysState.busy = true;
      renderAdmin();
      const resp = await adminSystemKeysFetch("/" + encodeURIComponent(id) + "/test", "POST", {});
      sysKeysState.busy = false;
      if (resp._err) {
        showToast("L\u1ed7i ki\u1ec3m tra Key: " + resp._err, "error");
      } else if (resp.data) {
        sysKeysState.keys = Array.isArray(resp.data.keys) ? resp.data.keys : sysKeysState.keys;
        sysKeysState.auditLogs = Array.isArray(resp.data.auditLogs) ? resp.data.auditLogs : sysKeysState.auditLogs;
        const k = resp.data.key || {};
        showToast("Live Health Check " + (k.maskedKey || "") + ": " + (k.status || "done").toUpperCase() + (k.lastError ? (" (" + k.lastError + ")") : " (OK)"), k.status === "healthy" ? "success" : "warning");
      }
      renderAdmin();
    } else if (act === "test-admin-email") {
      b.disabled = true;
      showToast("\u0110ang g\u1eedi email ki\u1ec3m tra SMTP...", "info");
      try {
        const resp = await fetch("/api/admin/test-email", {
          method: "POST",
          headers: authHeaders(),
          body: "{}",
          cache: "no-store"
        });
        const data = await resp.json().catch(function () { return null; });
        if (resp.ok && data && data.ok) {
          if (data.storageDriver) state.adminStorageDriver = data.storageDriver;
          if (data.emailNotification) {
            state.adminNotificationLogs = (state.adminNotificationLogs || []).concat([data.emailNotification]).slice(-30);
          }
          showToast("✅ \u0110\u00e3 g\u1eedi email test SMTP th\u00e0nh c\u00f4ng t\u1edbi " + (data.emailNotification && data.emailNotification.to ? data.emailNotification.to : "Admin") + "!", "success");
        } else {
          const errMsg = (data && (data.error || (data.emailNotification && data.emailNotification.error))) || ("HTTP " + resp.status);
          showToast("❌ L\u1ed7i g\u1eedi email SMTP: " + errMsg, "error");
        }
      } catch (e) {
        showToast("❌ Kh\u00f4ng th\u1ec3 g\u1ecdi /api/admin/test-email.", "error");
      }
      b.disabled = false;
      renderAdmin();
    } else if (act === "syskey-refresh") {
      await loadAdminSysKeys(true);
    } else if (act === "syskey-test-all") {
      sysKeysState.busy = true;
      renderAdmin();
      const resp = await adminSystemKeysFetch("/test-all", "POST", {});
      sysKeysState.busy = false;
      if (resp._err) {
        sysKeysState.error = resp._err;
        showToast(resp._err, resp._status === 429 ? "warning" : "error");
      } else if (resp.data) {
        sysKeysState.error = "";
        sysKeysState.keys = Array.isArray(resp.data.keys) ? resp.data.keys : sysKeysState.keys;
        sysKeysState.auditLogs = Array.isArray(resp.data.auditLogs) ? resp.data.auditLogs : sysKeysState.auditLogs;
        const sm = resp.data.summary || {};
        showToast("Test All xong: " + (sm.healthy || 0) + " Healthy • " + (sm.cooldown || 0) + " Cooldown • " + (sm.invalid || 0) + " Invalid.", "info");
      }
      renderAdmin();
    } else if (act === "syskey-remove-invalid") {
      showConfirm("X\u00f3a t\u1ea5t c\u1ea3 Key kh\u00f4ng h\u1ee3p l\u1ec7", "X\u00f3a v\u0129nh vi\u1ec5n t\u1ea5t c\u1ea3 Key \u0111ang c\u00f3 tr\u1ea1ng th\u00e1i Invalid kh\u1ecfi System Key Pool?", async function () {
        sysKeysState.busy = true;
        renderAdmin();
        const resp = await adminSystemKeysFetch("/remove-invalid", "POST", {});
        sysKeysState.busy = false;
        if (resp._err) {
          showToast("L\u1ed7i: " + resp._err, "error");
        } else if (resp.data) {
          sysKeysState.keys = Array.isArray(resp.data.keys) ? resp.data.keys : sysKeysState.keys;
          sysKeysState.auditLogs = Array.isArray(resp.data.auditLogs) ? resp.data.auditLogs : sysKeysState.auditLogs;
          showToast("\u0110\u00e3 x\u00f3a " + (resp.data.removedCount || 0) + " Invalid Key.", "info");
        }
        renderAdmin();
      });
    } else if (act === "syskey-delete-all") {
      const cnt = (sysKeysState.keys || []).length;
      if (cnt === 0) { showToast("Kh\u00f4ng c\u00f3 Key H\u1ec7 th\u1ed1ng n\u00e0o trong DB \u0111\u1ec3 x\u00f3a.", "info"); return; }
      if(!(await Features.ensure("converter")))return;
      const openModalFn = window.UETConverter && window.UETConverter.openTypedDeleteAllModal;
      if (typeof openModalFn === "function") {
        openModalFn(cnt, async function () {
          sysKeysState.busy = true;
          renderAdmin();
          const resp = await adminSystemKeysFetch("", "DELETE", { confirm: "XOA" });
          sysKeysState.busy = false;
          if (resp._err) {
            showToast("L\u1ed7i x\u00f3a to\u00e0n b\u1ed9 Key: " + resp._err, "error");
          } else if (resp.data) {
            sysKeysState.keys = [];
            sysKeysState.preview = null;
            sysKeysState.auditLogs = Array.isArray(resp.data.auditLogs) ? resp.data.auditLogs : sysKeysState.auditLogs;
            showToast("\u0110\u00e3 x\u00f3a to\u00e0n b\u1ed9 " + (resp.data.deletedCount || cnt) + " Key H\u1ec7 th\u1ed1ng.", "info");
          }
          renderAdmin();
        });
      }
    } else if (act === "syskey-toggle") {
      const id = b.getAttribute("data-id");
      const curEn = b.getAttribute("data-enabled") === "1";
      if (!id) return;
      sysKeysState.busy = true;
      renderAdmin();
      const resp = await adminSystemKeysFetch("/" + encodeURIComponent(id), "PATCH", { enabled: !curEn });
      sysKeysState.busy = false;
      if (resp._err) {
        showToast("L\u1ed7i: " + resp._err, "error");
      } else if (resp.data) {
        sysKeysState.keys = Array.isArray(resp.data.keys) ? resp.data.keys : sysKeysState.keys;
        sysKeysState.auditLogs = Array.isArray(resp.data.auditLogs) ? resp.data.auditLogs : sysKeysState.auditLogs;
      }
      renderAdmin();
    } else if (act === "syskey-reset") {
      const id = b.getAttribute("data-id");
      if (!id) return;
      sysKeysState.busy = true;
      renderAdmin();
      const resp = await adminSystemKeysFetch("/" + encodeURIComponent(id), "PATCH", { resetStatus: true });
      sysKeysState.busy = false;
      if (resp._err) {
        showToast("L\u1ed7i: " + resp._err, "error");
      } else if (resp.data) {
        sysKeysState.keys = Array.isArray(resp.data.keys) ? resp.data.keys : sysKeysState.keys;
        sysKeysState.auditLogs = Array.isArray(resp.data.auditLogs) ? resp.data.auditLogs : sysKeysState.auditLogs;
        showToast("\u0110\u00e3 \u0111\u1eb7t l\u1ea1i tr\u1ea1ng th\u00e1i Healthy cho Key.", "success");
      }
      renderAdmin();
    } else if (act === "syskey-delete") {
      const id = b.getAttribute("data-id");
      const masked = b.getAttribute("data-masked") || id;
      if (!id) return;
      showConfirm("X\u00f3a System Key", "X\u00f3a v\u0129nh vi\u1ec5n System Key " + masked + "?", async function () {
        sysKeysState.busy = true;
        renderAdmin();
        const resp = await adminSystemKeysFetch("/" + encodeURIComponent(id), "DELETE");
        sysKeysState.busy = false;
        if (resp._err) {
          showToast("L\u1ed7i: " + resp._err, "error");
        } else if (resp.data) {
          sysKeysState.keys = Array.isArray(resp.data.keys) ? resp.data.keys : sysKeysState.keys;
          sysKeysState.auditLogs = Array.isArray(resp.data.auditLogs) ? resp.data.auditLogs : sysKeysState.auditLogs;
          showToast("\u0110\u00e3 x\u00f3a System Key " + masked + ".", "info");
        }
        renderAdmin();
      });
    } else if (act === "export-backup") {
      const rawApis = loadObj(KEYS.userApis);
      const maskedUserApis = {};
      Object.keys(rawApis).forEach(function (em) {
        const it = rawApis[em];
        if (it && typeof it === "object") {
          maskedUserApis[em] = {
            email: it.email || em,
            maskedKey: it.maskedKey || maskApiKeyDisplay(it.apiKey || ""),
            model: it.model || "gemini-2.5-flash",
            updatedAt: it.updatedAt || ""
          };
        }
      });
      const data = {
        exportedAt: new Date().toISOString(),
        registeredUsers: loadObj(KEYS.users),
        subscriptions: loadObj(KEYS.subs),
        userApis: maskedUserApis,
        payment_requests: loadArr(KEYS.payReqs),
        vouchers: getVouchers(),
        paymentConfig: getPayCfg()
      };
      downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), "ai_tutor_backup_" + new Date().toISOString().slice(0, 10) + ".json");
    }
  } catch (err) { showToast("\u0110\u00e3 x\u1ea3y ra l\u1ed7i khi th\u1ef1c hi\u1ec7n thao t\u00e1c qu\u1ea3n tr\u1ecb.", "error"); }
}
function onAdminChange(e) {
  if (!isAdmin() || !e.target) return;
  if (e.target.id === "admStatusFilter") { state.adminStatusFilter = e.target.value; renderAdminRequestsTable(); }
  else if (e.target.id === "admPlanFilter") { state.adminPlanFilter = e.target.value; renderAdminRequestsTable(); }
  else if (e.target.id === "admMemberSort") { state.adminMemberSort = e.target.value; renderAdminMembersTable(); }
}
function onAdminInput(e) {
  if (!e.target) return;
  if (e.target.id === "admQuery") { state.adminQuery = e.target.value; renderAdminRequestsTable(); }
  else if (e.target.id === "admMemberQuery") { state.adminMemberQuery = e.target.value; renderAdminMembersTable(); }
  else if (e.target.id === "sysKeysRawInput") { sysKeysState.rawDraft = e.target.value; }
}

/* ------------------------------ Profile ------------------------------ */
function placeholderAvatar(name) {
  const ch = (String(name || "?").trim().charAt(0) || "?").toUpperCase();
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#5347CD"/><text x="80" y="104" font-size="72" font-family="Arial" font-weight="700" fill="#ffffff" text-anchor="middle">' + esc(ch) + "</text></svg>";
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
function setAvatar(img, url, name) {
  if (!img) return;
  img.onerror = function () { img.onerror = null; img.src = placeholderAvatar(name); };
  img.src = url || placeholderAvatar(name);
}
function getProfile(email) {
  const p = loadObj(KEYS.profiles)[String(email || "").toLowerCase()];
  return p && typeof p === "object" ? p : {};
}
function effectiveUser() {
  const u = state.user;
  if (!u) return null;
  const p = getProfile(u.email);
  return {
    name: String(p.displayName || "").trim() || u.name,
    picture: p.customAvatar || u.picture || "",
    studentId: String(p.studentId || "").trim(),
    className: String(p.className || "").trim(),
    targetGoal: String(p.targetGoal || "").trim()
  };
}
function renderUserChrome() {
  const u = effectiveUser();
  if (!u) return;
  setText("userName", u.name);
  setText("userEmail", state.user.email);
  setText("ddUserName", u.name);
  setText("ddUserEmail", state.user.email);
  setAvatar($("userAvatar"), u.picture, u.name);
  const sb = $("userStudentId");
  if (sb) { sb.textContent = u.studentId ? "MSSV " + u.studentId : ""; sb.classList.toggle("hidden", !u.studentId); }
  renderGreeting();
}
function renderGreeting() {
  const el = $("greetingCard");
  const u = effectiveUser();
  if (!el || !u) return;
  let meta = "";
  if (u.studentId) meta += '<span class="badge">MSSV: ' + esc(u.studentId) + "</span>";
  if (u.className) meta += '<span class="badge">L\u1edbp/Khoa: ' + esc(u.className) + "</span>";
  if (u.targetGoal) meta += '<span class="badge badge-ok">' + esc(u.targetGoal) + "</span>";
  if (!meta) meta = '<span class="muted">H\u00e3y c\u1eadp nh\u1eadt h\u1ed3 s\u01a1 \u0111\u1ec3 c\u00e1 nh\u00e2n h\u00f3a tr\u1ea3i nghi\u1ec7m h\u1ecdc t\u1eadp.</span>';
  el.innerHTML = '<img class="avatar avatar-lg" id="greetAvatar" alt="\u1ea2nh \u0111\u1ea1i di\u1ec7n"><div class="greet-text"><h2>Xin ch\u00e0o, ' + esc(u.name) + '</h2><div class="greet-meta">' + meta +
    '</div></div><button type="button" class="btn btn-outline btn-sm" data-action="edit-profile">S\u1eeda h\u1ed3 s\u01a1</button>';
  setAvatar($("greetAvatar"), u.picture, u.name);
}
function profVal(id) { const el = $(id); return el ? el.value : ""; }
function updateProfPreview() {
  if (!state.user || !state.profDraft) return;
  const name = profVal("profName").trim() || state.user.name;
  setAvatar($("profAvatarPreview"), state.profDraft.customAvatar || state.user.picture, name);
}
function openProfile() {
  if (!state.user) return;
  const p = getProfile(state.user.email);
  state.profDraft = { customAvatar: p.customAvatar || "" };
  const set = function (id, v) { const el = $(id); if (el) el.value = v; };
  set("profName", String(p.displayName || "").trim() || state.user.name);
  set("profStudentId", p.studentId || "");
  set("profClass", p.className || "");
  set("profTarget", p.targetGoal || "");
  set("profAvatarUrl", /^https?:\/\//i.test(state.profDraft.customAvatar) ? state.profDraft.customAvatar : "");
  const f = $("profAvatarFile"); if (f) f.value = "";
  updateProfPreview();
  openModal("profileModal");
}
function applyAvatarUrl() {
  if (!state.profDraft) return;
  const v = profVal("profAvatarUrl").trim();
  if (!/^https?:\/\/\S+$/i.test(v)) { showToast("Vui l\u00f2ng nh\u1eadp \u0111\u01b0\u1eddng d\u1eabn \u1ea3nh h\u1ee3p l\u1ec7.", "warning"); return; }
  const im = new Image();
  im.onload = function () { state.profDraft.customAvatar = v; updateProfPreview(); };
  im.onerror = function () { showToast("Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c \u1ea3nh t\u1eeb \u0111\u01b0\u1eddng d\u1eabn n\u00e0y.", "error"); };
  im.src = v;
}
function onAvatarFile(e) {
  const f = e.target && e.target.files ? e.target.files[0] : null;
  if (!f || !state.profDraft) return;
  if (!/^image\//.test(f.type)) { showToast("Vui l\u00f2ng ch\u1ecdn m\u1ed9t file \u1ea3nh.", "warning"); return; }
  const reader = new FileReader();
  reader.onload = function (ev) {
    const im = new Image();
    im.onload = function () {
      try {
        const c = document.createElement("canvas");
        c.width = 160; c.height = 160;
        const ctx = c.getContext("2d");
        const side = Math.min(im.width, im.height);
        ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 160, 160);
        ctx.drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, 160, 160);
        state.profDraft.customAvatar = c.toDataURL("image/jpeg", 0.8);
        updateProfPreview();
      } catch (err) { showToast("Kh\u00f4ng th\u1ec3 x\u1eed l\u00fd \u1ea3nh \u0111\u00e3 ch\u1ecdn.", "error"); }
    };
    im.src = ev.target.result;
  };
  reader.readAsDataURL(f);
}
function resetAvatar() {
  if (!state.profDraft) return;
  state.profDraft.customAvatar = "";
  const u = $("profAvatarUrl"); if (u) u.value = "";
  const f = $("profAvatarFile"); if (f) f.value = "";
  updateProfPreview();
  showToast("\u0110\u00e3 kh\u00f4i ph\u1ee5c \u1ea3nh Google g\u1ed1c (nh\u1ea5n L\u01b0u \u0111\u1ec3 \u00e1p d\u1ee5ng).", "info");
}
function renderProfilePage() {
  const root = $("profilePageRoot");
  if (!root || !state.user) return;
  const u = effectiveUser();
  const tier = currentTier();
  const info = isAdmin() ? TIERS.diamond : (TIERS[tier] || TIERS.none);
  const sub = getActiveSub(state.user.email);
  const assignedApi = getActiveUserAssignedApi();
  const curLang = getLang();
  const badgeText = isAdmin() ? "👑 Admin (Diamond)" : (info.icon + " " + info.name);
  const expText = isAdmin() ? "To\u00e0n quy\u1ec1n kh\u00f4ng gi\u1edbi h\u1ea1n" : (sub && tier !== "unranked" ? ("H\u1ebft h\u1ea1n: " + fmtDate(sub.expires)) : (tier === "unranked" ? "Mi\u1ec5n ph\u00ed 0\u0111/n\u0103m" : "Ch\u01b0a \u0111\u0103ng k\u00fd g\u00f3i"));

  root.innerHTML =
    '<div class="api-wrap">' +
      '<section class="panel">' +
        '<div class="panel-head"><div><h2>👤 H\u1ed3 s\u01a1 c\u00e1 nh\u00e2n</h2><p class="muted" style="margin:0;font-size:.84rem">' + esc(state.user.email) + '</p></div>' +
        '<span class="tier-badge ' + (isAdmin() ? "rank-diamond" : info.cls) + '">' + esc(badgeText) + '</span></div>' +
        '<div class="avatar-edit" style="margin:12px 0 16px">' +
          '<img id="profPageAvatar" class="avatar avatar-xl" alt="\u1ea2nh \u0111\u1ea1i di\u1ec7n" referrerpolicy="no-referrer">' +
          '<div class="avatar-tools">' +
            '<div><strong>' + esc(u.name) + '</strong></div>' +
            '<div class="muted" style="font-size:.82rem">' + esc(expText) + '</div>' +
            '<div class="deck-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" id="profPageOpenEdit">✏️ Ch\u1ec9nh s\u1eeda h\u1ed3 s\u01a1 &amp; \u1ea2nh \u0111\u1ea1i di\u1ec7n</button>' +
              '<button type="button" class="btn btn-outline btn-sm" id="profPageGoPricing">🏆 G\u00f3i n\u00e2ng c\u1ea5p</button>' +
              '<button type="button" class="btn btn-outline btn-sm" id="profPageGoBackup">☁️ Sao l\u01b0u d\u1eef li\u1ec7u</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<dl class="pay-info">' +
          '<dt>T\u00ean hi\u1ec3n th\u1ecb</dt><dd>' + esc(u.name) + '</dd>' +
          '<dt>Email Google</dt><dd>' + esc(state.user.email) + '</dd>' +
          '<dt>API AI</dt><dd>' + ((window.UETConverter && typeof window.UETConverter.hasPersonalKeys === "function" && window.UETConverter.hasPersonalKeys()) ? '<span class="badge badge-ok">\u0110ang d\u00f9ng Key c\u00e1 nh\u00e2n</span>' : '<span class="badge">🌐 System Default Pool (Mi\u1ec5n ph\u00ed)</span>') + '</dd>' +
          '<dt>M\u00e3 sinh vi\u00ean</dt><dd>' + esc(u.studentId || "Ch\u01b0a c\u1eadp nh\u1eadt") + '</dd>' +
          '<dt>L\u1edbp / Khoa</dt><dd>' + esc(u.className || "Ch\u01b0a c\u1eadp nh\u1eadt") + '</dd>' +
          '<dt>M\u1ee5c ti\u00eau h\u1ecdc t\u1eadp</dt><dd>' + esc(u.targetGoal || "Ch\u01b0a c\u1eadp nh\u1eadt") + '</dd>' +
        '</dl>' +
        '<div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border)">' +
          '<div class="panel-head" style="margin-bottom:8px"><div><h3 style="margin:0;font-size:1rem">Ng\u00f4n ng\u1eef giao di\u1ec7n</h3><p class="muted" style="margin:2px 0 0;font-size:.8rem">Chuy\u1ec3n \u0111\u1ed5i qua l\u1ea1i gi\u1eefa Ti\u1ebfng Vi\u1ec7t, Ti\u1ebfng Anh v\u00e0 Ti\u1ebfng Nh\u1eadt (gi\u1eef nguy\u00ean ph\u00f4ng ch\u1eef).</p></div></div>' +
          '<div class="seg" role="group" aria-label="Ch\u1ecdn ng\u00f4n ng\u1eef">' +
            '<button type="button" class="seg-btn' + (curLang === "vi" ? " active" : "") + '" data-lang="vi">VI</button>' +
            '<button type="button" class="seg-btn' + (curLang === "en" ? " active" : "") + '" data-lang="en">EN</button>' +
            '<button type="button" class="seg-btn' + (curLang === "ja" ? " active" : "") + '" data-lang="ja">JA</button>' +
          '</div>' +
        '</div>' +
      '</section>' +
    '</div>';
  setAvatar($("profPageAvatar"), u.picture, u.name);
  on("profPageOpenEdit", "click", openProfile);
  on("profPageGoPricing", "click", function () { navigateTo("/pricing"); });
  on("profPageGoBackup", "click", function () { navigateTo("/backup"); });
  applyI18n(root);
}

function saveProfile() {
  if (!state.user || !state.profDraft) return;
  const email = state.user.email.toLowerCase();
  const profiles = loadObj(KEYS.profiles);
  profiles[email] = {
    displayName: profVal("profName").trim().slice(0, 80),
    studentId: profVal("profStudentId").trim().slice(0, 30),
    className: profVal("profClass").trim().slice(0, 60),
    targetGoal: profVal("profTarget").trim().slice(0, 120),
    customAvatar: state.profDraft.customAvatar || ""
  };
  if (!saveJSON(KEYS.profiles, profiles)) return;
  closeModal("profileModal");
  renderUserChrome();
  if (state.tab === "profile") renderProfilePage();
  showToast("\u0110\u00e3 l\u01b0u h\u1ed3 s\u01a1 c\u1ee7a b\u1ea1n.", "success");
}
function copyText(text, label) {
  const msg = "\u0110\u00e3 sao ch\u00e9p " + (label || "n\u1ed9i dung") + ".";
  const fallback = function () {
    try {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      showToast(ok ? msg : "Kh\u00f4ng th\u1ec3 sao ch\u00e9p.", ok ? "success" : "warning");
    } catch (e) { showToast("Kh\u00f4ng th\u1ec3 sao ch\u00e9p.", "warning"); }
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { showToast(msg, "success"); }, fallback);
    else fallback();
  } catch (e) { fallback(); }
}

/* ------------------------------ Settings & Keyboard ------------------------------ */
function applyTheme(theme) {
  const t = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", t);
  const b = $("themeBtn");
  if (b) {
    if (window.UETCore && typeof window.UETCore.icon === "function") {
      b.innerHTML = window.UETCore.icon(t === "dark" ? "sun" : "moon", { size: 17 });
    } else {
      b.textContent = t === "dark" ? "Sáng" : "Tối";
    }
    b.setAttribute("aria-label", t === "dark" ? "Chuyển sang chế độ Sáng" : "Chuyển sang chế độ Tối");
  }
}
function applyFont(px) {
  const v = clamp(Number(px) || FONT_DEFAULT, FONT_MIN, FONT_MAX);
  document.documentElement.style.setProperty("--q-font", v + "px");
  setText("fontLabel", v + "px");
  const d = $("fontDecBtn"); if (d) d.disabled = v <= FONT_MIN;
  const i = $("fontIncBtn"); if (i) i.disabled = v >= FONT_MAX;
  return v;
}
function currentFont() {
  const v = parseInt(loadJSON(KEYS.font, FONT_DEFAULT), 10);
  return clamp(Number.isFinite(v) ? v : FONT_DEFAULT, FONT_MIN, FONT_MAX);
}

function onKeyDown(e) {
  if (e.repeat || e.isComposing || e.keyCode===229 || e.shiftKey || e.target.isContentEditable) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const ae = document.activeElement;
  const tag = ae && ae.tagName ? ae.tagName.toUpperCase() : "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (anyModalOpen()) {
    if (e.key === "Escape") {
      ["confirmModal", "rejectModal", "receiptModal", "configModal", "importModal", "checkoutModal", "profileModal"].forEach(function (id) {
        const el = $(id);
        if (el && !el.classList.contains("hidden") && !(id === "checkoutModal" && state.checkout && state.checkout.busy)) closeModal(id);
      });
    }
    return;
  }
  if (!state.user) return;
  if (state.tab === "studio" && window.UETStudio && typeof window.UETStudio.onKeyDown === "function") {
    if (window.UETStudio.onKeyDown(e)) return;
  }
  if (state.tab === "study" && state.session) {
    const k = e.key;
    if (/^[1-5]$/.test(k)) { e.preventDefault(); selectOption(Number(k) - 1); }
    else if (/^[a-eA-E]$/.test(k)) { e.preventDefault(); selectOption("ABCDE".indexOf(k.toUpperCase())); }
    else if (k === "Enter" || k === "ArrowRight") { e.preventDefault(); handleEnterKey(); }
    else if (k === "ArrowLeft") { e.preventDefault(); prevQuestion(); }
    else if (k === "f" || k === "F") { e.preventDefault(); toggleFlag(); }
  } else if (state.tab === "flash" && state.flash) {
    if (e.key === " " || e.key === "Spacebar") { e.preventDefault(); if (tag === "BUTTON" && ae.blur) ae.blur(); flashFlip(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); flashMove(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); flashMove(-1); }
  }
}

/* ------------------------------ Multi-Language Engine (VI / EN / JA - Zero Font Change) ------------------------------ */
let I18N_MAP=Object.create(null), I18N_PATTERNS=[], languageRequest;
function loadLanguages(){
  if(languageRequest)return languageRequest;
  languageRequest=Features.load("languages").then(()=>{
    ({I18N_MAP,I18N_PATTERNS}=window.tutorTranslations);
  }).catch(()=>{
    languageRequest=null;
    showToast("Chưa tải được ngôn ngữ. Vui lòng thử lại.","error");
  });
  return languageRequest;
}
function getLang() {
  try {
    const v = localStorage.getItem(KEYS.lang) || "vi";
    return (v === "en" || v === "ja" || v === "vi") ? v : "vi";
  } catch (e) { return "vi"; }
}

function translateString(viStr, lang) {
  if (!viStr || lang === "vi") return viStr;
  const trimmed = String(viStr).replace(/\s+/g, " ").trim();
  if (!trimmed) return viStr;
  const hit = I18N_MAP[trimmed] || I18N_MAP[String(viStr).trim()];
  if (hit && hit[lang]) {
    const lead = String(viStr).match(/^\s*/)[0];
    const trail = String(viStr).match(/\s*$/)[0];
    return lead + hit[lang] + trail;
  }
  for (let i = 0; i < I18N_PATTERNS.length; i++) {
    const p = I18N_PATTERNS[i];
    const m = trimmed.match(p.re);
    if (m && typeof p[lang] === "function") {
      const lead = String(viStr).match(/^\s*/)[0];
      const trail = String(viStr).match(/\s*$/)[0];
      return lead + p[lang](m) + trail;
    }
  }
  return viStr;
}

let __i18nApplying = false;
let __i18nObserver = null;

function applyI18n(root) {
  if (typeof document === "undefined" || __i18nApplying) return;
  __i18nApplying = true;
  try {
    const lang = getLang();
    if (document.documentElement) document.documentElement.setAttribute("lang", lang);
    const container = root || document.body;
    if (!container || typeof document.createTreeWalker !== "function") return;

    // 1. Walk text nodes (including inside <option>, <button>, <th>, <td>, <label>, etc.) without touching font-family or KaTeX math
    const walker = document.createTreeWalker(container, 4 /* NodeFilter.SHOW_TEXT */, null, false);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      const tag = parent.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "CODE" || tag === "TEXTAREA") continue;
      if (parent.closest && parent.closest(".katex,.rich-text,[translate=no],.opt-text,#qText")) continue;
      const curVal = node.nodeValue || "";
      if (!curVal.trim()) continue;
      if (typeof node.__viText !== "string" || node.__lastTranslated !== curVal) {
        if (node.__lastTranslated !== curVal) node.__viText = curVal;
      }
      const baseVi = typeof node.__viText === "string" ? node.__viText : curVal;
      const nextVal = lang === "vi" ? baseVi : translateString(baseVi, lang);
      if (nextVal !== curVal) {
        node.__lastTranslated = nextVal;
        node.nodeValue = nextVal;
      }
    }

    // 2. Translate attributes: placeholder, title, aria-label, label (on optgroup)
    if (typeof container.querySelectorAll === "function") {
      const attrs = ["placeholder", "title", "aria-label", "label"];
      for (let a = 0; a < attrs.length; a++) {
        const attr = attrs[a];
        const propVi = "__vi_" + attr;
        const propLast = "__last_" + attr;
        const els = container.querySelectorAll("[" + attr + "]");
        for (let i = 0; i < els.length; i++) {
          const el = els[i];
          const curVal = el.getAttribute(attr) || "";
          if (!curVal.trim()) continue;
          if (!el[propVi] || el[propLast] !== curVal) {
            if (el[propLast] !== curVal) el[propVi] = curVal;
          }
          const nextVal = lang === "vi" ? el[propVi] : translateString(el[propVi], lang);
          if (nextVal && nextVal !== curVal) {
            el[propLast] = nextVal;
            el.setAttribute(attr, nextVal);
          }
        }
      }
    }

    // 3. Translate document.title
    if (document.title) {
      if (!document.__viTitle || document.__lastTitle !== document.title) {
        if (document.__lastTitle !== document.title) document.__viTitle = document.title;
      }
      const nextTitle = lang === "vi" ? document.__viTitle : translateString(document.__viTitle, lang);
      if (nextTitle && nextTitle !== document.title) {
        document.__lastTitle = nextTitle;
        document.title = nextTitle;
      }
    }

    // 4. Attach automatic MutationObserver once on document.body (batched per rAF & scoped to addedNodes only)
    if (!__i18nObserver && document.body && typeof MutationObserver === "function") {
      const __pendingI18nNodes = new Set();
      let __i18nRaf = 0;
      const schedule = function () {
        if (__i18nRaf) return;
        const runner = function () {
          __i18nRaf = 0;
          if (__i18nApplying || getLang() === "vi") { __pendingI18nNodes.clear(); return; }
          const batch = Array.from(__pendingI18nNodes);
          __pendingI18nNodes.clear();
          for (let k = 0; k < batch.length; k++) {
            const node = batch[k];
            if (node && node.isConnected) applyI18n(node);
          }
        };
        if (typeof requestAnimationFrame === "function") __i18nRaf = requestAnimationFrame(runner);
        else __i18nRaf = setTimeout(runner, 16);
      };
      __i18nObserver = new MutationObserver(function (mutations) {
        if (__i18nApplying || getLang() === "vi") return;
        let added = false;
        for (let i = 0; i < mutations.length; i++) {
          const list = mutations[i].addedNodes;
          if (!list || !list.length) continue;
          for (let j = 0; j < list.length; j++) {
            const n = list[j];
            if (n && n.nodeType === 1) { __pendingI18nNodes.add(n); added = true; }
            else if (n && n.nodeType === 3 && n.parentElement) { __pendingI18nNodes.add(n.parentElement); added = true; }
          }
        }
        if (added) schedule();
      });
      __i18nObserver.observe(document.body, { childList: true, subtree: true });
    }
  } finally {
    __i18nApplying = false;
  }
}

let langChange=0;
async function setLang(lang) {
  const token=++langChange;
  if(lang==="ja" || lang==="en"){
    await loadLanguages();
    if(token!==langChange || !window.tutorTranslations)return;
  }
  const next = (lang === "en" || lang === "ja" || lang === "vi") ? lang : "vi";
  try { localStorage.setItem(KEYS.lang, next); } catch (e) { /* */ }
  if (document.documentElement) document.documentElement.setAttribute("lang", next);
  updateChrome();
  renderTab();
  applyI18n(document.body);
  const msg = next === "en"
    ? "Switched interface language to English."
    : (next === "ja" ? "表示言語を日本語に切り替えました。" : "\u0110\u00e3 chuy\u1ec3n ng\u00f4n ng\u1eef giao di\u1ec7n sang Ti\u1ebfng Vi\u1ec7t.");
  showToast(msg, "info");
}

/* ------------------------------ Shared Namespace ------------------------------ */
/* ======================== VIETNAM CURRICULUM TAXONOMY (LỚP 1–12 & ĐẠI HỌC) ======================== */
const CURRICULUM_CATALOG = (function () {
  const G12_PRI_12 = ["Tiếng Việt", "Toán", "Tiếng Anh", "Tự nhiên và Xã hội", "Đạo đức", "Âm nhạc", "Mỹ thuật", "Giáo dục thể chất", "Hoạt động trải nghiệm"];
  const G3_PRI = ["Tiếng Việt", "Toán", "Tiếng Anh", "Tự nhiên và Xã hội", "Tin học", "Công nghệ", "Đạo đức", "Âm nhạc", "Mỹ thuật", "Giáo dục thể chất", "Hoạt động trải nghiệm"];
  const G45_PRI = ["Tiếng Việt", "Toán", "Tiếng Anh", "Khoa học", "Lịch sử và Địa lí", "Tin học", "Công nghệ", "Đạo đức", "Âm nhạc", "Mỹ thuật", "Giáo dục thể chất", "Hoạt động trải nghiệm"];
  const THCS = ["Ngữ văn", "Toán", "Tiếng Anh", "Khoa học tự nhiên", "Lịch sử và Địa lí", "Tin học", "Công nghệ", "Giáo dục công dân", "Âm nhạc", "Mỹ thuật", "Giáo dục thể chất", "Hoạt động trải nghiệm – Hướng nghiệp"];
  const THPT = ["Ngữ văn", "Toán", "Tiếng Anh", "Vật lí", "Hóa học", "Sinh học", "Lịch sử", "Địa lí", "Giáo dục kinh tế và pháp luật", "Tin học", "Công nghệ", "Giáo dục quốc phòng và an ninh", "Âm nhạc", "Mỹ thuật", "Giáo dục thể chất", "Hoạt động trải nghiệm – Hướng nghiệp"];

  const grades = [
    { id: "grade_1",  label: "Lớp 1",   group: "Tiểu học", subjects: G12_PRI_12 },
    { id: "grade_2",  label: "Lớp 2",   group: "Tiểu học", subjects: G12_PRI_12 },
    { id: "grade_3",  label: "Lớp 3",   group: "Tiểu học", subjects: G3_PRI },
    { id: "grade_4",  label: "Lớp 4",   group: "Tiểu học", subjects: G45_PRI },
    { id: "grade_5",  label: "Lớp 5",   group: "Tiểu học", subjects: G45_PRI },
    { id: "grade_6",  label: "Lớp 6",   group: "THCS",     subjects: THCS },
    { id: "grade_7",  label: "Lớp 7",   group: "THCS",     subjects: THCS },
    { id: "grade_8",  label: "Lớp 8",   group: "THCS",     subjects: THCS },
    { id: "grade_9",  label: "Lớp 9",   group: "THCS",     subjects: THCS },
    { id: "grade_10", label: "Lớp 10",  group: "THPT",     subjects: THPT },
    { id: "grade_11", label: "Lớp 11",  group: "THPT",     subjects: THPT },
    { id: "grade_12", label: "Lớp 12",  group: "THPT",     subjects: THPT },
    { id: "university", label: "Đại học", group: "Đại học", subjects: [] }
  ];

  const gradeMap = {};
  grades.forEach(function (g) { gradeMap[g.id] = g; });

  function loadCustomSubjectsMap() {
    const raw = loadObj(KEYS.customSubjects);
    return (raw && typeof raw === "object") ? raw : {};
  }

  function saveCustomSubject(gradeId, subjectName) {
    const gId = gradeMap[gradeId] ? gradeId : "university";
    const name = String(subjectName || "").trim();
    if (!name || name === "Tổng hợp" || name === "Chưa phân loại") return name;
    const std = gradeMap[gId] ? gradeMap[gId].subjects : [];
    const existsStd = std.some(function (s) { return s.toLowerCase() === name.toLowerCase(); });
    if (existsStd) return std.find(function (s) { return s.toLowerCase() === name.toLowerCase(); });
    const map = loadCustomSubjectsMap();
    const list = Array.isArray(map[gId]) ? map[gId].slice() : [];
    if (!list.some(function (s) { return s.toLowerCase() === name.toLowerCase(); })) {
      list.push(name);
      map[gId] = list;
      saveJSON(KEYS.customSubjects, map);
    }
    return name;
  }

  function getSubjectsForGrade(gradeId) {
    const g = gradeMap[gradeId];
    const std = g ? g.subjects.slice() : [];
    const map = loadCustomSubjectsMap();
    const custom = Array.isArray(map[gradeId]) ? map[gradeId] : [];
    const seen = new Set(std.map(function (s) { return s.toLowerCase(); }));
    custom.forEach(function (c) {
      const t = String(c || "").trim();
      if (t && !seen.has(t.toLowerCase())) {
        seen.add(t.toLowerCase());
        std.push(t);
      }
    });
    return std;
  }

  function getGradeLabel(gradeId) {
    if (!gradeId || gradeId === "unclassified") return "Chưa phân loại";
    return gradeMap[gradeId] ? gradeMap[gradeId].label : String(gradeId);
  }

  function detectTaxonomy(item) {
    if (!item || typeof item !== "object") {
      return { gradeLevel: "unclassified", gradeLabel: "Chưa phân loại", subject: "", isInferred: true };
    }
    const explicitGrade = String(item.gradeLevel || "").trim();
    const explicitSubj = String(item.subject || "").trim();
    if (explicitGrade && (gradeMap[explicitGrade] || explicitGrade === "unclassified")) {
      const subj = explicitSubj || (item.tag && item.tag !== "Tổng hợp" ? String(item.tag).trim() : "");
      return { gradeLevel: explicitGrade, gradeLabel: getGradeLabel(explicitGrade), subject: subj, isInferred: false };
    }

    const haystack = (String(item.title || "") + " " + String(item.tag || "") + " " + explicitSubj).trim();
    const lower = haystack.toLowerCase();
    let inferredGrade = "unclassified";

    // Detect "Lớp 1" .. "Lớp 12", "Tiếng Anh 6", "Toán 12", "Grade 8"
    const mGrade = haystack.match(/(?:lớp|lop|grade)\s*(1[0-2]|[1-9])\b/i)
      || haystack.match(/(?:toán|tiếng anh|tiếng việt|ngữ văn|vật lí|vật lý|hóa học|hóa|sinh học|lịch sử|địa lí|địa lý|tin học|khtn|khoa học)\s*(1[0-2]|[1-9])\b/i);
    if (mGrade) {
      inferredGrade = "grade_" + mGrade[1];
    } else if (/(đại học|giải tích|kinh tế chính trị|mác|lê-nin|triết học|xác suất thống kê|kĩ thuật robot|kỹ thuật điện|uet|đhqghn|n[1-5]\b|ielts|toeic)/i.test(lower)) {
      inferredGrade = "university";
    }

    let inferredSubj = explicitSubj || (item.tag && item.tag !== "Tổng hợp" ? String(item.tag).trim() : "");
    if (!inferredSubj) {
      const candidates = inferredGrade !== "unclassified" ? getSubjectsForGrade(inferredGrade) : THPT.concat(["Tiếng Việt", "Khoa học tự nhiên", "Khoa học"]);
      for (let i = 0; i < candidates.length; i++) {
        if (lower.indexOf(candidates[i].toLowerCase()) !== -1) {
          inferredSubj = candidates[i];
          break;
        }
      }
      if (!inferredSubj) {
        if (/vật lý/i.test(lower)) inferredSubj = "Vật lí";
        else if (/địa lý/i.test(lower)) inferredSubj = "Địa lí";
        else if (/kinh tế chính trị/i.test(lower)) inferredSubj = "Kinh tế chính trị";
        else if (/giải tích/i.test(lower)) inferredSubj = "Giải tích";
      }
    }

    return {
      gradeLevel: inferredGrade,
      gradeLabel: getGradeLabel(inferredGrade),
      subject: inferredSubj,
      isInferred: true
    };
  }

  function renderGradeOptionsHtml(selectedGradeId, includeUnclassified) {
    const sel = String(selectedGradeId || "");
    let html = "";
    if (includeUnclassified !== false) {
      html += '<option value="unclassified"' + (!sel || sel === "unclassified" ? " selected" : "") + '>Chưa phân loại</option>';
    }
    const groups = ["Tiểu học", "THCS", "THPT", "Đại học"];
    groups.forEach(function (grp) {
      const list = grades.filter(function (g) { return g.group === grp; });
      html += '<optgroup label="' + esc(grp) + '">' +
        list.map(function (g) {
          return '<option value="' + esc(g.id) + '"' + (sel === g.id ? " selected" : "") + '>' + esc(g.label) + '</option>';
        }).join("") +
      '</optgroup>';
    });
    return html;
  }

  function renderSubjectOptionsHtml(gradeId, selectedSubject) {
    const subjects = getSubjectsForGrade(gradeId);
    const sel = String(selectedSubject || "").trim();
    let hasSel = false;
    let html = '<option value="">-- Chọn môn học --</option>';
    subjects.forEach(function (s) {
      const isMatch = sel && s.toLowerCase() === sel.toLowerCase();
      if (isMatch) hasSel = true;
      html += '<option value="' + esc(s) + '"' + (isMatch ? " selected" : "") + '>' + esc(s) + '</option>';
    });
    if (sel && !hasSel) {
      html += '<option value="' + esc(sel) + '" selected>' + esc(sel) + '</option>';
    }
    html += '<option value="__custom__">+ Thêm môn mới...</option>';
    return html;
  }

  return {
    grades: grades,
    gradeMap: gradeMap,
    getSubjectsForGrade: getSubjectsForGrade,
    saveCustomSubject: saveCustomSubject,
    getGradeLabel: getGradeLabel,
    detectTaxonomy: detectTaxonomy,
    renderGradeOptionsHtml: renderGradeOptionsHtml,
    renderSubjectOptionsHtml: renderSubjectOptionsHtml
  };
})();

window.UET = {
  CURRICULUM: CURRICULUM_CATALOG,
  migrateLegacyQuizzes: migrateLegacyQuizzes,
  getInitialLmsParams: function () { return Object.assign({}, INITIAL_LMS_PARAMS, { consumed: initialLmsConsumed }); },
  state: state, getSessionStamp: getSessionStamp, isSameSession: isSameSession, refreshUserSession: refreshUserSession, normalizeAuthEmail: normalizeAuthEmail, KEYS: KEYS, XLSX_HEADERS: XLSX_HEADERS, LETTERS: LETTERS, TIERS: TIERS, TIER_ORDER: TIER_ORDER,
  $: $, esc: esc, safeImageUrl: safeImageUrl, renderRich: renderRich, setText: setText, setHTML: setHTML, toggleEl: toggleEl, on: on, clamp: clamp,
  icon: function (n, o) { return (window.UETCore && window.UETCore.icon) ? window.UETCore.icon(n, o) : ""; },
  fmtMoney: fmtMoney, fmtDate: fmtDate, fmtDateTime: fmtDateTime,
  storageKey, loadJSON: loadJSON, loadObj: loadObj, loadArr: loadArr, saveJSON: saveJSON, removeKey: removeKey,
  showToast: showToast, showConfirm: showConfirm, openModal: openModal, closeModal: closeModal,
  shuffleArray: shuffleArray, downloadBlob: downloadBlob, fileSafe: fileSafe, copyText: copyText,
  isAdmin: isAdmin, isAdminUser: isAdminUser, currentTier: currentTier, tierRank: tierRank, effectiveLimits: effectiveLimits,
  can: can, requireFeature: requireFeature, promptUpgrade: promptUpgrade,
  getAssignedApiForUser: getActiveUserAssignedApi, getAssignedApiForEmail: getAssignedApiForEmail,
  getAuthToken: function () { return (state && state.user && state.user.credential) ? String(state.user.credential) : ""; },
  getLang: getLang, setLang: setLang, applyI18n: applyI18n, translateString: translateString,
  getDecks: function () { return state.decks; }, getUserDecks: getUserDecks, getDeck: getDeck,
  normalizeQuestion: normalizeQuestion, parseWorkbookRows: parseWorkbookRows, addOrMergeDeck: addOrMergeDeck,
  downloadTemplate: downloadTemplate, showTab: showTab, navigateTo: navigateTo, syncHistory: syncHistory, renderTab: renderTab, updateChrome: updateChrome,
  describeSessions: describeSessions,
  rebuildAndRefresh: function () { rebuildDecks(); renderTab(); },
  enterGuestShareMode: enterGuestShareMode,
  saveExamHistory: function (entry) {
    const hist = loadArr(KEYS.history);
    if(entry.attemptId && hist.some(x=>x?.attemptId===entry.attemptId))return null;
    hist.push(entry);
    return saveJSON(KEYS.history, hist);
  },
  recordMistake: function (deckId, q) {
    const mk = loadObj(KEYS.mistakes);
    mk[deckId + "_" + q.id] = { deckId: deckId, question: q, streak: 0 };
    saveJSON(KEYS.mistakes, mk);
    updateChrome();
  },
  recordStats: function (deckId, attempts, correct) {
    const st = getStats();
    st.attempts += attempts;
    st.correct += correct;
    if (deckId) st.decks[deckId] = true;
    saveJSON(KEYS.stats, st);
  }
};

/* ------------------------------ Init ------------------------------ */
function init() {
  applyTheme(loadJSON(KEYS.theme, "light"));
  applyFont(currentFont());
  ensurePayCfg();
  document.addEventListener("error", function (ev) {
    const t = ev.target;
    if (t && t.tagName === "IMG" && t.getAttribute("data-hide-on-error")) {
      t.style.display = "none";
    }
  }, true);

  on("themeBtn", "click", function () {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next); saveJSON(KEYS.theme, next);
  });
  try {
    if (localStorage.getItem("ai_tutor_sidebar_collapsed") === "1") {
      document.body.classList.add("sidebar-collapsed");
    }
  } catch (e) { /* */ }
  on("sidebarCollapseBtn", "click", function () {
    const collapsed = document.body.classList.toggle("sidebar-collapsed");
    try { localStorage.setItem("ai_tutor_sidebar_collapsed", collapsed ? "1" : "0"); } catch (e) { /* */ }
  });
  document.querySelectorAll("[data-side-nav]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const target = btn.getAttribute("data-side-nav");
      if (target) showTab(target);
    });
  });
  on("fontDecBtn", "click", function () { saveJSON(KEYS.font, applyFont(currentFont() - 1)); });
  on("fontIncBtn", "click", function () { saveJSON(KEYS.font, applyFont(currentFont() + 1)); });
  on("userMenuBtn", "click", function (e) {
    e.stopPropagation();
    updateChrome();
    const dd = $("userDropdown");
    if (!dd) return;
    const open = dd.classList.contains("hidden");
    dd.classList.toggle("hidden", !open);
    const b = $("userMenuBtn"); if (b) b.setAttribute("aria-expanded", open ? "true" : "false");
  });
  on("brandHomeBtn", "click", function () { if (state.user) navigateTo("/"); });
  on("userDropdown", "click", function (e) {
    const lb = e.target.closest ? e.target.closest("[data-lang]") : null;
    if (lb) { e.stopPropagation(); setLang(lb.getAttribute("data-lang")); return; }
    const b = e.target.closest ? e.target.closest("[data-dd]") : null;
    if (!b) return;
    const act = b.getAttribute("data-dd");
    closeDropdown();
    if (act === "logout") logout();
    else showTab(act);
  });
  document.addEventListener("click", function (e) {
    const lb = e.target.closest ? e.target.closest("[data-lang]") : null;
    if (lb) { setLang(lb.getAttribute("data-lang")); }
    const wrap = $("userChip");
    if (wrap && !wrap.contains(e.target)) closeDropdown();
  });
  on("hamburgerBtn", "click", function () {
    const d = $("mobileDrawer");
    const open = d && d.classList.contains("hidden");
    toggleEl("mobileDrawer", !!open);
    toggleEl("drawerBackdrop", !!open);
    const b = $("hamburgerBtn"); if (b) b.setAttribute("aria-expanded", open ? "true" : "false");
  });
  on("drawerCloseBtn", "click", closeDrawer);
  on("drawerBackdrop", "click", closeDrawer);
  on("drawerNav", "click", function (e) {
    const lb = e.target.closest ? e.target.closest("[data-lang]") : null;
    if (lb) { e.stopPropagation(); setLang(lb.getAttribute("data-lang")); return; }
    const b = e.target.closest ? e.target.closest("[data-tab]") : null;
    if (b) showTab(b.getAttribute("data-tab"));
  });
  on("dashJoinBtn", "click", function () {
    const code = ($("dashJoinCode") ? $("dashJoinCode").value : "").trim();
    if (window.UETCloud) window.UETCloud.resolveAndOpenShare(code);
  });
  on("loginJoinBtn", "click", function () {
    const code = ($("loginJoinCode") ? $("loginJoinCode").value : "").trim();
    if (window.UETCloud) window.UETCloud.resolveAndOpenShare(code);
  });
  on("profSave", "click", saveProfile);
  on("profCancel", "click", function () { closeModal("profileModal"); });
  on("profUrlApply", "click", applyAvatarUrl);
  on("profAvatarFile", "change", onAvatarFile);
  on("profAvatarReset", "click", resetAvatar);
  on("profName", "input", updateProfPreview);
  on("copyAccBtn", "click", function () { copyText(getPayCfg().accountNo, "s\u1ed1 t\u00e0i kho\u1ea3n"); });
  on("copyMemoBtn", "click", function () { copyText(checkoutMemo(), "n\u1ed9i dung chuy\u1ec3n kho\u1ea3n"); });

  if ($("navTabs") && typeof ResizeObserver !== "undefined") {
    new ResizeObserver(revealActiveTab).observe($("navTabs"));
  }
  on("navTabs", "click", function (e) {
    const b = e.target.closest ? e.target.closest("[data-tab]") : null;
    if (b) showTab(b.getAttribute("data-tab"));
  });

  ["deckList", "studyPicker", "flashPicker", "tierInfo", "greetingCard", "dashPendingBanner"].forEach(function (id) { on(id, "click", onDeckListClick); });
  on("dashGoConverterBtn", "click", function () { showTab("converter"); });
  on("mistakeBody", "click", onMistakeClick);
  on("deckPager", "click", onPagerClick);
  on("histPager", "click", onPagerClick);
  on("tagPills", "click", function (e) {
    const b = e.target.closest ? e.target.closest("[data-tag]") : null;
    if (!b) return;
    state.filterTag = b.getAttribute("data-tag"); state.deckPage = 1; renderDeckPanel();
  });
  const _debDeck = (window.UETCore && UETCore.debounce) ? UETCore.debounce(function () { state.deckPage = 1; renderDeckPanel(); }, 120) : function () { state.deckPage = 1; renderDeckPanel(); };
  const _debHist = (window.UETCore && UETCore.debounce) ? UETCore.debounce(function () { state.histPage = 1; renderHistPanel(); }, 120) : function () { state.histPage = 1; renderHistPanel(); };
  on("deckSearch", "input", function (e) { state.deckQuery = e.target.value; _debDeck(); });
  on("histSearch", "input", function (e) { state.histQuery = e.target.value; _debHist(); });
  on("importBtn", "click", openImport);
  const segs = document.querySelectorAll(".seg-btn[data-range]");
  for (let i = 0; i < segs.length; i++) {
    segs[i].addEventListener("click", function (e) { state.chartRange = e.currentTarget.getAttribute("data-range") === "month" ? "month" : "week"; renderChart(); });
  }
  updateChrome();
  try {
    if (localStorage.getItem("ai_tutor_notice_dismissed") === "1") toggleEl("noticeBanner", false);
  } catch (e) { /* */ }
  on("noticeBannerClose", "click", function () {
    toggleEl("noticeBanner", false);
    try { localStorage.setItem("ai_tutor_notice_dismissed", "1"); } catch (e) { /* */ }
  });
  applyI18n(document.body);

  // Config
  on("cfgChunk", "change", function () { syncExamConfigVisibility(); updateChunkSelector(); });
  on("chunkSize", "input", updateChunkSelector);
  on("chunkPresets", "click", function (e) {
    const b = e.target.closest ? e.target.closest("[data-csize]") : null;
    if (!b) return;
    const sz = $("chunkSize"); if (sz) sz.value = b.getAttribute("data-csize");
    updateChunkSelector();
  });
  const eRadios = document.getElementsByName("examPickMode");
  for (let i = 0; i < eRadios.length; i++) {
    eRadios[i].addEventListener("change", function () { syncExamConfigVisibility(); updateChunkSelector(); });
  }
  on("configCancel", "click", function () { closeModal("configModal"); });
  on("configStart", "click", startFromConfig);

  // Import
  on("importCancel", "click", function () { closeModal("importModal"); });
  on("downloadTemplateBtn", "click", downloadTemplate);
  on("importFile", "change", onImportFile);
  on("importConfirm", "click", confirmImport);
  const radios = document.getElementsByName("importMode");
  for (let i = 0; i < radios.length; i++) {
    radios[i].addEventListener("change", function () {
      const m = currentImportMode();
      toggleEl("newDeckFields", m === "new");
      toggleEl("mergeFields", m === "merge");
    });
  }

  // Confirm
  on("confirmCancel", "click", function () { state.confirmCb = null; closeModal("confirmModal"); });
  on("confirmOk", "click", function () {
    const cb = state.confirmCb;
    state.confirmCb = null;
    closeModal("confirmModal");
    if (cb) { try { cb(); } catch (e) { showToast("\u0110\u00e3 x\u1ea3y ra l\u1ed7i khi th\u1ef1c hi\u1ec7n thao t\u00e1c.", "error"); } }
  });

  // Study
  on("optionsList", "click", function (e) {
    const b = e.target.closest ? e.target.closest(".option-card") : null;
    if (b) selectOption(parseInt(b.getAttribute("data-idx"), 10));
  });
  on("paletteGrid", "click", function (e) {
    const b = e.target.closest ? e.target.closest(".pal-btn") : null;
    if (b) goTo(parseInt(b.getAttribute("data-idx"), 10));
  });
  on("palFilters", "click", function (e) {
    const b = e.target.closest ? e.target.closest("[data-filter]") : null;
    if (!b) return;
    const f = b.getAttribute("data-filter");
    state.palFilter = state.palFilter === f ? null : f;
    renderPalette();
  });
  on("checkBtn", "click", submitCurrent);
  on("flagBtn", "click", toggleFlag);
  on("studyQuickVocabBtn", "click", function () {
    const s = state.session;
    if (!s || !s.questions || !s.questions[s.currentIndex]) return;
    const q = s.questions[s.currentIndex];
    const stripTags = function (str) { return String(str || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); };
    const sel = (typeof window.getSelection === "function" ? String(window.getSelection() || "").trim() : "");
    const corOpt = (q.correct && q.correct.length > 0 && q.options[q.correct[0]]) ? stripTags(q.options[q.correct[0]]) : "";
    const wordCandidate = sel || corOpt || stripTags(q.text).slice(0, 80);
    const meaningCandidate = stripTags(q.explanation) || (corOpt && wordCandidate !== corOpt ? corOpt : "");
    if(!Features.ready("vocabulary"))return Features.screen("vocabulary",()=>VocabStudioBridge.quickAddWord(wordCandidate,meaningCandidate,stripTags(q.text)));
    if (window.VocabStudioBridge && typeof window.VocabStudioBridge.quickAddWord === "function") {
      window.VocabStudioBridge.quickAddWord(wordCandidate, meaningCandidate, stripTags(q.text));
    }
  });
  on("firstBtn", "click", function () { goTo(0); });
  on("prevBtn", "click", prevQuestion);
  on("nextBtn", "click", nextQuestion);
  on("lastBtn", "click", function () { const s = state.session; if (s) goTo(s.questions.length - 1); });
  on("exitBtn", "click", requestExit);
  on("resetBtn", "click", requestReset);
  on("finishBtn", "click", requestFinish);

  // Flash
  on("flipCard", "click", flashFlip);
  on("flashFlipBtn", "click", flashFlip);
  on("flashPrevBtn", "click", function () { flashMove(-1); });
  on("flashNextBtn", "click", function () { flashMove(1); });
  on("flashExitBtn", "click", function () { state.flash = null; navigateTo("/flashcards", { replace: true }); });

  // Pricing + checkout
  on("unrankedBanner", "click", function (e) {
    const sw = e.target.closest ? e.target.closest("[data-admin-switch]") : null;
    if (sw) { adminSwitchOwnTier(sw.getAttribute("data-admin-switch")); return; }
    const b = e.target.closest ? e.target.closest("[data-activate-free]") : null;
    if (b) activateUnranked();
  });
  on("pricingGrid", "click", function (e) {
    const sw = e.target.closest ? e.target.closest("[data-admin-switch]") : null;
    if (sw && !sw.disabled) { adminSwitchOwnTier(sw.getAttribute("data-admin-switch")); return; }
    const b = e.target.closest ? e.target.closest("[data-buy]") : null;
    if (b && !b.disabled) openCheckout(b.getAttribute("data-buy"));
  });
  on("userPayHistoryBody", "click", function (e) {
    const b = e.target.closest ? e.target.closest("[data-buy]") : null;
    if (b) openCheckout(b.getAttribute("data-buy"));
  });
  on("voucherApply", "click", applyVoucher);
  on("voucherInput", "keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); applyVoucher(); } });
  on("coReceiptFile", "change", onReceiptFile);
  on("coReceiptClear", "click", function () {
    if (state.checkout) state.checkout.receiptImage = "";
    const rf = $("coReceiptFile"); if (rf) rf.value = "";
    const rp = $("coReceiptPreview"); if (rp) { rp.src = ""; rp.classList.add("hidden"); }
    toggleEl("coReceiptClear", false);
  });
  on("payBtn", "click", submitPaymentRequest);
  on("checkoutCancel", "click", function () {
    if (state.checkout && state.checkout.busy) return;
    state.checkout = null; closeModal("checkoutModal");
  });

  // Reject & Receipt Modals
  on("rejectCancel", "click", function () { state.rejectReqId = null; closeModal("rejectModal"); });
  on("rejectConfirm", "click", confirmRejectRequest);
  on("receiptClose", "click", function () { closeModal("receiptModal"); });

  // Admin
  on("adminBody", "click", onAdminClick);
  on("adminBody", "change", onAdminChange);
  on("adminBody", "input", onAdminInput);

  document.addEventListener("keydown", onKeyDown);

  window.addEventListener("popstate", function () {
    if (!state.user) return;
    navigateTo((window.location.pathname || "/") + (window.location.search || "") + (window.location.hash || ""), { fromPopState: true });
  });

  window.addEventListener("storage",event=>{
    if (event.key===KEYS.auth && loadStoredAuth()?.email!==state.user?.email) location.reload();
  });
  initGoogle();
  const stored = loadStoredAuth();
  const curPth = (window.location.pathname || "").toLowerCase();
  const bootAssignCode = INITIAL_LMS_PARAMS.assignCode;
  const bootAttemptId = INITIAL_LMS_PARAMS.attemptId;
  const bootReceiptId = INITIAL_LMS_PARAMS.receiptId;

  if (stored) onAuthenticated(stored);
  else if (bootAssignCode || bootReceiptId) {
    // Immediate Incognito / Student Device bypass BEFORE any login wall
    enterGuestShareMode();
  } else if (curPth === "/vocab" || curPth === "/vocab.html") {
    enterGuestShareMode();
    navigateTo("/vocab", { replace: true });
  } else {
    toggleEl("loginView", true);
    document.title = "\u0110\u0103ng nh\u1eadp | AI Tutor";
  }

  // Trigger assignment / attempt hydration explicitly after route mount (works even with 0 local quizzes!)
  const bootLmsFromUrl = function () {
    if (window.UETLms && (bootAssignCode || bootReceiptId)) {
      initialLmsConsumed = true;
      if (bootAssignCode) {
        if (!state.user) enterGuestShareMode();
        window.UETLms.openPublicAssignment(bootAssignCode, bootAttemptId);
        return true;
      }
      if (bootReceiptId) {
        if (!state.user) enterGuestShareMode();
        window.UETLms.openParentReceipt(bootReceiptId);
        return true;
      }
    }
    return false;
  };

  if (!bootLmsFromUrl()) {
    setTimeout(function () {
      if (bootLmsFromUrl()) return;
      const qs = window.location.search || "";
      const pth = (window.location.pathname || "").toLowerCase();
      if (window.UETCloud && (pth === "/quiz" || pth.indexOf("/quiz/") === 0 || qs.indexOf("quiz=") !== -1 || qs.indexOf("share=") !== -1 || qs.indexOf("code=") !== -1 || window.location.hash.indexOf("d=") !== -1)) {
        window.UETCloud.resolveAndOpenShare("");
      }
    }, 80);
  }
}

if (document.readyState !== "complete" && !window.UETStudio) document.addEventListener("DOMContentLoaded", bootLocalized, {once:true});
else bootLocalized();
function bootLocalized(){
  // Hydrate the correct account before mounting the vocabulary store or pulling a backup.
  const owner=loadStoredAuth();
  if(owner&&!Features.ready("vocabulary")){
    state.user=owner;
    return Features.screen("vocabulary",bootLocalized);
  }
  if((INITIAL_LMS_PARAMS.assignCode||INITIAL_LMS_PARAMS.receiptId)&&!Features.ready("studio")){
    return Features.screen("studio",bootLocalized);
  }
  init();
  if(getLang()!=="vi")loadLanguages().then(()=>applyI18n(document.body));
}
