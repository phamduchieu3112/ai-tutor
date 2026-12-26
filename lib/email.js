"use strict";
const net = require("net");
const tls = require("tls");
const DEFAULT_ADMIN_NOTIFY_EMAIL = "phamduchieu.robotics@gmail.com";
const PUBLIC_SITE_URL = String(process.env.PUBLIC_SITE_URL || "https://ai-tutor.phamduchieu.site").replace(/\/+$/, "");
function escHtml(str) {
  return String(str === null || str === undefined ? "" : str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function getAdminNotificationEmail() {
  return String(process.env.ADMIN_NOTIFICATION_EMAIL || DEFAULT_ADMIN_NOTIFY_EMAIL).trim();
}

function sendSmtpTlsEmail(opts) {
  return new Promise(function (resolve, reject) {
    const host = String(process.env.SMTP_HOST || "smtp.gmail.com").trim();
    const port = Number(process.env.SMTP_PORT || 465);
    const user = String(process.env.SMTP_USER || "").replace(/[\r\n<>]/g, "").trim();
    const rawPass = String(process.env.SMTP_PASS || "").trim();
    // Gmail App Passwords are often pasted with spaces ("xxxx xxxx xxxx xxxx"); normalize safely
    const pass = (host.toLowerCase().indexOf("gmail") !== -1 && rawPass.replace(/\s+/g, "").length === 16)
      ? rawPass.replace(/\s+/g, "")
      : rawPass;
    const toAddr = String((opts && opts.to) || "").replace(/[\r\n<>]/g, "").trim();

    if (!user || !pass) return reject(new Error("SMTP_USER or SMTP_PASS not configured"));
    if (!toAddr) return reject(new Error("Recipient email missing"));

    const useStartTls = (port === 587 || port === 25 || String(process.env.SMTP_SECURE || "").toLowerCase() === "false") && port !== 465;
    let sock = useStartTls
      ? net.connect({ host: host, port: port })
      : tls.connect({ host: host, port: port, servername: host });

    let phase = "greeting";
    let buffer = "";
    let settled = false;

    const timeout = setTimeout(function () {
      finish(new Error("SMTP timeout (" + host + ":" + port + ", phase=" + phase + ")"));
    }, 10000);

    function finish(err, info) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try {
        if (sock && !sock.destroyed) {
          if (err) sock.destroy();
          else sock.end();
        }
      } catch (e) { /* ignore */ }
      if (err) reject(err);
      else resolve(info);
    }

    function sendLine(line) {
      if (!settled && sock && !sock.destroyed) {
        sock.write(line + "\r\n");
      }
    }

    function onSocketError(err) {
      finish(err || new Error("SMTP socket error"));
    }

    function onSocketClose() {
      if (!settled && phase !== "quit") {
        finish(new Error("SMTP connection closed unexpectedly (phase=" + phase + ")"));
      }
    }

    function onSocketData(chunk) {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line || line.length < 3) continue;
        if (line[3] === "-") continue; // multi-line response continuation
        const code = parseInt(line.slice(0, 3), 10);
        if (isNaN(code)) continue;
        if (code >= 400) {
          return finish(new Error("SMTP error " + code + " (" + phase + "): " + line));
        }

        if (phase === "greeting" && code === 220) {
          phase = useStartTls ? "ehlo_plain" : "ehlo_tls";
          sendLine("EHLO ai-tutor.phamduchieu.site");
        } else if (phase === "ehlo_plain" && code === 250) {
          phase = "starttls";
          sendLine("STARTTLS");
        } else if (phase === "starttls" && code === 220) {
          const plainSock = sock;
          plainSock.removeListener("data", onSocketData);
          plainSock.removeListener("error", onSocketError);
          plainSock.removeListener("close", onSocketClose);
          buffer = "";
          phase = "tls_handshake";
          sock = tls.connect({ socket: plainSock, servername: host });
          sock.on("data", onSocketData);
          sock.on("error", onSocketError);
          sock.on("close", onSocketClose);
          sock.once("secureConnect", function () {
            phase = "ehlo_tls";
            sendLine("EHLO ai-tutor.phamduchieu.site");
          });
        } else if (phase === "ehlo_tls" && code === 250) {
          phase = "auth_user";
          sendLine("AUTH LOGIN");
        } else if (phase === "auth_user" && code === 334) {
          phase = "auth_pass";
          sendLine(Buffer.from(user, "utf8").toString("base64"));
        } else if (phase === "auth_pass" && code === 334) {
          phase = "auth_done";
          sendLine(Buffer.from(pass, "utf8").toString("base64"));
        } else if (phase === "auth_done" && code === 235) {
          phase = "mail_from";
          sendLine("MAIL FROM:<" + user + ">");
        } else if (phase === "mail_from" && code === 250) {
          phase = "rcpt_to";
          sendLine("RCPT TO:<" + toAddr + ">");
        } else if (phase === "rcpt_to" && code === 250) {
          phase = "data_cmd";
          sendLine("DATA");
        } else if (phase === "data_cmd" && code === 354) {
          phase = "data_body";
          const subjB64 = Buffer.from(String(opts.subject || ""), "utf8").toString("base64");
          const htmlB64 = Buffer.from(String(opts.html || ""), "utf8")
            .toString("base64")
            .replace(/.{1,76}/g, "$&\r\n")
            .trimEnd();
          const msgId = "<" + Date.now() + "." + Math.random().toString(36).slice(2, 10) + "@ai-tutor.phamduchieu.site>";
          const msg = [
            "From: \"AI Tutor Notification\" <" + user + ">",
            "To: <" + toAddr + ">",
            "Subject: =?UTF-8?B?" + subjB64 + "?=",
            "Date: " + new Date().toUTCString(),
            "Message-ID: " + msgId,
            "MIME-Version: 1.0",
            "Content-Type: text/html; charset=UTF-8",
            "Content-Transfer-Encoding: base64",
            "",
            htmlB64,
            "."
          ].join("\r\n");
          sendLine(msg);
        } else if (phase === "data_body" && code === 250) {
          phase = "quit";
          sendLine("QUIT");
          return finish(null, { provider: "smtp", host: host, port: port, to: toAddr });
        }
      }
    }

    sock.on("data", onSocketData);
    sock.on("error", onSocketError);
    sock.on("close", onSocketClose);
  });
}

