/* Zero-dependency static site builder for Vercel / static hosting */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

const STATIC_FILES = [
  "index.html",
  "converter.html",
  "vocab.html",
  "style.css",
  "vocab.css",
  "ai-providers-config.js",
  "quiz-core.js",
  "digitizer-engine.js",
  "features.js",
  "ui-core.js",
  "app.js",
  "adaptive.js",
  "translations.js",
  "ai-transport.js",
  "converter.js",
  "studio.js",
  "lms.js",
  "vocab.js",
  "cloud-share-pdf.js",
  "vendor/qrcode.min.js",
  "data/manifest.json",
  "data/vocab/default-vocab.json"
];

function inspect(dir){
  if(!fs.existsSync(dir))return;
  if(fs.lstatSync(dir).isSymbolicLink())throw Error("Không ghi đè liên kết trong dist");
  for(const item of fs.readdirSync(dir,{withFileTypes:true})){
    const f=path.join(dir,item.name),rel=path.relative(DIST,f).split(path.sep).join("/");
    if(item.isDirectory()){inspect(f);continue;}
    if(!item.isFile()||(!STATIC_FILES.includes(rel)&&rel!=="build.json"))throw Error("Cần giữ riêng tệp ngoài manifest trước build: "+rel);
  }
}
inspect(DIST);
fs.mkdirSync(DIST, { recursive: true });

for (const rel of STATIC_FILES) {
  const src = path.join(ROOT, rel);
  const dst = path.join(DIST, rel);
  if (!fs.existsSync(src)) {
    throw new Error("Missing static asset: " + rel);
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const tmp=dst+"."+process.pid+".tmp";
  fs.copyFileSync(src,tmp,fs.constants.COPYFILE_EXCL);
  fs.renameSync(tmp,dst);
}

console.log("Built static bundle to dist/ (" + STATIC_FILES.length + " files)");
const manifest = Object.fromEntries(STATIC_FILES.map(name=>[name,require("node:crypto").createHash("sha256").update(fs.readFileSync(path.join(DIST,name))).digest("hex")]));
const output=path.join(DIST,"build.json");
const temp=output+"."+process.pid+".tmp";
fs.writeFileSync(temp,JSON.stringify(manifest,null,2),{flag:"wx"});
fs.renameSync(temp,output);
