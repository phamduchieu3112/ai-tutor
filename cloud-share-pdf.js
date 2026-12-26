/* ============================================================
   AI Tutor – 3-Layer Cloud/Drive Backup, Share Link/QR & Print-Ready PDF
   ============================================================ */

// D\u00e1n OAuth 2.0 Web Client ID t\u1eeb Google Cloud Console (\u0111\u00e3 b\u1eadt Google Drive API) v\u00e0o \u0111\u00e2y:
const GOOGLE_DRIVE_CLIENT_ID = "480927164540-o3o4h9v5vmi8h93605ridg4eqvtf5rcf.apps.googleusercontent.com";
const GOOGLE_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file openid email";
const DRIVE_BACKUP_NAME = "AI_Tutor_Cloud_Backup.json";

// C\u1ea5u h\u00ecnh m\u1edf r\u1ed9ng cho Cloud Sync (s\u1eb5n s\u00e0ng k\u1ebft n\u1ed1i Supabase / Firebase khi tri\u1ec3n khai)
const CLOUD_CONFIG = {
  provider: "auto", // "auto" (d\u00f9ng server c\u1ee5c b\u1ed9 n\u1ebfu c\u00f3, fallback IndexedDB/localStorage) | "supabase" | "firebase"
  supabaseUrl: "",
  supabaseAnonKey: "",
  firebaseConfig: null
};