async function sendAdminNotificationEmail(notification) {
  const to = getAdminNotificationEmail();
  const subject = String(notification.subject || "[AI Tutor] Notification");
  const html = String(notification.html || "");
  const text = String(notification.text || "");
  const eventType = String(notification.eventType || "general");
  const logEntry = {
    id: "notif_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    eventType: eventType,
    to: to,
    subject: subject,
    createdAt: new Date().toISOString(),
    status: "queued",
    provider: "none"
  };

  try {
    // 1. Try Resend API if RESEND_API_KEY is configured
    if (process.env.RESEND_API_KEY && typeof fetch === "function") {
      const fromAddr = String(process.env.EMAIL_FROM || "AI Tutor <onboarding@resend.dev>").trim();
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + String(process.env.RESEND_API_KEY).trim(),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [to],
          subject: subject,
          html: html,
          text: text
        })
      });
      if (resp.ok) {
        logEntry.status = "sent";
        logEntry.provider = "resend";
        return logEntry;
      }
      const errTxt = await resp.text().catch(function () { return ""; });
      logEntry.error = "Resend HTTP " + resp.status + ": " + errTxt.slice(0, 200);
    }

    // 2. Try Direct SMTP (Gmail TLS 465 / STARTTLS 587) if SMTP_USER and SMTP_PASS are configured
    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      await sendSmtpTlsEmail({ to: to, subject: subject, html: html, text: text });
      logEntry.status = "sent";
      logEntry.provider = "smtp";
      return logEntry;
    }

    // 3. Try Custom Webhook URL if EMAIL_WEBHOOK_URL is configured
    if (process.env.EMAIL_WEBHOOK_URL && typeof fetch === "function") {
      const resp = await fetch(String(process.env.EMAIL_WEBHOOK_URL).trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: to,
          subject: subject,
          html: html,
          text: text,
          eventType: eventType,
          payload: notification.payload || {}
        })
      });
      if (resp.ok) {
        logEntry.status = "sent";
        logEntry.provider = "webhook";
        return logEntry;
      }
    }

    if (!logEntry.error) {
      logEntry.status = "logged_no_provider";
      logEntry.error = "No email provider env configured (set SMTP_USER/SMTP_PASS or RESEND_API_KEY or EMAIL_WEBHOOK_URL)";
    }
  } catch (err) {
    logEntry.status = "failed";
    logEntry.error = (err && err.message) || "Email send error";
    console.error("[AI Tutor Email] Delivery failed (" + eventType + "):", logEntry.error);
  }
  return logEntry;
}

