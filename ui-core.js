/* ============================================================
   AI Tutor — Shared UI Core: Lucide-style SVG Icons & Safe Utilities
   Classic IIFE (zero dependencies, vm.Script-compatible)
   ============================================================ */
(function () {
  "use strict";

  const ICON_PATHS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5"/>',
    "book-open": '<path d="M2 5a2 2 0 0 1 2-2h5a3 3 0 0 1 3 3v14a2.5 2.5 0 0 0-2.5-2.5H4a2 2 0 0 1-2-2Z"/><path d="M22 5a2 2 0 0 0-2-2h-5a3 3 0 0 0-3 3v14a2.5 2.5 0 0 1 2.5-2.5H20a2 2 0 0 0 2-2Z"/>',
    layers: '<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/><path d="M19 3v3"/><path d="M17.5 4.5h3"/><path d="M5 17v3"/><path d="M3.5 18.5h3"/>',
    languages: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
    cards: '<rect x="3" y="6" width="13" height="14" rx="2"/><path d="M8 6V4a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-2"/>',
    "alert-circle": '<circle cx="12" cy="12" r="9.5"/><path d="M12 7.5v5"/><path d="M12 16h.01"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
    crown: '<path d="m3 7 4.5 4L12 5l4.5 6L21 7l-1.5 11h-15L3 7Z"/><path d="M5 21h14"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.2-8.2"/><path d="m17 6 3 3"/><path d="m14.5 8.5 2.5 2.5"/>',
    "help-circle": '<circle cx="12" cy="12" r="9.5"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2 1-1.2 1.8v.5"/><path d="M12 17h.01"/>',
    cloud: '<path d="M6.5 19h11a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.4 9.5 3.75 3.75 0 0 0 6.5 19Z"/>',
    shield: '<path d="M12 2.5 4.5 5.5v6c0 4.9 3.2 8.7 7.5 10 4.3-1.3 7.5-5.1 7.5-10v-6L12 2.5Z"/><path d="m9 12 2 2 4-4"/>',
    "log-out": '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.3 17.7-1.4 1.4"/><path d="m19.1 4.9-1.4 1.4"/>',
    moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"/>',
    menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    "panel-left": '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    "chevron-left": '<path d="m15 18-6-6 6-6"/>',
    "chevron-right": '<path d="m9 18 6-6-6-6"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    upload: '<path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
    download: '<path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
    share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.6"/><path d="m8.2 13.2 7.6 4.6"/>',
    printer: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/>',
    edit: '<path d="M12 20h9"/><path d="m16.5 3.5 4 4L8 20l-4.5.5.5-4.5L16.5 3.5Z"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    trash: '<path d="M4 7h16"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/><path d="M9 7V4h6v3"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h11l-1.5 4L16 12H5"/>',
    check: '<path d="m5 12 4.5 4.5L19 7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 19.5a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M18.5 19.5a4.5 4.5 0 0 0-2-3.7"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.5h6V4"/><path d="M9 11h6"/><path d="M9 15h4"/>',
    "bar-chart": '<path d="M4 20h16"/><rect x="6" y="11" width="3" height="6" rx="1"/><rect x="10.5" y="6" width="3" height="11" rx="1"/><rect x="15" y="9" width="3" height="8" rx="1"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11.4 4.5"/><path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 1 0 7.07 7.07l1.4-1.4"/>',
    info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    "message-circle": '<path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.8 8.8 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 1 1 16.1-3.8Z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    globe: '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19"/><path d="M12 2.5a14 14 0 0 1 0 19"/><path d="M12 2.5a14 14 0 0 0 0 19"/>'
  };

  function icon(name, opts) {
    const o = opts || {};
    const size = Number(o.size) || 18;
    const stroke = Number(o.strokeWidth) || 1.75;
    const cls = o.className ? ' class="ic ' + esc(o.className) + '"' : ' class="ic"';
    const body = ICON_PATHS[name] || ICON_PATHS.info;
    return '<svg' + cls + ' viewBox="0 0 24 24" width="' + size + '" height="' + size +
      '" fill="none" stroke="currentColor" stroke-width="' + stroke +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }

  function esc(s) {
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

  function parseHtmlSafely(html) {
    if (typeof DOMParser !== "undefined") {
      return new DOMParser().parseFromString(String(html || ""), "text/html").body;
    }
    const el = document.createElement("div");
    el.textContent = String(html || "").replace(/<[^>]+>/g, "");
    return el;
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

  function normalizeEmail(email) {
    const e = String(email || "").trim().toLowerCase();
    const parts = e.split("@");
    if (parts.length === 2 && (parts[1] === "gmail.com" || parts[1] === "googlemail.com")) {
      return parts[0].replace(/\./g, "") + "@gmail.com";
    }
    return e;
  }

  function dateStamp(d) {
    const dt = d ? new Date(d) : new Date();
    const p = function (n) { return String(n).padStart(2, "0"); };
    return dt.getFullYear() + p(dt.getMonth() + 1) + p(dt.getDate());
  }

  function debounce(fn, waitMs) {
    let t = null;
    const ms = Number(waitMs) || 120;
    const wrapped = function () {
      const ctx = this;
      const args = arguments;
      if (t) clearTimeout(t);
      t = setTimeout(function () { t = null; fn.apply(ctx, args); }, ms);
    };
    wrapped.cancel = function () { if (t) { clearTimeout(t); t = null; } };
    wrapped.flush = function () { if (t) { clearTimeout(t); t = null; fn(); } };
    return wrapped;
  }

  function getAuthHeaders(extra, includeEmail) {
    const headers = Object.assign({}, extra || {});
    try {
      const u = (window.UET && window.UET.state && window.UET.state.user) || null;
      if (u && u.credential) headers["Authorization"] = "Bearer " + u.credential;
      if (includeEmail !== false && u && u.email) headers["X-User-Email"] = normalizeEmail(u.email);
    } catch (e) { /* safe */ }
    return headers;
  }

  function apiFetch(url, opts) {
    const o = Object.assign({}, opts || {});
    o.headers = getAuthHeaders(o.headers);
    return fetch(url, o);
  }

  function buildQrDataUrl(text, sizePx) {
    if (typeof window.qrcode !== "function") return "";
    try {
      const qr = window.qrcode(0, "M");
      qr.addData(String(text || ""));
      qr.make();
      const count = qr.getModuleCount();
      const target = Math.max(128, Number(sizePx) || 260);
      const cell = Math.max(2, Math.floor(target / (count + 8)));
      const pad = cell * 4;
      const dim = count * cell + pad * 2;
      const cv = document.createElement("canvas");
      cv.width = dim; cv.height = dim;
      const ctx = cv.getContext("2d");
      if (!ctx) return "";
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, dim, dim);
      ctx.fillStyle = "#0F172A";
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) ctx.fillRect(pad + c * cell, pad + r * cell, cell, cell);
        }
      }
      return cv.toDataURL("image/png");
    } catch (e) {
      return "";
    }
  }

  window.UETCore = {
    icon: icon,
    esc: esc,
    sanitizeAllowedHtml: sanitizeAllowedHtml,
    safeImageUrl: safeImageUrl,
    parseHtmlSafely: parseHtmlSafely,
    renderRich: renderRich,
    normalizeEmail: normalizeEmail,
    dateStamp: dateStamp,
    debounce: debounce,
    getAuthHeaders: getAuthHeaders,
    apiFetch: apiFetch,
    buildQrDataUrl: buildQrDataUrl
  };
})();