(function () {
  "use strict";

  const DRIVE_LAST_KEY = "ai_tutor_last_drive_backup";
  const SHARES_KEY = "ai_tutor_shares";
  const IDB_NAME = "ai_tutor_idb";
  const IDB_STORE = "kv";
  const LMS_BACKUP_KEYS = {
    students: "uet_lms_students",
    assignments: "uet_lms_assignments",
    submissions: "uet_lms_submissions",
    feedbackRules: "uet_lms_feedback_rules",
    customSubjects: "uet_master_custom_subjects"
  };
  const MAX_CLOUD_PAYLOAD_BYTES = 3.6 * 1024 * 1024; // Safe margin below Vercel 4.5MB body limit

  const cs = {
    driveToken: "",
    driveTokenExp: 0,
    driveBusy: false,
    restoreMode: "merge",
    lastSyncText: "☁️ \u0110\u00e3 \u0111\u1ed3ng b\u1ed9",
    syncTimer: null,
    syncStamp: null,
    pulledForEmail: "",
    backupMounted: false
  };

  function U() { return window.UET; }

  function normalizeEmailKey(email) {
    const clean = String(email || "").trim().toLowerCase();
    const parts = clean.split("@");
    if (parts.length === 2 && (parts[1] === "gmail.com" || parts[1] === "googlemail.com")) {
      return parts[0].replace(/\./g, "") + "@gmail.com";
    }
    return clean;
  }

  function getSessionStamp() {
    if (U() && typeof U().getSessionStamp === "function") return U().getSessionStamp();
    const u = U() && U().state && U().state.user;
    if (!u || typeof u !== "object") return null;
    return { gen: cs.epoch || 0, uid: String(u.uid || "").trim(), email: normalizeEmailKey(u.email || "") };
  }

  function isSameSession(stamp) {
    if (U() && typeof U().isSameSession === "function") return U().isSameSession(stamp);
    const u = U() && U().state && U().state.user;
    if (!stamp || !u || typeof u !== "object") return false;
    return (cs.epoch || 0) === stamp.gen &&
      String(u.uid || "").trim() === stamp.uid &&
      normalizeEmailKey(u.email || "") === stamp.email;
  }

  function dateStamp() {
    const d = new Date();
    return String(d.getDate()).padStart(2, "0") + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + d.getFullYear();
  }

  /* ==================== LAYER 3: CLOUD STORAGE SERVICE + INDEXEDDB ==================== */
  function setSyncIndicator(stateStr) {
    const clean = String(stateStr || "").replace(/^[^\wÀ-ỹĐđ]+/, "").trim() || stateStr;
    cs.lastSyncText = clean;
    const el = U().$("syncStatusChip");
    if (el) {
      el.textContent = clean;
      el.classList.toggle("saving", clean.indexOf("\u0110ang l\u01b0u") !== -1);
    }
  }

  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === "undefined") return reject(new Error("no idb"));
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function (e) {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = function (e) { resolve(e.target.result); };
        req.onerror = function () { reject(req.error); };
      } catch (e) { reject(e); }
    });
  }

  async function idbPut(key, val) {
    try {
      const db = await idbOpen();
      return await new Promise(function (resolve) {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
      });
    } catch (e) { return false; }
  }

  async function idbGet(key) {
    try {
      const db = await idbOpen();
      return await new Promise(function (resolve) {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      });
    } catch (e) { return null; }
  }

  function countPayloadRecords(obj) {
    if (!obj || typeof obj !== "object") return 0;
    const arrLen = function (v) { return Array.isArray(v) ? v.length : 0; };
    const vocabCount = obj.vocab_studio && Array.isArray(obj.vocab_studio.words) ? obj.vocab_studio.words.length : 0;
    return arrLen(obj.exam_sets) + arrLen(obj.decks) + arrLen(obj.studio_quizzes) +
      arrLen(obj.lms_students) + arrLen(obj.lms_assignments) + arrLen(obj.lms_submissions) +
      arrLen(obj.quiz_history) + vocabCount;
  }

  function buildBackupPayload() {
    const u = U().state.user;
    const vocabSnapshot = (typeof window !== "undefined" && window.VocabStudio && typeof window.VocabStudio.exportBackupData === "function")
      ? window.VocabStudio.exportBackupData()
      : U().loadJSON("vocabStudio.v2", null);
    return {
      version: 4,
      adaptive_events: U().loadArr(adaptiveKey("events")),
      app: "AI Tutor",
      exportedAt: new Date().toISOString(),
      userEmail: u ? normalizeEmailKey(u.email) : "",
      exam_sets: U().loadArr(U().KEYS.decks),
      wrong_questions: U().loadObj(U().KEYS.mistakes),
      quiz_history: U().loadArr(U().KEYS.history),
      studio_quizzes: U().loadArr(U().KEYS.quizzes),
      lms_students: U().loadArr(LMS_BACKUP_KEYS.students),
      lms_assignments: U().loadArr(LMS_BACKUP_KEYS.assignments),
      lms_submissions: U().loadArr(LMS_BACKUP_KEYS.submissions),
      lms_feedback_rules: U().loadArr(LMS_BACKUP_KEYS.feedbackRules),
      custom_subjects: U().loadArr((U().KEYS && U().KEYS.customSubjects) || LMS_BACKUP_KEYS.customSubjects),
      vocab_studio: vocabSnapshot,
      progress: U().loadObj(U().KEYS.progress),
      stats: U().loadObj(U().KEYS.stats),
      pins: U().loadArr(U().KEYS.pins),
      user_profiles: U().loadObj(U().KEYS.profiles),
      settings: {
        theme: U().loadJSON(U().KEYS.theme, "light"),
        font: U().loadJSON(U().KEYS.font, 17)
      }
    };
  }

  function trimPayloadForCloud(payload) {
    return {payload, json: JSON.stringify(payload), trimmed: false};
  }

  function validateBackupPayload(obj) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
    const arrays=["exam_sets","decks","quiz_history","studio_quizzes","pins","lms_students","lms_assignments","lms_submissions","lms_feedback_rules","custom_subjects","words","adaptive_events"];
    const maps=["progress","stats","user_profiles","settings","wrong_questions","vocab_studio"];
    if(![...arrays,...maps].some(k=>Object.hasOwn(obj,k)))return false;
    for(const k of arrays)if(k in obj && !Array.isArray(obj[k]))return false;
    if (obj.adaptive_events?.length && (!window.AdaptiveReview?.validEvent ||
        !obj.adaptive_events.every(window.AdaptiveReview.validEvent))) return false;
    for(const k of maps)if(k in obj && (!obj[k]||typeof obj[k]!=="object"||Array.isArray(obj[k])))return false;
    for(const k of arrays.filter(k=>!["pins","custom_subjects"].includes(k))){
      if(obj[k]?.some(row=>!row||typeof row!=="object"||Array.isArray(row)))return false;
    }
    for(const key of ["exam_sets","studio_quizzes",...(obj.words?[]:["decks"])]){
      if(obj[key]?.some(d=>!Array.isArray(d.questions)||d.questions.some(q=>!q||typeof q!=="object"||!String(q.text||q.instruction||"").trim())))return false;
    }
    if(obj.userEmail && normalizeEmailKey(obj.userEmail)!==normalizeEmailKey(U().state.user?.email||""))return false;
    return true;
  }

  function backupIdentity(value){
    return JSON.stringify(value,(_,v)=>v && typeof v==="object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  }

  function mergeById(localArr, incomingArr, idKey) {
    const out = Array.isArray(localArr) ? localArr.slice() : [];
    const idxById = Object.create(null);
    const kName = idKey || "id";
    out.forEach(function (item, idx) {
      if (item && item[kName] !== undefined && item[kName] !== null && String(item[kName])) {
        idxById[String(item[kName])] = idx;
      }
    });
    (Array.isArray(incomingArr) ? incomingArr : []).forEach(function (item) {
      if (!item || typeof item !== "object") return;
      const key = (item[kName] !== undefined && item[kName] !== null) ? String(item[kName]) : "";
      if (!key) return;
      if (idxById[key] === undefined) {
        idxById[key] = out.length;
        out.push(item);
      } else {
        const cur = out[idxById[key]];
        const curTs = cur && cur.updatedAt ? Date.parse(cur.updatedAt) : 0;
        const incTs = item.updatedAt ? Date.parse(item.updatedAt) : 0;
        if (incTs > curTs) {
          out[idxById[key]] = Object.assign({}, cur, item);
        }
      }
    });
    return out;
  }

  function reclaimStaleStorage(includeDictCache) {
    let freedBytes = 0;
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (k.indexOf("uet.restore.before.") === 0 || (includeDictCache && k.indexOf("vocabStudio.dictCache") === 0)) {
          toRemove.push(k);
        }
      }
      toRemove.forEach(function (k) {
        const v = localStorage.getItem(k) || "";
        freedBytes += k.length + v.length;
        localStorage.removeItem(k);
      });
    } catch (e) { /* ignore */ }
    return freedBytes;
  }

  function getLocalStorageUsageBytes() {
    let total = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        total += k.length + (localStorage.getItem(k) || "").length;
      }
    } catch (e) { /* ignore */ }
    return total;
  }

  function applyBackupPayload(obj, mode, opts) {
    if (!validateBackupPayload(obj)) return false;
    reclaimStaleStorage(false);
    const before = new Map();
    const write = (key, value) => {
      const target = U().storageKey(key);
      const serialized = JSON.stringify(value);
      const current = localStorage.getItem(target);
      if (current === serialized) return;
      if (!before.has(target)) before.set(target, current);
      if (!U().saveJSON(key, value)) throw Error("Không ghi được bản sao");
    };
    cs.hydrating = true;
    try {
      if (!opts?.skipScheduleSync) {
        // Save pre-restore safety snapshot to IndexedDB (never consume ~5 MB localStorage quota!)
        const snapKey = "restore_before_" + normalizeEmailKey(U().state.user?.email || "guest");
        idbPut(snapKey, buildBackupPayload()).catch(function () { /* best-effort */ });
      }
      const restored = restoreFields(obj, mode, opts, write);
      if (restored && !opts?.skipScheduleSync) {
        cs.hydrating = false;
        cloudStorageService.scheduleSync();
      }
      return restored;
    } catch (error) {
      for (const [key, value] of Array.from(before).reverse()) {
        if (localStorage.getItem(key) === value) continue;
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
      U().showToast("Khôi phục thất bại. Kiểm tra bộ nhớ và thử lại.", "error");
      return false;
    } finally {
      cs.hydrating = false;
    }
  }

  function restoreFields(obj, mode, opts, write) {
    if (!validateBackupPayload(obj)) {
      if (!opts || !opts.silent) {
        U().showToast("File sao l\u01b0u kh\u00f4ng h\u1ee3p l\u1ec7 ho\u1eb7c b\u1ecb h\u1ecfng c\u1ea5u tr\u00fac.", "error");
      }
      return false;
    }
    const isReplace = mode === "replace";
    const incomingDecks = Array.isArray(obj.exam_sets) ? obj.exam_sets : (!obj.words && Array.isArray(obj.decks) ? obj.decks : []);
    const customSubjKey = (U().KEYS && U().KEYS.customSubjects) || LMS_BACKUP_KEYS.customSubjects;
    if(Array.isArray(obj.adaptive_events)){
      const key=adaptiveKey("events");
      write(key,isReplace?obj.adaptive_events:mergeById(U().loadArr(key),obj.adaptive_events,"id"));
    }
    if (isReplace) {
      if(obj.exam_sets || (obj.decks && !obj.words))write(U().KEYS.decks, incomingDecks);
      if(Object.hasOwn(obj,"wrong_questions"))write(U().KEYS.mistakes, obj.wrong_questions && typeof obj.wrong_questions === "object" ? obj.wrong_questions : {});
      if(Object.hasOwn(obj,"quiz_history"))write(U().KEYS.history, Array.isArray(obj.quiz_history) ? obj.quiz_history : []);
      if(Object.hasOwn(obj,"studio_quizzes"))write(U().KEYS.quizzes, Array.isArray(obj.studio_quizzes) ? obj.studio_quizzes : []);
      if (obj.progress) write(U().KEYS.progress, obj.progress && typeof obj.progress === "object" ? obj.progress : {});
      if (obj.stats) write(U().KEYS.stats, obj.stats && typeof obj.stats === "object" ? obj.stats : {});
      if(Object.hasOwn(obj,"pins"))write(U().KEYS.pins, Array.isArray(obj.pins) ? obj.pins : []);
      if (Array.isArray(obj.lms_students)) write(LMS_BACKUP_KEYS.students, obj.lms_students);
      if (Array.isArray(obj.lms_assignments)) write(LMS_BACKUP_KEYS.assignments, obj.lms_assignments);
      if (Array.isArray(obj.lms_submissions)) write(LMS_BACKUP_KEYS.submissions, obj.lms_submissions);
      if (Array.isArray(obj.lms_feedback_rules)) write(LMS_BACKUP_KEYS.feedbackRules, obj.lms_feedback_rules);
      if (Array.isArray(obj.custom_subjects)) write(customSubjKey, obj.custom_subjects);
    } else {
      // Never add two cumulative counters. Preserve divergent originals for recovery.
      for (const field of ["progress","stats"]) {
        const incoming = obj[field];
        if (incoming === undefined) continue;
        if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) throw Error(field);
        const key = U().KEYS[field], local = U().loadObj(key);
        const merged = {...local};
        let conflict = false;
        for (const [id, value] of Object.entries(incoming)) {
          if (Object.hasOwn(local,id) && JSON.stringify(value) !== JSON.stringify(local[id])) conflict = true;
          else merged[id] = value;
        }
        if (conflict) {
          const recovery = "uet_conflict_" + normalizeEmailKey(U().state.user?.email || "") + "_" + field;
          const copies = U().loadArr(recovery);
          if (!copies.some(x => JSON.stringify(x) === JSON.stringify(incoming))) write(recovery, copies.concat([incoming]));
          U().showToast("Xung đột " + field + ". Đã giữ bản máy và một bản sao riêng.", "warning");
        }
        write(key, merged);
      }
      const curDecks = mergeById(U().loadArr(U().KEYS.decks), incomingDecks, "id");
      write(U().KEYS.decks, curDecks);

      const curMk = Object.assign({}, U().loadObj(U().KEYS.mistakes), obj.wrong_questions || {});
      write(U().KEYS.mistakes, curMk);

      const curHist = U().loadArr(U().KEYS.history);
      const historyKey=h=>h.attemptId||h.id||backupIdentity(h);
      const seen=new Set(curHist.map(historyKey));
      for(const h of obj.quiz_history||[]){
        if(!seen.has(historyKey(h))){curHist.push(h);seen.add(historyKey(h));}
      }
      write(U().KEYS.history, curHist);
      const curQz=U().loadArr(U().KEYS.quizzes);
      const byId=new Map(curQz.map((q,i)=>[q.id,i]));
      for(const q of obj.studio_quizzes||[]){
        if(!q.id)throw Error("Quiz thiếu ID");
        const i=byId.get(q.id);
        if(i===undefined){byId.set(q.id,curQz.length);curQz.push(q);continue;}
        const local=curQz[i];
        if(backupIdentity(q)===backupIdentity(local))continue;
        const inferred=["gradeLevel","subject","tag","shareCode","isPublic"];
        const comparable=item=>Object.fromEntries(Object.entries(item).filter(([k])=>!inferred.includes(k)||(k in local && k in q)));
        if(backupIdentity(comparable(q))===backupIdentity(comparable(local)))continue;
        if(local.revision && local.parentRevision===q.revision && q.revision)continue;
        if(q.parentRevision && q.parentRevision===local.revision){curQz[i]=q;continue;}
        // The server keeps the primary ID. Fork a divergent local revision only once.
        const source=local.revision||backupIdentity(local);
        const id="conflict_"+crypto.randomUUID();
        if(!curQz.some(x=>x.conflictOf===q.id && x.conflictRevision===source) &&
           !obj.studio_quizzes.some(x=>x.conflictOf===q.id && x.conflictRevision===source)){
          curQz.push({...local,id,title:(local.title||"Quiz")+" · Bản trên máy",conflictOf:q.id,conflictRevision:source,
            isPublic:false,shareCode:"",revision:crypto.randomUUID(),parentRevision:null});
          U().showToast("Đề thay đổi trên hai máy. Đã giữ riêng cả hai bản trong Studio.","warning");
        }
        curQz[i]=q;
      }
      write(U().KEYS.quizzes, curQz);

      if (Array.isArray(obj.lms_students) && obj.lms_students.length) {
        write(LMS_BACKUP_KEYS.students, mergeById(U().loadArr(LMS_BACKUP_KEYS.students), obj.lms_students, "id"));
      }
      if (Array.isArray(obj.lms_assignments) && obj.lms_assignments.length) {
        write(LMS_BACKUP_KEYS.assignments, mergeById(U().loadArr(LMS_BACKUP_KEYS.assignments), obj.lms_assignments, "id"));
      }
      if (Array.isArray(obj.lms_submissions) && obj.lms_submissions.length) {
        write(LMS_BACKUP_KEYS.submissions, mergeById(U().loadArr(LMS_BACKUP_KEYS.submissions), obj.lms_submissions, "id"));
      }
      if (Array.isArray(obj.lms_feedback_rules) && obj.lms_feedback_rules.length && U().loadArr(LMS_BACKUP_KEYS.feedbackRules).length === 0) {
        write(LMS_BACKUP_KEYS.feedbackRules, obj.lms_feedback_rules);
      }
      if (Array.isArray(obj.custom_subjects) && obj.custom_subjects.length) {
        const mergedSubjs = Array.from(new Set(U().loadArr(customSubjKey).concat(obj.custom_subjects)));
        write(customSubjKey, mergedSubjs);
      }

      const curPins = Array.from(new Set(U().loadArr(U().KEYS.pins).concat(Array.isArray(obj.pins) ? obj.pins : [])));
      write(U().KEYS.pins, curPins);
    }

    if (obj.user_profiles && typeof obj.user_profiles === "object") {
      write(U().KEYS.profiles, Object.assign({}, U().loadObj(U().KEYS.profiles), obj.user_profiles));
    }
    if (obj.settings && typeof obj.settings === "object") {
      if (obj.settings.theme) {
        write(U().KEYS.theme, obj.settings.theme);
        document.documentElement.setAttribute("data-theme", obj.settings.theme === "dark" ? "dark" : "light");
      }
      if (obj.settings.font) {
        write(U().KEYS.font, obj.settings.font);
        document.documentElement.style.setProperty("--q-font", U().clamp(Number(obj.settings.font) || 17, 15, 24) + "px");
      }
    }

    const incomingVocab = (obj.vocab_studio && typeof obj.vocab_studio === "object")
      ? obj.vocab_studio
      : (Array.isArray(obj.words) ? obj : null);
    if (incomingVocab) {
      if (typeof window !== "undefined" && window.VocabStudio && typeof window.VocabStudio.importBackupData === "function") {
        if(!window.VocabStudio.importBackupData(incomingVocab,mode,opts?.skipScheduleSync))throw Error("Không ghi được từ vựng.");
      } else {
        write("vocabStudio.v2", incomingVocab);
      }
    }

    if (typeof U().rebuildAndRefresh === "function") U().rebuildAndRefresh();
    else U().renderTab();
    if (typeof window !== "undefined" && window.UETStudio && typeof window.UETStudio.render === "function" && U().state && U().state.tab === "studio") {
      window.UETStudio.render();
    }

    return true;
  }

  const cloudStorageService = {
    resetSession: function () {
      cs.epoch = (cs.epoch || 0) + 1;
      cs.revision = 0;
      cs.readSerial=(cs.readSerial||0)+1;
      cs.pulledForEmail = "";
      cs.syncOwner = "";
      cs.syncStamp = null;
      if (cs.syncTimer) { clearTimeout(cs.syncTimer); cs.syncTimer = null; }
    },
    scheduleSync: function () {
      if (cs.hydrating) return;
      if (!U() || !U().state.user) return;
      const stamp = getSessionStamp();
      if (!stamp) return;
      const normEmail = stamp.email;
      // Guard against fresh empty device overwriting cloud before initial pull completes
      if (cs.pulledForEmail !== normEmail && countPayloadRecords(buildBackupPayload()) === 0) return;
      setSyncIndicator("🔄 \u0110ang l\u01b0u...");
      if (cs.syncTimer) clearTimeout(cs.syncTimer);
      cs.syncOwner = normEmail;
      cs.syncStamp = stamp;
      cs.syncTimer = setTimeout(() => cloudStorageService.flushScheduled(), 500);
    },
    flushScheduled: function () {
      if (!cs.syncTimer) return;
      clearTimeout(cs.syncTimer);
      cs.syncTimer = null;
      const stamp = cs.syncStamp;
      cs.syncStamp = null;
      if (cs.hydrating || !isSameSession(stamp)) return;
      return cloudStorageService.push();
    },
    push: async function (opts) {
      const o = opts || {};
      const u = U().state.user;
      const stamp = getSessionStamp();
      if (!u || !stamp) return { ok: false, error: "Ch\u01b0a \u0111\u0103ng nh\u1eadp." };
      const normEmail = stamp.email;
      const key = "cloud_" + normEmail;
      const epoch = cs.epoch;
      const rawPayload = {...buildBackupPayload(), revision: cs.revision || 0};
      const localCount = countPayloadRecords(rawPayload);

      // Protect cloud backup from being wiped by a fresh empty device before initial pull
      if (!o.force && cs.pulledForEmail !== normEmail && localCount === 0) {
        return { ok: false, skipped: true, code: "EMPTY_BEFORE_PULL" };
      }

      const prepared = trimPayloadForCloud(rawPayload);
      const cached=await idbPut(key, prepared.payload);
      if (epoch !== cs.epoch || !isSameSession(stamp)) return {ok:false, stale:true};

      if (typeof fetch === "function") {
        try {
          const curUser = U().state.user;
          const hdr = { "Content-Type": "application/json", "X-User-Email": normEmail };
          if (curUser && curUser.credential) hdr["Authorization"] = "Bearer " + curUser.credential;
          const res = await fetch("/api/cloud/sync", { method: "PUT", headers: hdr, body: prepared.json, signal: AbortSignal.timeout(15000) });
          if (epoch !== cs.epoch || !isSameSession(stamp)) return {ok:false, stale:true};
          if (!res.ok) {
            const errData = await res.json().catch(function () { return {}; });
            const errMsg = (errData && errData.error) || ("HTTP " + res.status);
            if (epoch !== cs.epoch || !isSameSession(stamp)) return {ok:false, stale:true};
            if (res.status === 409 && errData && errData.code === "EMPTY_OVERWRITE_BLOCKED") {
              setSyncIndicator("☁️ \u0110\u00e3 b\u1ea3o v\u1ec7 d\u1eef li\u1ec7u");
              return { ok: false, status: 409, code: errData.code, error: errMsg };
            }
            setSyncIndicator("⚠️ L\u1ed7i \u0111\u1ed3ng b\u1ed9");
            return { ok: false, status: res.status, error: errMsg };
          }
          const ack = await res.json();
          if (epoch !== cs.epoch || !isSameSession(stamp)) return {ok:false, stale:true};
          if (!ack.ok || ack.revision !== rawPayload.revision + 1 || ack.revision<(cs.revision||0)) throw Error("Thiếu xác nhận phiên bản");
          cs.revision = ack.revision;
          setSyncIndicator("☁️ \u0110\u00e3 \u0111\u1ed3ng b\u1ed9");

          return { ok: true, trimmed: prepared.trimmed };
        } catch (e) {
          if (epoch === cs.epoch && isSameSession(stamp)) {
            setSyncIndicator(cached?"Chưa đồng bộ • Đã lưu bản sao trên máy":"Không ghi được bản sao • Thử lại");
          }
          return { ok: false, error: (e && e.message) || "L\u1ed7i k\u1ebft n\u1ed1i m\u00e1y ch\u1ee7." };
        }
      }
      setSyncIndicator("Chưa đồng bộ");
      return { ok: false, error: "Không có kết nối" };
    },
    pull: async function () {
      const u = U().state.user;
      const stamp = getSessionStamp();
      if (!u || !stamp) return { ok: false };
      const normEmail = stamp.email;
      setSyncIndicator("🔄 \u0110ang \u0111\u1ed3ng b\u1ed9...");
      const epoch = cs.epoch;
      const serial=cs.readSerial=(cs.readSerial||0)+1;
      const originalRevision=cs.revision||0;
      const pending = !!cs.syncTimer;
      clearTimeout(cs.syncTimer);
      cs.syncTimer = null;
      cs.syncStamp = null;
      let remote = null, received = false;
      if (typeof fetch === "function") {
        try {
          const curUser = U().state.user;
          const hdr = { "X-User-Email": normEmail };
          if (curUser && curUser.credential) hdr["Authorization"] = "Bearer " + curUser.credential;
          const res = await fetch("/api/cloud/sync", { headers: hdr, signal: AbortSignal.timeout(15000) });
          if (epoch !== cs.epoch || !isSameSession(stamp)) return {ok:false, stale:true};
          if (res.ok) {
            const j = await res.json();
            received = true;
            if (j && j.data) remote = j.data;
          }
        } catch (e) { /* fallback to IDB */ }
      }
      if (epoch !== cs.epoch || !isSameSession(stamp)) return {ok:false, stale:true};
      if (!received && !remote && !countPayloadRecords(buildBackupPayload())) {
        remote = await idbGet("cloud_" + normEmail) || await idbGet("cloud_" + String(u.email || "").trim().toLowerCase());
      }
      if (epoch !== cs.epoch || !isSameSession(stamp)) return {ok:false, stale:true};
      if(serial!==cs.readSerial || (cs.revision||0)!==originalRevision)return {ok:false,stale:true};
      if(remote && !validateBackupPayload(remote)){
        setSyncIndicator("Bản sao không hợp lệ");
        return {ok:false};
      }
      cs.pulledForEmail = normEmail;
      if (pending) cloudStorageService.scheduleSync();

      if (remote?.userEmail && normalizeEmailKey(remote.userEmail)!==normEmail) {
        setSyncIndicator("Sai tài khoản bản sao");
        return {ok:false};
      }
      if (remote && validateBackupPayload(remote) && countPayloadRecords(remote) > 0) {
        const beforeDecks = U().loadArr(U().KEYS.decks).length;
        const beforeQuizzes = U().loadArr(U().KEYS.quizzes).length;
        const beforeStudents = U().loadArr(LMS_BACKUP_KEYS.students).length;

        // Cache remote copy in IndexedDB & clear stale snapshots before restoring into localStorage
        idbPut("cloud_" + normEmail, remote).catch(function () { /* best-effort */ });
        reclaimStaleStorage(false);
        if (!applyBackupPayload(remote, "merge", { skipScheduleSync: true, silent: true })) {
          setSyncIndicator("Bộ nhớ đầy · Chưa khôi phục");
          return {
            ok: false,
            code: "STORAGE_QUOTA",
            error: "Bộ nhớ trình duyệt không đủ (~5 MB) để lưu bản sao từ Cloud. Hãy bấm Dọn bộ nhớ đệm rồi thử lại."
          };
        }

        const addedDecks = U().loadArr(U().KEYS.decks).length - beforeDecks;
        const addedQuizzes = U().loadArr(U().KEYS.quizzes).length - beforeQuizzes;
        const addedStudents = U().loadArr(LMS_BACKUP_KEYS.students).length - beforeStudents;
        const parts = [];
        if (addedDecks > 0) parts.push(addedDecks + " b\u1ed9 \u0111\u1ec1");
        if (addedQuizzes > 0) parts.push(addedQuizzes + " quiz Studio");
        if (addedStudents > 0) parts.push(addedStudents + " h\u1ecdc sinh");
        if (parts.length > 0) {
          U().showToast("\u0110\u00e3 \u0111\u1ed3ng b\u1ed9 t\u1eeb Cloud: " + parts.join(", ") + "!", "success");
        }
      }
      setSyncIndicator("☁️ \u0110\u00e3 \u0111\u1ed3ng b\u1ed9");
      if(received)cs.revision=remote?.revision||0;
      if (!received) setSyncIndicator("Chưa đồng bộ");
      return { ok: received, restored: Boolean(remote && countPayloadRecords(remote) > 0) };
    }
  };

  /* ==================== LAYER 1: GOOGLE DRIVE API v3 ==================== */
  function isDriveClientConfigured() {
    return typeof GOOGLE_DRIVE_CLIENT_ID === "string" &&
      GOOGLE_DRIVE_CLIENT_ID.trim().length > 10 &&
      GOOGLE_DRIVE_CLIENT_ID.indexOf("YOUR_GOOGLE_CLIENT_ID") === -1;
  }

  function requestDriveToken() {
    return new Promise(function (resolve, reject) {
      if (!isDriveClientConfigured()) {
        return reject(new Error("UNCONFIGURED"));
      }
      if (cs.driveToken && Date.now() < cs.driveTokenExp - 30000) {
        return resolve(cs.driveToken);
      }
      if (typeof google === "undefined" || !google.accounts || !google.accounts.oauth2) {
        return reject(new Error("Th\u01b0 vi\u1ec7n Google Identity Services ch\u01b0a t\u1ea3i xong. Vui l\u00f2ng ki\u1ec3m tra k\u1ebft n\u1ed1i m\u1ea1ng."));
      }
      try {
        const client = google.accounts.oauth2.initTokenClient({
          client_id: GOOGLE_DRIVE_CLIENT_ID,
          scope: GOOGLE_DRIVE_SCOPE,
          callback: function (resp) {
            if (!resp || resp.error || !resp.access_token) {
              return reject(new Error(resp && resp.error ? ("Google OAuth: " + resp.error) : "\u0110\u00e3 h\u1ee7y c\u1ea5p quy\u1ec1n Google Drive."));
            }
            cs.driveToken = resp.access_token;
            cs.driveTokenExp = Date.now() + (Number(resp.expires_in) || 3500) * 1000;
            resolve(cs.driveToken);
          }
        });
        client.requestAccessToken({ prompt: cs.driveToken ? "" : "consent" });
      } catch (e) { reject(e); }
    });
  }

  async function resolveDriveUserEmail(accessToken) {
    const u = U().state.user;
    if (u && typeof u.email === "string" && u.email.trim()) {
      return u.email.trim().toLowerCase();
    }
    const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: "Bearer " + accessToken }
    });
    if (res.status === 401) { cs.driveToken = ""; cs.driveTokenExp = 0; throw new Error("TOKEN_EXPIRED"); }
    if (!res.ok) throw new Error("Kh\u00f4ng th\u1ec3 l\u1ea5y th\u00f4ng tin email Google (HTTP " + res.status + ")");
    const info = await res.json();
    if (!info || !info.email) throw new Error("T\u00e0i kho\u1ea3n Google kh\u00f4ng cung c\u1ea5p \u0111\u1ecba ch\u1ec9 email.");
    return String(info.email).trim().toLowerCase();
  }

  async function getOrCreateUserDriveFolder(accessToken) {
    const userEmail = await resolveDriveUserEmail(accessToken);
    const folderName = "AI Tutor - " + userEmail;
    const escapedName = folderName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const q = encodeURIComponent("name='" + escapedName + "' and mimeType='application/vnd.google-apps.folder' and trashed=false");
    const searchUrl = "https://www.googleapis.com/drive/v3/files?q=" + q + "&fields=files(id,name)";
    const searchRes = await fetch(searchUrl, { headers: { Authorization: "Bearer " + accessToken } });
    if (searchRes.status === 401) { cs.driveToken = ""; cs.driveTokenExp = 0; throw new Error("TOKEN_EXPIRED"); }
    if (!searchRes.ok) throw new Error("L\u1ed7i ki\u1ec3m tra th\u01b0 m\u1ee5c Google Drive (HTTP " + searchRes.status + ")");
    const searchData = await searchRes.json();
    if (searchData && Array.isArray(searchData.files) && searchData.files.length > 0) {
      return { id: searchData.files[0].id, name: folderName };
    }
    const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json; charset=UTF-8"
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: "application/vnd.google-apps.folder"
      })
    });
    if (createRes.status === 401) { cs.driveToken = ""; cs.driveTokenExp = 0; throw new Error("TOKEN_EXPIRED"); }
    if (!createRes.ok) throw new Error("L\u1ed7i t\u1ea1o th\u01b0 m\u1ee5c tr\u00ean Google Drive (HTTP " + createRes.status + ")");
    const created = await createRes.json();
    return { id: created.id, name: folderName };
  }

  async function findDriveBackupFile(token, folderId) {
    const parentCond = folderId ? (" and '" + folderId + "' in parents") : "";
    const q = encodeURIComponent("name='" + DRIVE_BACKUP_NAME + "'" + parentCond + " and trashed=false");
    const url = "https://www.googleapis.com/drive/v3/files?q=" + q + "&fields=files(id,modifiedTime)";
    const res = await fetch(url, { headers: { Authorization: "Bearer " + token } });
    if (res.status === 401) {
      cs.driveToken = ""; cs.driveTokenExp = 0;
      throw new Error("TOKEN_EXPIRED");
    }
    if (!res.ok) throw new Error("L\u1ed7i t\u00ecm file Google Drive (HTTP " + res.status + ")");
    const data = await res.json();
    return (data && Array.isArray(data.files) && data.files[0]) ? data.files[0] : null;
  }

  async function connectGoogleDrive() {
    try {
      const token = await requestDriveToken();
      const folder = await getOrCreateUserDriveFolder(token);
      U().showToast("\u0110\u00e3 k\u1ebft n\u1ed1i Google Drive! Th\u01b0 m\u1ee5c l\u01b0u tr\u1eef: \"" + folder.name + "\".", "success");
      renderBackupPage();
    } catch (e) {
      if (e.message === "UNCONFIGURED") {
        U().showToast("Ch\u01b0a c\u1ea5u h\u00ecnh GOOGLE_DRIVE_CLIENT_ID! H\u00e3y thay th\u1ebf \"YOUR_GOOGLE_CLIENT_ID\" \u1edf d\u00f2ng 6 c\u1ee7a file cloud-share-pdf.js b\u1eb1ng Client ID t\u1eeb Google Cloud Console.", "warning");
      } else {
        U().showToast(e.message || "Kh\u00f4ng th\u1ec3 k\u1ebft n\u1ed1i Google Drive.", "error");
      }
    }
  }

  async function backupToGoogleDrive() {
    if (cs.driveBusy) return;
    cs.driveBusy = true;
    renderBackupPage();
    try {
      const token = await requestDriveToken();
      const folder = await getOrCreateUserDriveFolder(token);
      const existing = await findDriveBackupFile(token, folder.id);
      const payloadStr = JSON.stringify(buildBackupPayload(), null, 2);
      const boundary = "-------ai_tutor_boundary_" + Date.now();
      const meta = existing
        ? { name: DRIVE_BACKUP_NAME }
        : { name: DRIVE_BACKUP_NAME, mimeType: "application/json", parents: [folder.id] };
      const body = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
        JSON.stringify(meta) + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
        payloadStr + "\r\n--" + boundary + "--";
      const url = existing
        ? ("https://www.googleapis.com/upload/drive/v3/files/" + encodeURIComponent(existing.id) + "?uploadType=multipart")
        : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart";
      const res = await fetch(url, {
        method: existing ? "PATCH" : "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": 'multipart/related; boundary="' + boundary + '"'
        },
        body: body
      });
      if (res.status === 401) { cs.driveToken = ""; cs.driveTokenExp = 0; throw new Error("TOKEN_EXPIRED"); }
      if (!res.ok) throw new Error("L\u1ed7i t\u1ea3i l\u00ean Google Drive (HTTP " + res.status + ")");
      const nowIso = new Date().toISOString();
      try { localStorage.setItem(DRIVE_LAST_KEY, nowIso); } catch (e) { /* */ }
      U().showToast("\u0110\u00e3 sao l\u01b0u " + DRIVE_BACKUP_NAME + " v\u00e0o th\u01b0 m\u1ee5c \"" + folder.name + "\" th\u00e0nh c\u00f4ng!", "success");
    } catch (e) {
      if (e.message === "UNCONFIGURED") {
        U().showToast("Ch\u01b0a thay \"YOUR_GOOGLE_CLIENT_ID\" trong cloud-share-pdf.js b\u1eb1ng OAuth Client ID t\u1eeb Google Cloud Console.", "warning");
      } else if (e.message === "TOKEN_EXPIRED") {
        U().showToast("Phi\u00ean Google Drive \u0111\u00e3 h\u1ebft h\u1ea1n (401). Vui l\u00f2ng b\u1ea5m K\u1ebft n\u1ed1i l\u1ea1i.", "warning");
      } else {
        U().showToast("Sao l\u01b0u th\u1ea5t b\u1ea1i: " + (e.message || "Kh\u00f4ng x\u00e1c \u0111\u1ecbnh"), "error");
      }
    } finally {
      cs.driveBusy = false;
      renderBackupPage();
    }
  }

  async function restoreFromGoogleDrive(mode) {
    if (cs.driveBusy) return;
    cs.driveBusy = true;
    renderBackupPage();
    try {
      const token = await requestDriveToken();
      const folder = await getOrCreateUserDriveFolder(token);
      let existing = await findDriveBackupFile(token, folder.id);
      if (!existing) {
        // Fallback: t\u00ecm b\u1ea3n sao l\u01b0u c\u0169 n\u1eb1m ngo\u00e0i th\u01b0 m\u1ee5c n\u1ebfu c\u00f3
        existing = await findDriveBackupFile(token, "");
      }
      if (!existing) {
        U().showToast("Kh\u00f4ng t\u00ecm th\u1ea5y file " + DRIVE_BACKUP_NAME + " trong th\u01b0 m\u1ee5c \"" + folder.name + "\" tr\u00ean Google Drive.", "warning");
        return;
      }
      const res = await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(existing.id) + "?alt=media", {
        headers: { Authorization: "Bearer " + token }
      });
      if (res.status === 401) { cs.driveToken = ""; cs.driveTokenExp = 0; throw new Error("TOKEN_EXPIRED"); }
      if (!res.ok) throw new Error("Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c d\u1eef li\u1ec7u t\u1eeb Google Drive (HTTP " + res.status + ")");
      const data = await res.json();
      if (applyBackupPayload(data, mode)) {
        U().showToast("\u0110\u00e3 kh\u00f4i ph\u1ee5c d\u1eef li\u1ec7u t\u1eeb \"" + folder.name + "\" th\u00e0nh c\u00f4ng (" + (mode === "replace" ? "Ghi \u0111\u00e8" : "G\u1ed9p th\u00eam") + ")!", "success");
      }
    } catch (e) {
      if (e.message === "UNCONFIGURED") {
        U().showToast("Ch\u01b0a thay \"YOUR_GOOGLE_CLIENT_ID\" trong cloud-share-pdf.js b\u1eb1ng OAuth Client ID t\u1eeb Google Cloud Console.", "warning");
      } else if (e.message === "TOKEN_EXPIRED") {
        U().showToast("Phi\u00ean Google Drive \u0111\u00e3 h\u1ebft h\u1ea1n (401). Vui l\u00f2ng k\u1ebft n\u1ed1i l\u1ea1i.", "warning");
      } else {
        U().showToast("Kh\u00f4i ph\u1ee5c th\u1ea5t b\u1ea1i: " + (e.message || "Kh\u00f4ng x\u00e1c \u0111\u1ecbnh"), "error");
      }
    } finally {
      cs.driveBusy = false;
      renderBackupPage();
    }
  }

  /* ==================== LAYER 2: OFFLINE JSON BACKUP ==================== */
  function exportJsonBackup() {
    try {
      const payload = buildBackupPayload();
      const fname = "AI_Tutor_Backup_" + dateStamp() + ".json";
      U().downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" }), fname);
      U().showToast("\u0110\u00e3 t\u1ea3i file sao l\u01b0u " + fname, "success");
    } catch (e) { U().showToast("Kh\u00f4ng th\u1ec3 xu\u1ea5t file sao l\u01b0u.", "error"); }
  }

  function importJsonBackupFile(file, mode) {
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = function () { U().showToast("Kh\u00f4ng th\u1ec3 \u0111\u1ecdc file sao l\u01b0u.", "error"); };
    reader.onload = function (ev) {
      try {
        const parsed = JSON.parse(String(ev.target.result || ""));
        if (!validateBackupPayload(parsed)) {
          U().showToast("File JSON kh\u00f4ng \u0111\u00fang \u0111\u1ecbnh d\u1ea1ng sao l\u01b0u c\u1ee7a AI Tutor.", "error");
          return;
        }
        const deckCnt = Array.isArray(parsed.exam_sets) ? parsed.exam_sets.length : 0;
        const doApply = function () {
          if (applyBackupPayload(parsed, mode)) {
            U().showToast("\u0110\u00e3 kh\u00f4i ph\u1ee5c " + deckCnt + " b\u1ed9 \u0111\u1ec1 v\u00e0 d\u1eef li\u1ec7u h\u1ecdc t\u1eadp th\u00e0nh c\u00f4ng!", "success");
            renderBackupPage();
          }
        };
        if (mode === "replace") {
          U().showConfirm("Ghi \u0111\u00e8 d\u1eef li\u1ec7u hi\u1ec7n t\u1ea1i", "Ch\u1ebf \u0111\u1ed9 Ghi \u0111\u00e8 s\u1ebd thay th\u1ebf to\u00e0n b\u1ed9 b\u1ed9 \u0111\u1ec1 v\u00e0 ti\u1ebfn \u0111\u1ed9 hi\u1ec7n t\u1ea1i b\u1eb1ng d\u1eef li\u1ec7u t\u1eeb file (" + deckCnt + " b\u1ed9 \u0111\u1ec1). Ti\u1ebfp t\u1ee5c?", doApply);
        } else doApply();
      } catch (e) { U().showToast("File JSON b\u1ecb l\u1ed7i c\u00fa ph\u00e1p.", "error"); }
    };
    reader.readAsText(file, "UTF-8");
  }

  /* ==================== BACKUP & RESTORE PAGE UI ==================== */
  function renderBackupPage() {
    const root = U().$("backupRoot");
    if (!root) return;
    const lastDrive = (function () { try { return localStorage.getItem(DRIVE_LAST_KEY) || ""; } catch (e) { return ""; } })();
    const connected = !!(cs.driveToken && Date.now() < cs.driveTokenExp - 30000);
    const configured = isDriveClientConfigured();
    const deckCount = U().loadArr(U().KEYS.decks).length;
    const mkCount = Object.keys(U().loadObj(U().KEYS.mistakes)).length;
    const histCount = U().loadArr(U().KEYS.history).length;
    const vocabObj = (typeof window !== "undefined" && window.VocabStudio && typeof window.VocabStudio.exportBackupData === "function")
      ? window.VocabStudio.exportBackupData()
      : U().loadJSON("vocabStudio.v2", null);
    const vocabCount = (vocabObj && Array.isArray(vocabObj.words)) ? vocabObj.words.filter(function (w) { return !w.deleted; }).length : 110;

    const userEmail = U().state.user && U().state.user.email ? U().state.user.email : "email-cua-ban";
    const folderDisplay = "AI Tutor - " + userEmail;
    const usedKb = Math.round((getLocalStorageUsageBytes() * 2) / 1024);
    const usedPct = Math.min(100, Math.round((usedKb / 5120) * 100));

    root.innerHTML =
      '<div class="api-wrap">' +
        '<section class="panel">' +
          '<div class="panel-head"><div><h2>Sao lưu &amp; Khôi phục dữ liệu (3 Lớp)</h2>' +
          '<p class="muted" style="margin:2px 0 0;font-size:.84rem">Dữ liệu hiện có: <strong>' + deckCount + '</strong> bộ đề · <strong>' + vocabCount + '</strong> từ vựng (Vocab Studio) · <strong>' + mkCount + '</strong> câu sai · <strong>' + histCount + '</strong> lịch sử thi.</p>' +
          '<p class="muted" style="margin:4px 0 0;font-size:.8rem">Bộ nhớ trình duyệt: <strong>' + usedKb.toLocaleString("vi-VN") + ' KB / ~5.120 KB</strong> (' + usedPct + '%)</p></div>' +
          '<div class="deck-actions"><span class="badge badge-ok">' + U().esc(cs.lastSyncText) + '</span>' +
          '<button type="button" class="btn btn-outline btn-sm" data-bact="clear-cache">Dọn bộ nhớ đệm</button></div></div>' +

          '<div class="radio-group" style="margin-bottom:14px"><legend style="font-weight:700;font-size:.84rem">Chế độ khi khôi phục dữ liệu</legend>' +
            '<label class="check-row"><input type="radio" name="restoreMode" value="merge"' + (cs.restoreMode === "merge" ? " checked" : "") + '> <strong>Gộp thêm (Merge)</strong> – Giữ bộ đề hiện có và thêm bộ đề mới từ bản sao lưu</label>' +
            '<label class="check-row"><input type="radio" name="restoreMode" value="replace"' + (cs.restoreMode === "replace" ? " checked" : "") + '> <strong>Ghi đè (Replace)</strong> – Thay thế toàn bộ dữ liệu trên trình duyệt bằng bản sao lưu</label>' +
          '</div>' +

          /* Google Drive Card */
          '<div class="deck-row" style="margin-bottom:14px">' +
            '<div class="deck-title-line"><span class="deck-title">1. Google Drive cá nhân</span>' +
            '<span class="badge ' + (connected ? "badge-ok" : "badge-warn") + '">' + (connected ? "Đã kết nối" : "Chưa kết nối") + '</span></div>' +
            '<p class="muted" style="margin:2px 0 0;font-size:.8rem;overflow-wrap:anywhere"><code>' + U().esc(folderDisplay) + '</code> / <code>' + DRIVE_BACKUP_NAME + '</code></p>' +
            '<p class="muted" style="margin:4px 0 0;font-size:.82rem">Tự động tạo thư mục riêng và ghi đè duy nhất 1 file sao lưu bằng quyền <code>drive.file</code>.' +
              (lastDrive ? ' Lần sao lưu gần nhất: <strong>' + U().esc(U().fmtDateTime(lastDrive)) + '</strong>.' : '') + '</p>' +
            (!configured ? '<div class="pending-banner" style="margin:6px 0;font-size:.8rem">Đang dùng placeholder <code>YOUR_GOOGLE_CLIENT_ID</code>. Hãy dán OAuth Client ID từ Google Cloud Console vào dòng 6 của <code>cloud-share-pdf.js</code> để bật Google Drive.</div>' : "") +
            '<div class="deck-actions">' +
              '<button type="button" class="btn btn-outline btn-sm" data-bact="drive-connect"' + (cs.driveBusy ? " disabled" : "") + '>' + (connected ? "Kết nối lại Drive" : "Kết nối Google Drive") + '</button>' +
              '<button type="button" class="btn btn-primary btn-sm" data-bact="drive-backup"' + (cs.driveBusy ? " disabled" : "") + '>' + (cs.driveBusy ? '<span class="spinner"></span>Đang xử lý...' : "Sao lưu lên Google Drive") + '</button>' +
              '<button type="button" class="btn btn-emerald btn-sm" data-bact="drive-restore"' + (cs.driveBusy ? " disabled" : "") + '>Khôi phục từ Google Drive</button>' +
            '</div>' +
          '</div>' +

          /* Offline JSON Card */
          '<div class="deck-row" style="margin-bottom:14px">' +
            '<div class="deck-title-line"><span class="deck-title">2. Sao lưu &amp; Khôi phục ngoại tuyến (.json)</span><span class="badge">Hoạt động 100% Offline</span></div>' +
            '<p class="muted" style="margin:0;font-size:.82rem">Tải về máy tính/điện thoại file <code>AI_Tutor_Backup_' + dateStamp() + '.json</code> để lưu trữ an toàn hoặc chuyển sang thiết bị khác.</p>' +
            '<div class="deck-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" data-bact="json-export">Xuất file sao lưu (.json)</button>' +
              '<label class="btn btn-outline btn-sm file-btn">Khôi phục từ file (.json)<input type="file" id="jsonRestoreFile" accept=".json,application/json" hidden></label>' +
            '</div>' +
          '</div>' +

          /* Cloud Sync Layer Info */
          '<div class="deck-row">' +
            '<div class="deck-title-line"><span class="deck-title">3. Lớp đồng bộ Cloud &amp; IndexedDB tự động</span>' +
            '<span class="badge badge-ok">' + (U().state.backendOnline ? "Server cục bộ + IndexedDB" : "IndexedDB + localStorage") + '</span></div>' +
            '<p class="muted" style="margin:0;font-size:.82rem">Dịch vụ <code>cloudStorageService</code> tự động đồng bộ nền theo tài khoản Google và giữ bản dự phòng trong IndexedDB.</p>' +
            '<div class="deck-actions"><button type="button" class="btn btn-outline btn-sm" data-bact="cloud-sync-now">Đồng bộ ngay</button></div>' +
          '</div>' +
        '</section>' +
      '</div>';
    if (typeof U().applyI18n === "function") U().applyI18n(root);

    if (!cs.backupMounted) {
      cs.backupMounted = true;
      root.addEventListener("click", function (e) {
        const b = e.target.closest ? e.target.closest("[data-bact]") : null;
        if (!b || b.disabled) return;
        const act = b.getAttribute("data-bact");
        if (act === "drive-connect") connectGoogleDrive();
        else if (act === "drive-backup") backupToGoogleDrive();
        else if (act === "drive-restore") restoreFromGoogleDrive(cs.restoreMode);
        else if (act === "json-export") exportJsonBackup();
        else if (act === "clear-cache") {
          const freedBytes = reclaimStaleStorage(true);
          const freedKb = Math.round((freedBytes * 2) / 1024);
          U().showToast(freedKb > 0 ? ("Đã dọn " + freedKb.toLocaleString("vi-VN") + " KB bộ nhớ đệm (giữ nguyên toàn bộ đề & từ vựng).") : "Bộ nhớ đệm đã sạch.", "success");
          renderBackupPage();
        }
        else if (act === "cloud-sync-now") {
          cloudStorageService.pull().then(function (pullRes) {
            if (pullRes && pullRes.ok === false) {
              if (pullRes.code !== "STORAGE_QUOTA") {
                U().showToast("Đồng bộ Cloud thất bại: " + (pullRes.error || "Không thể tải bản sao mới nhất từ Cloud."), "error");
              }
              renderBackupPage();
              return null;
            }
            return cloudStorageService.push();
          }).then(function (r) {
            if (!r) return;
            if (r.ok) {
              U().showToast("Đã đồng bộ dữ liệu (học sinh, bộ đề & lịch sử) lên Cloud thành công.", "success");
            } else if (r.skipped) {
              U().showToast("Đã kiểm tra và bảo vệ dữ liệu Cloud.", "info");
            } else {
              U().showToast("Đồng bộ Cloud thất bại: " + (r.error || "Lỗi mạng"), "error");
            }
            renderBackupPage();
          });
        }
      });
      root.addEventListener("change", function (e) {
        if (e.target && e.target.name === "restoreMode") cs.restoreMode = e.target.value;
        else if (e.target && e.target.id === "jsonRestoreFile") {
          const f = e.target.files && e.target.files[0];
          if (f) importJsonBackupFile(f, cs.restoreMode);
          e.target.value = "";
        }
      });
    }
  }

  /* ==================== PART 3: SHARE DECK (LINK / SHORT CODE / QR) ==================== */
  function encodeSharedDeck(deck) {
    try {
      const compact = {
        t: deck.title,
        g: deck.tag || "",
        q: deck.questions.map(function (q) {
          return [q.text, q.type === "multiple" ? 1 : 0, q.options, q.correct, q.time ?? 30, q.image || "", q.explanation || "", q];
        })
      };
      const bytes = new TextEncoder().encode(JSON.stringify(compact));
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    } catch (e) { return ""; }
  }

  function decodeSharedDeck(encoded) {
    try {
      let b64 = String(encoded || "").replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4 !== 0) b64 += "=";
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const c = JSON.parse(new TextDecoder().decode(bytes));
      if (!c || !Array.isArray(c.q) || c.q.length === 0) return null;
      return {
        id: "shared_" + Date.now(),
        title: String(c.t || "B\u1ed9 \u0111\u1ec1 \u0111\u01b0\u1ee3c chia s\u1ebb"),
        tag: String(c.g || "Chia s\u1ebb"),
        questions: c.q.map(function (row, idx) {
          if (row[7] && typeof row[7]==="object") return row[7];
          return {
            id: "sq_" + idx,
            text: String(row[0] || ""),
            type: row[1] === 1 ? "multiple" : "single",
            options: Array.isArray(row[2]) ? row[2] : [],
            correct: Array.isArray(row[3]) ? row[3] : [0],
            time: Number(row[4]) || 30,
            image: String(row[5] || ""),
            explanation: String(row[6] || "")
          };
        })
      };
    } catch (e) { return null; }
  }

  function sanitizeQuizPayloadForSave(deck, code, isPublic) {
    // Preserve all unknown legacy fields while normalizing safe optional fields
    return Object.assign({}, deck, {
      id: String(deck.id || ("qz_" + Date.now())),
      title: String(deck.title || "Quiz kh\u00f4ng t\u00ean").trim().slice(0, 300),
      tag: String(deck.tag || "T\u1ed5ng h\u1ee3p").trim().slice(0, 120),
      isPublic: isPublic !== false,
      shareCode: code || deck.shareCode || "",
      questions: (Array.isArray(deck.questions) ? deck.questions : []).map(function (q, i) {
        return Object.assign({}, q, {
          id: q.id || ("sq_" + i),
          text: String(q.text || "").trim(),
          type: q.type === "multiple" || q.type === "Checkbox" ? "multiple" : "single",
          options: Array.isArray(q.options) ? q.options.map(function (o) { return String(o == null ? "" : o); }) : [],
          correct: Array.isArray(q.correct) ? q.correct.slice() : [],
          time: Number.isFinite(Number(q.time)) ? Number(q.time) : 30,
          image: String(q.image || "").trim(),
          explanation: String(q.explanation || "").trim()
        });
      })
    });
  }

  function syncLocalQuizVisibility(quizId, shareCode, isPublic) {
    try {
      const list = U().loadArr(U().KEYS.quizzes);
      let changed = false;
      list.forEach(function (item) {
        if (item && ((quizId && item.id === quizId) || (shareCode && item.shareCode === shareCode))) {
          item.isPublic = isPublic;
          if (shareCode) item.shareCode = shareCode;
          item.updatedAt = new Date().toISOString();
          changed = true;
        }
      });
      if (changed) U().saveJSON(U().KEYS.quizzes, list);
      const localShares = U().loadObj(SHARES_KEY);
      if (shareCode && localShares[shareCode]) {
        localShares[shareCode].isPublic = isPublic;
        if (localShares[shareCode].deck) localShares[shareCode].deck.isPublic = isPublic;
        U().saveJSON(SHARES_KEY, localShares);
      }
    } catch (e) { /* ignore */ }
  }

  async function updateQuizVisibility(code, isPublic, quizId) {
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) {
      syncLocalQuizVisibility(quizId, "", isPublic);
      return { ok: true, isPublic: isPublic };
    }
    const u = U().state.user;
    const hdr = { "Content-Type": "application/json" };
    if (u && u.email) hdr["X-User-Email"] = u.email;
    if (u && u.credential) hdr["Authorization"] = "Bearer " + u.credential;

    if (U().state.backendOnline) {
      const res = await fetch("/api/shares/" + encodeURIComponent(cleanCode), {
        method: "PATCH",
        headers: hdr,
        body: JSON.stringify({ isPublic: !!isPublic })
      });
      const j = await res.json().catch(function () { return {}; });
      if (!res.ok) {
        throw new Error(j.error || ("Kh\u00f4ng th\u1ec3 c\u1eadp nh\u1eadt quy\u1ec1n truy c\u1eadp (HTTP " + res.status + ")"));
      }
      syncLocalQuizVisibility(quizId, cleanCode, !!isPublic);
      return { ok: true, code: cleanCode, isPublic: !!isPublic, updatedAt: j.updatedAt };
    }
    syncLocalQuizVisibility(quizId, cleanCode, !!isPublic);
    return { ok: true, code: cleanCode, isPublic: !!isPublic, offline: true };
  }

  function showSharePersistErrorModal(deck, errMsg) {
    const host = U().$("extraModals");
    if (!host) return;
    host.innerHTML =
      '<div class="modal-overlay" id="shareErrModal" role="alertdialog" aria-modal="true"><div class="modal modal-sm">' +
        '<h3>⚠️ Kh\u00f4ng th\u1ec3 l\u01b0u &amp; t\u1ea1o li\u00ean k\u1ebft chia s\u1ebb</h3>' +
        '<p class="muted" style="font-size:.86rem">' + U().esc(errMsg || "L\u1ed7i k\u1ebft n\u1ed1i m\u00e1y ch\u1ee7.") + '</p>' +
        '<p class="muted" style="font-size:.8rem">D\u1eef li\u1ec7u Quiz c\u1ee7a b\u1ea1n v\u1eabn \u0111\u01b0\u1ee3c b\u1ea3o to\u00e0n an to\u00e0n tr\u00ean tr\u00ecnh duy\u1ec7t. H\u1ec7 th\u1ed1ng kh\u00f4ng t\u1ea1o link gi\u1ea3 khi ch\u01b0a x\u00e1c nh\u1eadn l\u01b0u th\u00e0nh c\u00f4ng.</p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-outline" id="shareErrClose">\u0110\u00f3ng</button>' +
          '<button type="button" class="btn btn-primary" id="shareErrRetry">🔄 Th\u1eed l\u1ea1i</button>' +
        '</div>' +
      '</div></div>';
    U().on("shareErrClose", "click", function () { host.innerHTML = ""; });
    U().on("shareErrRetry", "click", function () { host.innerHTML = ""; openShareModal(deck); });
  }

  async function openShareModal(deck) {
    if(!(await Features.ensure("qr")))return;
    if (!deck || !Array.isArray(deck.questions) || deck.questions.length === 0) {
      U().showToast("B\u1ed9 \u0111\u1ec1 ch\u01b0a c\u00f3 c\u00e2u h\u1ecfi \u0111\u1ec3 chia s\u1ebb.", "warning");
      return;
    }
    const localShares = U().loadObj(SHARES_KEY);
    const existingCode = deck.shareCode || Object.keys(localShares).find(function (k) {
      return localShares[k] && localShares[k].deck && localShares[k].deck.id === deck.id;
    });
    let code = existingCode || ("AIT-" + Math.floor(1000 + Math.random() * 9000));
    let isPublic = typeof deck.isPublic === "boolean" ? deck.isPublic : true;
    const sanitized = sanitizeQuizPayloadForSave(deck, code, isPublic);

    // Mandatory persistence step BEFORE generating Share URL
    if (U().state.backendOnline) {
      try {
        const u = U().state.user;
        const hdr = { "Content-Type": "application/json", "X-User-Email": u ? u.email : "" };
        if (u && u.credential) hdr["Authorization"] = "Bearer " + u.credential;
        const res = await fetch("/api/shares", {
          method: "POST",
          headers: hdr,
          body: JSON.stringify({ code: code, isPublic: isPublic, deck: sanitized })
        });
        const j = await res.json().catch(function () { return {}; });
        if (!res.ok || !j.ok) {
          showSharePersistErrorModal(deck, j.error || ("M\u00e1y ch\u1ee7 t\u1eeb ch\u1ed1i l\u01b0u Quiz (HTTP " + res.status + ")."));
          return;
        }
        if (j.code) code = j.code;
        if (typeof j.isPublic === "boolean") isPublic = j.isPublic;
      } catch (netErr) {
        showSharePersistErrorModal(deck, "Kh\u00f4ng th\u1ec3 k\u1ebft n\u1ed1i m\u00e1y ch\u1ee7 \u0111\u1ec3 x\u00e1c nh\u1eadn l\u01b0u Quiz: " + (netErr.message || "Network Error"));
        return;
      }
    }

    sanitized.shareCode = code;
    sanitized.isPublic = isPublic;
    deck.shareCode = code;
    deck.isPublic = isPublic;
    localShares[code] = { code: code, isPublic: isPublic, deck: sanitized, createdAt: new Date().toISOString() };
    U().saveJSON(SHARES_KEY, localShares);
    syncLocalQuizVisibility(deck.id, code, isPublic);

    const origin = window.location.origin && window.location.origin !== "null" ? window.location.origin : "";
    const compressed = encodeSharedDeck(sanitized);
    const includeHash = isPublic && compressed && compressed.length < 14000;
    const shareUrl = origin + "/quiz?code=" + encodeURIComponent(code) + (includeHash ? ("#d=" + compressed) : "");
    const qrTarget = origin + "/quiz?code=" + encodeURIComponent(code) + (includeHash && compressed.length < 1500 ? ("#d=" + compressed) : "");
    const qr=window.qrcode(0,"M");
    qr.addData(qrTarget);
    qr.make();
    const n=qr.getModuleCount(),canvas=document.createElement("canvas");
    canvas.width=canvas.height=(n+8)*6;
    const pen=canvas.getContext("2d");
    pen.fillStyle="#fff";pen.fillRect(0,0,canvas.width,canvas.height);
    pen.fillStyle="#000";
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))pen.fillRect((x+4)*6,(y+4)*6,6,6);
    const qrImgUrl=canvas.toDataURL("image/png");

    const host = U().$("extraModals");
    if (!host) return;
    host.innerHTML =
      '<div class="modal-overlay" id="shareModal" role="dialog" aria-modal="true"><div class="modal modal-lg">' +
        '<h3>🔗 Chia s\u1ebb &amp; Xu\u1ea5t b\u1ea3n Quiz: ' + U().esc(sanitized.title) + '</h3>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:var(--bg2);border:1px solid var(--border);margin-bottom:12px">' +
          '<div style="font-size:.84rem"><strong>Quy\u1ec1n truy c\u1eadp (Visibility):</strong> <span id="shareVisBadge" class="badge ' + (isPublic ? "badge-ok" : "badge-warn") + '">' + (isPublic ? "🌐 Public" : "🔒 Private") + '</span></div>' +
          '<select id="shareVisSelect" style="padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--text);font-size:.82rem;font-weight:700">' +
            '<option value="public"' + (isPublic ? " selected" : "") + '>🌐 Public (M\u1ecdi ng\u01b0\u1eddi c\u00f3 link \u0111\u1ec1u l\u00e0m \u0111\u01b0\u1ee3c)</option>' +
            '<option value="private"' + (!isPublic ? " selected" : "") + '>🔒 Private (Ch\u1ec9 m\u00ecnh b\u1ea1n xem \u0111\u01b0\u1ee3c)</option>' +
          '</select>' +
        '</div>' +
        '<div id="sharePrivateNotice" class="pending-banner' + (isPublic ? " hidden" : "") + '" style="margin-bottom:12px;display:' + (isPublic ? "none" : "flex") + ';align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">' +
          '<span>🔒 Quiz n\u00e0y \u0111ang \u1edf ch\u1ebf \u0111\u1ed9 <strong>Private</strong>. Ng\u01b0\u1eddi kh\u00e1c m\u1edf link s\u1ebd th\u1ea5y th\u00f4ng b\u00e1o ri\u00eang t\u01b0.</span>' +
          '<button type="button" class="btn btn-emerald btn-sm" id="shareSwitchPublicCopy">🌐 Switch to Public &amp; Copy Link</button>' +
        '</div>' +
        '<div class="checkout-grid">' +
          '<div class="qr-box" style="flex-direction:column;gap:8px">' +
            '<img id="shareQrImg" src="' + U().esc(qrImgUrl) + '" alt="M\u00e3 QR chia s\u1ebb \u0111\u1ec1" crossorigin="anonymous">' +
            '<button type="button" class="btn btn-outline btn-sm" id="shareDownQrBtn">⬇ T\u1ea3i m\u00e3 QR</button>' +
          '</div>' +
          '<div>' +
            '<div class="field"><span>M\u00e3 \u0111\u1ec1 ng\u1eafn</span>' +
              '<div class="voucher-row"><input type="text" id="shareCodeOut" value="' + U().esc(code) + '" readonly style="font-weight:800;font-size:1.05rem;letter-spacing:.08em"><button type="button" class="btn btn-primary btn-sm" id="shareCopyCode">Sao ch\u00e9p M\u00e3 \u0111\u1ec1</button></div>' +
            '</div>' +
            '<div class="field"><span>\u0110\u01b0\u1eddng d\u1eabn tr\u1ef1c ti\u1ebfp</span>' +
              '<div class="voucher-row"><input type="text" id="shareUrlOut" value="' + U().esc(shareUrl) + '" readonly><button type="button" class="btn btn-emerald btn-sm" id="shareCopyUrl">Sao ch\u00e9p Link</button></div>' +
            '</div>' +
            '<p class="muted" style="font-size:.78rem;margin:10px 0 0">B\u1ed9 \u0111\u1ec1 g\u1ed3m <strong>' + sanitized.questions.length + ' c\u00e2u h\u1ecfi</strong> \u0111\u00e3 x\u00e1c nh\u1eadn l\u01b0u th\u00e0nh c\u00f4ng.</p>' +
          '</div>' +
        '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-primary" id="shareCloseBtn">\u0110\u00f3ng</button></div>' +
      '</div></div>';
    if (typeof U().applyI18n === "function") U().applyI18n(host);

    U().on("shareCloseBtn", "click", function () { host.innerHTML = ""; });
    U().on("shareCopyCode", "click", function () { U().copyText(code, "m\u00e3 \u0111\u1ec1 " + code); });
    U().on("shareCopyUrl", "click", function () { U().copyText(shareUrl, "\u0111\u01b0\u1eddng d\u1eabn chia s\u1ebb"); });
    U().on("shareVisSelect", "change", async function (ev) {
      const wantPublic = ev.target.value === "public";
      ev.target.disabled = true;
      try {
        await updateQuizVisibility(code, wantPublic, deck.id);
        isPublic = wantPublic;
        deck.isPublic = wantPublic;
        const badge = U().$("shareVisBadge");
        if (badge) {
          badge.textContent = wantPublic ? "🌐 Public" : "🔒 Private";
          badge.className = "badge " + (wantPublic ? "badge-ok" : "badge-warn");
        }
        const notice = U().$("sharePrivateNotice");
        if (notice) notice.style.display = wantPublic ? "none" : "flex";
        U().showToast("\u0110\u00e3 c\u1eadp nh\u1eadt tr\u1ea1ng th\u00e1i Quiz: " + (wantPublic ? "🌐 Public" : "🔒 Private"), "success");
        if (window.UETStudio && typeof window.UETStudio.render === "function") window.UETStudio.render();
      } catch (err) {
        ev.target.value = isPublic ? "public" : "private";
        U().showToast(err.message || "C\u1eadp nh\u1eadt tr\u1ea1ng th\u00e1i th\u1ea5t b\u1ea1i.", "error");
      } finally {
        ev.target.disabled = false;
      }
    });
    U().on("shareSwitchPublicCopy", "click", async function (ev) {
      ev.target.disabled = true;
      try {
        await updateQuizVisibility(code, true, deck.id);
        isPublic = true;
        deck.isPublic = true;
        const sel = U().$("shareVisSelect");
        if (sel) sel.value = "public";
        const badge = U().$("shareVisBadge");
        if (badge) { badge.textContent = "🌐 Public"; badge.className = "badge badge-ok"; }
        const notice = U().$("sharePrivateNotice");
        if (notice) notice.style.display = "none";
        U().copyText(shareUrl, "\u0111\u01b0\u1eddng d\u1eabn chia s\u1ebb");
        U().showToast("\u0110\u00e3 chuy\u1ec3n sang 🌐 Public v\u00e0 sao ch\u00e9p Link!", "success");
        if (window.UETStudio && typeof window.UETStudio.render === "function") window.UETStudio.render();
      } catch (err) {
        U().showToast(err.message || "Kh\u00f4ng th\u1ec3 chuy\u1ec3n sang Public.", "error");
      } finally {
        ev.target.disabled = false;
      }
    });
    U().on("shareDownQrBtn", "click", async function () {
      try {
        const resp = await fetch(qrImgUrl);
        const blob = await resp.blob();
        U().downloadBlob(blob, "QR_" + code + ".png");
        U().showToast("\u0110\u00e3 t\u1ea3i m\u00e3 QR " + code + ".png", "success");
      } catch (e) {
        window.open(qrImgUrl, "_blank", "noopener,noreferrer");
      }
    });
  }

  function renderQuizLoadError(stateCode, detailMsg, retryCode) {
    const titles = {
      QUIZ_NOT_FOUND: "🔍 Quiz Not Found",
      QUIZ_PRIVATE: "🔒 This Quiz is Private",
      NETWORK_ERROR: "📡 Network Error – Retry",
      UNABLE_TO_LOAD: "⚠️ Unable to Load Quiz"
    };
    const descs = {
      QUIZ_NOT_FOUND: "Kh\u00f4ng t\u00ecm th\u1ea5y Quiz v\u1edbi m\u00e3 n\u00e0y. Vui l\u00f2ng ki\u1ec3m tra l\u1ea1i \u0111\u01b0\u1eddng d\u1eabn ho\u1eb7c m\u00e3 chia s\u1ebb.",
      QUIZ_PRIVATE: "Quiz n\u00e0y \u0111ang \u0111\u01b0\u1ee3c \u0111\u1eb7t \u1edf ch\u1ebf \u0111\u1ed9 Ri\u00eang t\u01b0 (Private). H\u00e3y \u0111\u0103ng nh\u1eadp b\u1eb1ng t\u00e0i kho\u1ea3n ch\u1ee7 s\u1edf h\u1eefu ho\u1eb7c nh\u1edd t\u00e1c gi\u1ea3 chuy\u1ec3n sang Public.",
      NETWORK_ERROR: "Kh\u00f4ng th\u1ec3 k\u1ebft n\u1ed1i m\u00e1y ch\u1ee7 \u0111\u1ec3 t\u1ea3i Quiz. Vui l\u00f2ng ki\u1ec3m tra m\u1ea1ng v\u00e0 th\u1eed l\u1ea1i.",
      UNABLE_TO_LOAD: "D\u1eef li\u1ec7u Quiz kh\u00f4ng h\u1ee3p l\u1ec7 ho\u1eb7c kh\u00f4ng th\u1ec3 gi\u1ea3i m\u00e3."
    };
    const title = titles[stateCode] || titles.UNABLE_TO_LOAD;
    const desc = detailMsg || descs[stateCode] || descs.UNABLE_TO_LOAD;
    if (!U().state.user && typeof U().enterGuestShareMode === "function") {
      U().enterGuestShareMode();
    }
    if (typeof U().showTab === "function") U().showTab("studio");
    const root = U().$("studioRoot");
    if (root) {
      root.innerHTML =
        '<div class="panel" style="max-width:560px;margin:28px auto;text-align:center;padding:28px 22px">' +
          '<h2 style="margin:0 0 8px">' + U().esc(title) + '</h2>' +
          '<p class="muted" style="margin:0 0 18px;font-size:.9rem;line-height:1.6">' + U().esc(desc) + '</p>' +
          '<div class="deck-actions" style="justify-content:center">' +
            (stateCode === "NETWORK_ERROR" ? '<button type="button" class="btn btn-primary" id="quizErrRetryBtn">🔄 Th\u1eed l\u1ea1i (Retry)</button>' : '') +
            '<button type="button" class="btn btn-outline" id="quizErrHomeBtn">🏠 V\u1ec1 trang ch\u1ee7</button>' +
          '</div>' +
        '</div>';
      U().on("quizErrRetryBtn", "click", function () { resolveAndOpenShare(retryCode || ""); });
      U().on("quizErrHomeBtn", "click", function () { U().showTab("dashboard"); });
    }
    U().showToast(title, stateCode === "QUIZ_PRIVATE" ? "warning" : "error");
  }

  async function resolveAndOpenShare(inputCodeOrEmpty) {
    let code = String(inputCodeOrEmpty || "").trim().toUpperCase();
    let hashData = "";
    if (!code) {
      const params = new URLSearchParams(window.location.search);
      code = (params.get("quiz") || params.get("code") || params.get("share") || "").trim().toUpperCase();
      if (!code) {
        const pathMatch = String(window.location.pathname || "").match(/^\/quiz\/([^/?#]+)/i);
        if (pathMatch) code = decodeURIComponent(pathMatch[1]).trim().toUpperCase();
      }
      const m = String(window.location.hash || "").match(/d=([^&]+)/);
      if (m) hashData = m[1];
    }
    if (!code && !hashData) return false;

    let deck = null;
    let errorKind = "";
    if (code) {
      // 1. Try server/Supabase /api/shares/:code with auth headers if signed in
      try {
        const u = U().state.user;
        const hdr = {};
        if (u && u.email) hdr["X-User-Email"] = u.email;
        if (u && u.credential) hdr["Authorization"] = "Bearer " + u.credential;
        const res = await fetch("/api/shares/" + encodeURIComponent(code), { headers: hdr });
        if (res.ok) {
          const j = await res.json();
          if (j && j.share && j.share.deck) deck = j.share.deck;
        } else if (res.status === 403) {
          renderQuizLoadError("QUIZ_PRIVATE", "", code);
          return false;
        } else if (res.status === 404) {
          errorKind = "QUIZ_NOT_FOUND";
        } else if (res.status >= 500) {
          errorKind = "NETWORK_ERROR";
        }
      } catch (e) {
        errorKind = "NETWORK_ERROR";
      }
      // 2. Try localStorage cache
      if (!deck && errorKind !== "QUIZ_PRIVATE") {
        const localShares = U().loadObj(SHARES_KEY);
        if (localShares[code] && localShares[code].deck) {
          const entry = localShares[code];
          if (entry.isPublic === false) {
            const u = U().state.user;
            if (!u) {
              renderQuizLoadError("QUIZ_PRIVATE", "", code);
              return false;
            }
          }
          deck = entry.deck;
        }
      }
    }
    // 3. Fallback compressed URL payload (works in incognito tabs without server!)
    if (!deck && hashData) deck = decodeSharedDeck(hashData);

    if (!deck || !Array.isArray(deck.questions) || deck.questions.length === 0) {
      renderQuizLoadError(errorKind || (hashData ? "UNABLE_TO_LOAD" : "QUIZ_NOT_FOUND"), "", code);
      return false;
    }

    // Enter Guest Share Mode if not logged in so incognito users can play immediately!
    if (!U().state.user && typeof U().enterGuestShareMode === "function") {
      U().enterGuestShareMode();
    }
    if(!(await Features.ensure("studio")))return false;
    if (window.UETStudio && typeof window.UETStudio.openLobbyFromDeck === "function") {
      window.UETStudio.openLobbyFromDeck(deck);
      U().showToast("\u0110\u00e3 m\u1edf b\u1ed9 \u0111\u1ec1 \"" + deck.title + "\" (" + deck.questions.length + " c\u00e2u). S\u1eb5n s\u00e0ng l\u00e0m b\u00e0i!", "success");
      return true;
    }
    renderQuizLoadError("UNABLE_TO_LOAD", "", code);
    return false;
  }

  /* ==================== PART 4: PRINT-READY PDF EXPORT ==================== */
  function openPdfModal(deck) {
    if (!deck || !Array.isArray(deck.questions) || deck.questions.length === 0) {
      U().showToast("B\u1ed9 \u0111\u1ec1 ch\u01b0a c\u00f3 c\u00e2u h\u1ecfi \u0111\u1ec3 xu\u1ea5t PDF.", "warning");
      return;
    }
    const host = U().$("extraModals");
    if (!host) return;
    host.innerHTML =
      '<div class="modal-overlay" id="pdfModal" role="dialog" aria-modal="true"><div class="modal">' +
        '<h3>🖨️ Xu\u1ea5t \u0111\u1ec1 thi ra PDF (Chu\u1ea9n kh\u1ed5 A4)</h3>' +
        '<p class="muted" style="margin-top:0;font-size:.84rem">' + U().esc(deck.title) + ' • <strong>' + deck.questions.length + ' c\u00e2u h\u1ecfi</strong></p>' +
        '<fieldset class="radio-group"><legend style="font-weight:700;font-size:.84rem">Ch\u1ebf \u0111\u1ed9 xu\u1ea5t</legend>' +
          '<label class="check-row"><input type="radio" name="pdfMode" value="student" checked> <strong>B\u1ea3n cho h\u1ecdc sinh</strong> (ch\u1ec9 in \u0111\u1ec1 thi, \u1ea9n \u0111\u00e1p \u00e1n)</label>' +
          '<label class="check-row"><input type="radio" name="pdfMode" value="teacher"> <strong>B\u1ea3n cho gi\u00e1o vi\u00ean</strong> (t\u00f4 \u0111\u1eadm \u0111\u00e1p \u00e1n \u0111\u00fang + b\u1ea3ng \u0111\u00e1p \u00e1n &amp; gi\u1ea3i th\u00edch cu\u1ed1i trang)</label>' +
        '</fieldset>' +
        '<label class="field">B\u1ed1 c\u1ee5c c\u1ed9t ph\u01b0\u01a1ng \u00e1n tr\u1ea3 l\u1eddi' +
          '<select id="pdfCols"><option value="2">2 c\u1ed9t g\u1ecdn g\u00e0ng (A/B – C/D)</option><option value="1">1 c\u1ed9t d\u1ecdc (ph\u00f9 h\u1ee3p c\u00e2u d\u00e0i / nhi\u1ec1u c\u00f4ng th\u1ee9c)</option></select>' +
        '</label>' +
        '<label class="check-row"><input type="checkbox" id="pdfHeaderBox" checked> Th\u00eam khung <strong>H\u1ecd t\u00ean / L\u1edbp / \u0110i\u1ec3m</strong> \u1edf \u0111\u1ea7u trang</label>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-outline" id="pdfCancelBtn">H\u1ee7y</button>' +
          '<button type="button" class="btn btn-primary" id="pdfPrintBtn">🖨️ In / L\u01b0u th\u00e0nh PDF</button>' +
        '</div>' +
      '</div></div>';
    if (typeof U().applyI18n === "function") U().applyI18n(host);

    U().on("pdfCancelBtn", "click", function () { host.innerHTML = ""; });
    U().on("pdfPrintBtn", "click", function () {
      const modeEl = document.querySelector('input[name="pdfMode"]:checked');
      const mode = modeEl ? modeEl.value : "student";
      const cols = (U().$("pdfCols") ? U().$("pdfCols").value : "2") === "1" ? 1 : 2;
      const showHeader = !!(U().$("pdfHeaderBox") && U().$("pdfHeaderBox").checked);
      host.innerHTML = "";
      renderPrintSheet(deck, { mode: mode, cols: cols, showHeader: showHeader });
      setTimeout(function () { window.print(); }, 180);
    });
  }

  function renderPrintSheet(deck, opts) {
    const sheet = U().$("printSheet");
    if (!sheet) return;
    const isTeacher = opts.mode === "teacher";
    let h = '<div class="print-doc">';
    if (opts.showHeader) {
      h += '<div class="print-header-box">' +
        '<div><strong>H\u1ecd v\u00e0 t\u00ean:</strong> ................................................</div>' +
        '<div><strong>L\u1edbp / MSSV:</strong> ..........................................</div>' +
        '<div><strong>\u0110i\u1ec3m:</strong> ....................</div>' +
      '</div>';
    }
    h += '<div class="print-title"><h1>' + U().esc(deck.title) + '</h1>' +
      '<div class="print-sub">' + (deck.tag ? ("M\u00f4n: " + U().esc(deck.tag) + " · ") : "") + 'T\u1ed5ng s\u1ed1: ' + deck.questions.length + ' c\u00e2u · ' + (isTeacher ? "B\u1ea2N GI\u00c1O VI\u00caN (C\u00d3 \u0110\u00c1P \u00c1N)" : "\u0110\u1ec0 THI D\u00c0NH CHO H\u1eccC SINH") + '</div></div>';

    h += '<div class="print-questions">' + deck.questions.map(function (q, idx) {
      const optCls = opts.cols === 2 ? "print-opts cols-2" : "print-opts cols-1";
      const optsHtml = q.options.map(function (o, k) {
        const isCor = isTeacher && q.correct.indexOf(k) !== -1;
        return '<div class="print-opt' + (isCor ? " is-cor" : "") + '"><strong>' + U().LETTERS.charAt(k) + '.</strong> <span class="rich-text">' + U().renderRich(o) + '</span></div>';
      }).join("");
      return '<article class="print-q">' +
        '<div class="print-q-text"><strong>C\u00e2u ' + (idx + 1) + '.</strong> <span class="rich-text">' + U().renderRich(q.text) + '</span></div>' +
        (q.image ? '<img src="' + U().esc(q.image) + '" class="print-q-img" alt="">' : "") +
        '<div class="' + optCls + '">' + optsHtml + '</div>' +
      '</article>';
    }).join("") + '</div>';

    if (isTeacher) {
      h += '<section class="print-answer-section"><h2>B\u1ea2NG \u0110\u00c1P \u00c1N &amp; GI\u1ea2I TH\u00cdCH CHI TI\u1ebeT</h2>' +
        '<div class="print-key-grid">' + deck.questions.map(function (q, idx) {
          const ans = q.correct.map(function (c) { return U().LETTERS.charAt(c); }).join(",");
          return '<div class="print-key-cell"><strong>' + (idx + 1) + '.</strong> ' + ans + '</div>';
        }).join("") + '</div>';
      const withExp = deck.questions.map(function (q, i) { return { q: q, i: i }; }).filter(function (x) { return x.q.explanation; });
      if (withExp.length > 0) {
        h += '<div class="print-exps"><h3>Gi\u1ea3i th\u00edch chi ti\u1ebft</h3>' + withExp.map(function (x) {
          return '<div class="print-exp-item"><strong>C\u00e2u ' + (x.i + 1) + ':</strong> <span class="rich-text">' + U().renderRich(x.q.explanation) + '</span></div>';
        }).join("") + '</div>';
      }
      h += '</section>';
    }
    h += '</div>';
    sheet.innerHTML = h;
  }

  window.UETCloud = {
    cloudStorageService: cloudStorageService,
    renderBackupPage: renderBackupPage,
    getOrCreateUserDriveFolder: getOrCreateUserDriveFolder,
    backupToGoogleDrive: backupToGoogleDrive,
    restoreFromGoogleDrive: restoreFromGoogleDrive,
    exportJsonBackup: exportJsonBackup,
    openShareModal: openShareModal,
    updateQuizVisibility: updateQuizVisibility,
    sanitizeQuizPayloadForSave: sanitizeQuizPayloadForSave,
    resolveAndOpenShare: resolveAndOpenShare,
    openPdfModal: openPdfModal,
    encodeSharedDeck: encodeSharedDeck,
    decodeSharedDeck: decodeSharedDeck,
    buildBackupPayload: buildBackupPayload,
    applyBackupPayload: applyBackupPayload
  };
})();