const REQUIRED_EMAIL_ENV_KEYS = [
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASS"
];

function parseEmailAddresses(input) {
  const rawList = Array.isArray(input)
    ? input
    : String(input || "").split(/[,;\n]+/);
  const valid = [];
  const invalid = [];
  const seen = new Set();
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  for (let i = 0; i < rawList.length; i++) {
    const addr = String(rawList[i] || "").replace(/[\r\n<>]/g, "").trim();
    if (!addr) continue;
    const lower = addr.toLowerCase();
    if (!re.test(addr)) {
      invalid.push(addr);
      continue;
    }
    if (!seen.has(lower)) {
      seen.add(lower);
      valid.push(addr);
    }
  }
  return { valid: valid, invalid: invalid };
}

function getEmailProviderHealth() {
  const resendKey = String(process.env.RESEND_API_KEY || "").replace(/\s+/g, "").trim();
  const smtpUser = String(process.env.SMTP_USER || "").replace(/[\r\n<>]/g, "").trim();
  const smtpPass = String(process.env.SMTP_PASS || "").trim();
  const webhookUrl = String(process.env.EMAIL_WEBHOOK_URL || "").trim();
  const fromAddress = String(process.env.EMAIL_FROM || (smtpUser ? ("AI Tutor <" + smtpUser + ">") : "AI Tutor <onboarding@resend.dev>"))
    .replace(/[\r\n]+/g, "")
    .trim();

  if (resendKey) {
    return { configured: true, provider: "resend", fromAddress: fromAddress };
  }
  if (smtpUser && smtpPass) {
    return { configured: true, provider: "smtp", fromAddress: fromAddress };
  }
  if (webhookUrl) {
    return { configured: true, provider: "webhook", fromAddress: fromAddress };
  }
  return { configured: false, provider: "none", fromAddress: fromAddress };
}

function hasConfiguredEmailProvider() {
  return getEmailProviderHealth().configured;
}

