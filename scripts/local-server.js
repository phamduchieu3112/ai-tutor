/* ============================================================
   AI Tutor (UET Master) – Local Server, Cloud Sync, Share & Admin API (port 5000)
   Run: node scripts/local-server.js
   ============================================================ */
const http = require("http");
const fs = require("fs");
const path = require("path");
const apiHandler = require("../api/index.js");

const PORT = Number(process.env.PORT) || 5000;
const ROOT = path.resolve(__dirname, "..","dist");
const assets=require("../dist/build.json");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, "http://localhost:" + PORT);
  const p = urlObj.pathname;

  if (p.startsWith("/api/")) {
    return apiHandler(req, res);
  }

  const name=p.slice(1);
  if(name==="build.json" || Object.hasOwn(assets,name)){
    const ext=path.extname(name).toLowerCase();
    res.writeHead(200,{"Content-Type":MIME[ext]||"application/octet-stream","Cache-Control":"no-cache"});
    return fs.createReadStream(path.join(ROOT,name)).pipe(res);
  }
  if(path.extname(name)){res.writeHead(404);return res.end("Not found");}
  const idx = path.join(ROOT, "index.html");
  if (fs.existsSync(idx)) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return fs.createReadStream(idx).pipe(res);
  }
  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("AI Tutor running at http://localhost:" + PORT);
});