async function sendTransactionalEmail(opts) {
  const parsed = parseEmailAddresses(opts && (opts.to || opts.parentEmail || opts.parent_email || opts.email));
  if (!parsed.valid.length) {
    return {
      ok: false,
      statusCode: 400,
      code: "INVALID_RECIPIENT_EMAIL",
      error: parsed.invalid.length
        ? ("Invalid recipient email address: " + parsed.invalid.join(", "))
        : "Recipient email address is required."
    };
  }
  if (!hasConfiguredEmailProvider()) {
    return {
      ok: false,
      statusCode: 503,
      code: "EMAIL_PROVIDER_NOT_CONFIGURED",
      requiredEnv: REQUIRED_EMAIL_ENV_KEYS,
      error: "Email delivery provider is not configured on the server. Set RESEND_API_KEY (+ EMAIL_FROM) or SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS in Vercel Environment Variables."
    };
  }

  const subject = String((opts && opts.subject) || "[AI Tutor] Notification").replace(/[\r\n]+/g, " ").trim();
  const html = String((opts && opts.html) || "");
  const text = String((opts && opts.text) || "");
  const eventType = String((opts && opts.eventType) || "lms_email");
  const errors = [];

  // 1. Resend API
  const resendKey = String(process.env.RESEND_API_KEY || "").replace(/\s+/g, "").trim();
  if (resendKey && typeof fetch === "function") {
    try {
      const fromAddr = String(process.env.EMAIL_FROM || "AI Tutor <onboarding@resend.dev>").replace(/[\r\n]+/g, "").trim();
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + resendKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: fromAddr,
          to: parsed.valid,
          subject: subject,
          html: html,
          text: text
        })
      });
      const bodyTxt = await resp.text().catch(function () { return ""; });
      if (resp.ok) {
        let data = {};
        try { data = JSON.parse(bodyTxt || "{}"); } catch (e) { /* ignore */ }
        if (data && data.id) {
          return {
            ok: true,
            statusCode: 200,
            provider: "resend",
            to: parsed.valid,
            messageId: String(data.id),
            timestamp: new Date().toISOString()
          };
        }
        errors.push("Resend returned 200 without message id: " + bodyTxt.slice(0, 200));
      } else {
        errors.push("Resend HTTP " + resp.status + ": " + bodyTxt.slice(0, 240));
      }
    } catch (err) {
      errors.push("Resend error: " + ((err && err.message) || "Network failure"));
    }
  }

  // 2. Direct SMTP (TLS 465 / STARTTLS 587)
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      const sentIds = [];
      for (let i = 0; i < parsed.valid.length; i++) {
        await sendSmtpTlsEmail({ to: parsed.valid[i], subject: subject, html: html, text: text });
        sentIds.push("smtp_" + Date.now() + "_" + i);
      }
      return {
        ok: true,
        statusCode: 200,
        provider: "smtp",
        to: parsed.valid,
        messageId: sentIds.join(","),
        timestamp: new Date().toISOString()
      };
    } catch (err) {
      errors.push("SMTP error: " + ((err && err.message) || "SMTP delivery failed"));
    }
  }

  // 3. Custom Webhook
  if (process.env.EMAIL_WEBHOOK_URL && String(process.env.EMAIL_WEBHOOK_URL).trim() && typeof fetch === "function") {
    try {
      const resp = await fetch(String(process.env.EMAIL_WEBHOOK_URL).trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: parsed.valid,
          subject: subject,
          html: html,
          text: text,
          eventType: eventType,
          payload: (opts && opts.payload) || {}
        })
      });
      if (resp.ok) {
        return {
          ok: true,
          statusCode: 200,
          provider: "webhook",
          to: parsed.valid,
          messageId: "webhook_" + Date.now(),
          timestamp: new Date().toISOString()
        };
      }
      const errTxt = await resp.text().catch(function () { return ""; });
      errors.push("Webhook HTTP " + resp.status + ": " + errTxt.slice(0, 200));
    } catch (err) {
      errors.push("Webhook error: " + ((err && err.message) || "Network failure"));
    }
  }

  return {
    ok: false,
    statusCode: 502,
    code: "EMAIL_PROVIDER_ERROR",
    error: errors.join(" | ") || "Upstream email provider rejected the request."
  };
}

function fmtIsoDisplay(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour12: false
    }).formatToParts(d);
    const get = function (t) { const f = parts.find(function (p) { return p.type === t; }); return f ? f.value : ""; };
    return get("hour") + ":" + get("minute") + " " + get("day") + "/" + get("month") + "/" + get("year");
  } catch (e) {
    const p = function (n) { return n < 10 ? "0" + n : String(n); };
    return p(d.getHours()) + ":" + p(d.getMinutes()) + " " + p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear();
  }
}

function buildLmsEmailTemplate(item, type, lang) {
  const l = lang === "en" ? "en" : (lang === "ja" ? "ja" : "vi");
  const studentName = String(item.studentName || "").trim() || (l === "en" ? "Student" : (l === "ja" ? "生徒" : "Học sinh"));
  const quizTitle = String(item.quizTitle || "").trim() || (l === "en" ? "Assignment" : (l === "ja" ? "課題" : "Bài tập"));
  const className = String(item.className || "").trim();
  const dueStr = fmtIsoDisplay(item.deadline);
  const assignUrl = String(item.assignmentUrl || "").trim();
  const receiptUrl = String(item.receiptUrl || "").trim();
  const teacherNote = String(item.teacherNote || "").trim();

  if (type === "result" || type === "result_report") {
    const scoreStr = (item.score10 != null && item.score10 !== "") ? (Number(item.score10).toFixed(1) + " / 10") : "—";
    const correctStr = (item.correctCount != null && item.totalQuestions != null)
      ? (String(item.correctCount) + " / " + String(item.totalQuestions))
      : "";
    const durSec = Number(item.durationSec);
    const durStr = Number.isFinite(durSec) && durSec >= 0
      ? (String(Math.floor(durSec / 60)).padStart(2, "0") + ":" + String(Math.round(durSec % 60)).padStart(2, "0"))
      : "";
    const subTimeStr = fmtIsoDisplay(item.submittedAt);
    const tabSwitches = item.tabSwitches != null ? String(item.tabSwitches) : "";
    const feedback = String(item.feedback || "").trim();
    const breakdown = Array.isArray(item.breakdown) ? item.breakdown : (Array.isArray(item.questions) ? item.questions : []);
    const subject = l === "en"
      ? ("[AI Tutor] Assignment Result: " + studentName + " – " + quizTitle + " (" + scoreStr + ")")
      : (l === "ja"
        ? ("[AI Tutor] 課題結果通知: " + studentName + " – " + quizTitle + " (" + scoreStr + ")")
        : ("[AI Tutor] Báo cáo kết quả: " + studentName + " – " + quizTitle + " (" + scoreStr + ")"));
    const ctaUrl = String(item.reviewUrl || "").trim() || receiptUrl || assignUrl;
    const ctaLabel = l === "en" ? "View Exam & Detailed Answers Online" : (l === "ja" ? "問題と解答をオンラインで確認" : "Xem lại đề & bài làm chi tiết trực tuyến");
    const reviewHint = l === "en"
      ? "Click the button below to view the full question-by-question breakdown, print A4 worksheet, or export PDF + QR code."
      : (l === "ja"
        ? "下のボタンから全問の解答詳細・A4印刷・PDF + QR出力をご確認いただけます。"
        : "Nhấn nút bên dưới để xem chi tiết bài làm từng câu, in phiếu A4 hoặc tải PDF kèm mã QR.");

    const html =
      '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;background:#f8fafc;padding:20px;border-radius:12px">' +
        '<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:24px">' +
          '<div style="font-size:12px;font-weight:700;color:#5347cd;text-transform:uppercase;letter-spacing:.05em">AI Tutor · Creator Studio</div>' +
          '<h2 style="margin:8px 0 14px;font-size:19px;color:#0f172a">' + escHtml(subject) + '</h2>' +
          '<table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:16px">' +
            '<tr><td style="padding:6px 0;color:#64748b;width:150px">' + (l === "en" ? "Student" : (l === "ja" ? "生徒名" : "Học sinh")) + '</td><td style="padding:6px 0;font-weight:700">' + escHtml(studentName) + '</td></tr>' +
            (className ? '<tr><td style="padding:6px 0;color:#64748b">' + (l === "en" ? "Class / Grade" : (l === "ja" ? "クラス" : "Lớp / Khối")) + '</td><td style="padding:6px 0">' + escHtml(className) + '</td></tr>' : '') +
            '<tr><td style="padding:6px 0;color:#64748b">' + (l === "en" ? "Assignment" : (l === "ja" ? "課題" : "Bài tập")) + '</td><td style="padding:6px 0;font-weight:600">' + escHtml(quizTitle) + '</td></tr>' +
            '<tr><td style="padding:6px 0;color:#64748b">' + (l === "en" ? "Final Score" : (l === "ja" ? "スコア" : "Điểm số")) + '</td><td style="padding:6px 0;font-weight:800;color:#059669;font-size:17px">' + escHtml(scoreStr) + (correctStr ? (' <span style="font-size:13px;color:#475569;font-weight:600">(' + escHtml(correctStr) + ')</span>') : '') + '</td></tr>' +
            (subTimeStr ? '<tr><td style="padding:6px 0;color:#64748b">' + (l === "en" ? "Submitted At" : (l === "ja" ? "提出日時" : "Thời điểm nộp")) + '</td><td style="padding:6px 0">' + escHtml(subTimeStr) + '</td></tr>' : '') +
            (durStr ? '<tr><td style="padding:6px 0;color:#64748b">' + (l === "en" ? "Duration" : (l === "ja" ? "所要時間" : "Thời gian làm")) + '</td><td style="padding:6px 0">' + escHtml(durStr) + '</td></tr>' : '') +
            (tabSwitches !== "" ? '<tr><td style="padding:6px 0;color:#64748b">' + (l === "en" ? "Tab Switches" : (l === "ja" ? "タブ切替回数" : "Số lần chuyển tab")) + '</td><td style="padding:6px 0">' + escHtml(tabSwitches) + '</td></tr>' : '') +
          '</table>' +
          (feedback ? '<div style="background:#f1f5f9;border-left:4px solid #5347cd;padding:12px 14px;border-radius:6px;font-size:14px;margin-bottom:14px"><strong>' + (l === "en" ? "Teacher Remark:" : (l === "ja" ? "講師コメント:" : "Nhận xét của giáo viên:")) + '</strong><br>' + escHtml(feedback) + '</div>' : '') +
          '<p style="font-size:13px;color:#475569;line-height:1.5;margin:0 0 14px">' + escHtml(reviewHint) + '</p>' +
          (ctaUrl ? '<p style="margin:0 0 8px"><a href="' + escHtml(ctaUrl) + '" style="display:inline-block;background:#5347cd;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:700;font-size:14px">' + escHtml(ctaLabel) + '</a></p><p style="font-size:12px;color:#64748b;word-break:break-all;margin:0">' + escHtml(ctaUrl) + '</p>' : '') +
        '</div>' +
      '</div>';

    const text = subject + "\n" +
      "Học sinh: " + studentName + (className ? (" (" + className + ")") : "") + "\n" +
      "Bài tập: " + quizTitle + "\n" +
      "Điểm số: " + scoreStr + (correctStr ? (" (" + correctStr + ")") : "") + "\n" +
      (subTimeStr ? ("Thời điểm nộp: " + subTimeStr + "\n") : "") +
      (durStr ? ("Thời gian làm: " + durStr + "\n") : "") +
      (tabSwitches !== "" ? ("Số lần chuyển tab: " + tabSwitches + "\n") : "") +
      (feedback ? ("Nhận xét: " + feedback + "\n") : "") +
      (ctaUrl ? ("Xem chi tiết bài làm trực tuyến: " + ctaUrl + "\n") : "");
    return { subject: subject, html: html, text: text };
  }

  // Default: deadline_reminder
  const subject = l === "en"
    ? ("[AI Tutor] Assignment Reminder: " + quizTitle + " (" + studentName + ")")
    : (l === "ja"
      ? ("[AI Tutor] 課題提出リマインダー: " + quizTitle + " (" + studentName + ")")
      : ("[AI Tutor] Nhắc hạn nộp bài: " + quizTitle + " – " + studentName));
  const greeting = l === "en"
    ? ("Dear Parent/Guardian of <strong>" + escHtml(studentName) + "</strong>,")
    : (l === "ja"
      ? ("<strong>" + escHtml(studentName) + "</strong> 様の保護者様、")
      : ("Kính gửi Quý phụ huynh học sinh <strong>" + escHtml(studentName) + "</strong>,"));
  const bodyLine = l === "en"
    ? "This is a friendly reminder that the following assignment has not been submitted yet:"
    : (l === "ja"
      ? "以下の課題がまだ提出されていません。期限までにご提出をお願いいたします。"
      : "Hệ thống xin nhắc nhở học sinh hiện chưa hoàn thành bài tập sau:");
  const ctaLabel = l === "en" ? "Open Assignment Now" : (l === "ja" ? "課題を開く" : "Mở bài tập để làm ngay");

  const html =
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;background:#f8fafc;padding:20px;border-radius:12px">' +
      '<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:24px">' +
        '<div style="font-size:12px;font-weight:700;color:#5347cd;text-transform:uppercase;letter-spacing:.05em">AI Tutor · Creator Studio</div>' +
        '<h2 style="margin:8px 0 12px;font-size:19px;color:#0f172a">' + escHtml(subject) + '</h2>' +
        '<p style="font-size:14px;line-height:1.6;margin:0 0 10px">' + greeting + '</p>' +
        '<p style="font-size:14px;line-height:1.6;margin:0 0 16px;color:#334155">' + escHtml(bodyLine) + '</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:16px">' +
          '<tr><td style="padding:6px 0;color:#64748b;width:140px">' + (l === "en" ? "Student" : (l === "ja" ? "生徒名" : "Học sinh")) + '</td><td style="padding:6px 0;font-weight:700">' + escHtml(studentName) + '</td></tr>' +
          (className ? '<tr><td style="padding:6px 0;color:#64748b">' + (l === "en" ? "Class / Course" : (l === "ja" ? "クラス" : "Lớp / Khóa học")) + '</td><td style="padding:6px 0">' + escHtml(className) + '</td></tr>' : '') +
          '<tr><td style="padding:6px 0;color:#64748b">' + (l === "en" ? "Assignment" : (l === "ja" ? "課題" : "Bài tập")) + '</td><td style="padding:6px 0;font-weight:700">' + escHtml(quizTitle) + '</td></tr>' +
          (dueStr ? '<tr><td style="padding:6px 0;color:#64748b">' + (l === "en" ? "Due Date" : (l === "ja" ? "提出期限" : "Hạn nộp")) + '</td><td style="padding:6px 0;font-weight:700;color:#dc2626">' + escHtml(dueStr) + '</td></tr>' : '') +
          '<tr><td style="padding:6px 0;color:#64748b">' + (l === "en" ? "Status" : (l === "ja" ? "状態" : "Trạng thái")) + '</td><td style="padding:6px 0;color:#d97706;font-weight:700">' + (l === "en" ? "Pending Submission" : (l === "ja" ? "未提出" : "Chưa nộp bài")) + '</td></tr>' +
        '</table>' +
        (teacherNote ? '<div style="background:#f1f5f9;border-left:4px solid #5347cd;padding:12px 14px;border-radius:6px;font-size:14px;margin-bottom:16px"><strong>' + (l === "en" ? "Teacher Note:" : (l === "ja" ? "講師メモ:" : "Ghi chú của giáo viên:")) + '</strong><br>' + escHtml(teacherNote) + '</div>' : '') +
        (assignUrl ? '<p style="margin:18px 0 10px"><a href="' + escHtml(assignUrl) + '" style="display:inline-block;background:#5347cd;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:700;font-size:14px">' + escHtml(ctaLabel) + '</a></p><p style="font-size:12px;color:#64748b;word-break:break-all;margin:0">' + escHtml(assignUrl) + '</p>' : '') +
      '</div>' +
    '</div>';

  const text = subject + "\n\n" +
    bodyLine + "\n" +
    "- Student: " + studentName + (className ? (" (" + className + ")") : "") + "\n" +
    "- Assignment: " + quizTitle + "\n" +
    (dueStr ? ("- Due Date: " + dueStr + "\n") : "") +
    (teacherNote ? ("- Note: " + teacherNote + "\n") : "") +
    (assignUrl ? ("- Link: " + assignUrl + "\n") : "");

  return { subject: subject, html: html, text: text };
}


module.exports = {
  getAdminNotificationEmail,
  sendSmtpTlsEmail,
  sendAdminNotificationEmail,
  REQUIRED_EMAIL_ENV_KEYS,
  parseEmailAddresses,
  getEmailProviderHealth,
  hasConfiguredEmailProvider,
  sendTransactionalEmail,
  fmtIsoDisplay,
  buildLmsEmailTemplate
};
