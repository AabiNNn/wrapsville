// build.js - siapkan folder dist untuk Vercel (hanya frontend statis)
// Jalankan: node build.js
//
// Env opsional di Vercel > Settings > Environment Variables:
//   WS_API_BASE = URL hosting PHP tempat API berjalan,
//                 contoh "https://api.wrapsville.com/" (akhiri dengan "/").
//                 Di-inject ke js/config.js saat build. Kosong = same origin.

const fs   = require("fs");
const path = require("path");

const apiBase = process.env.WS_API_BASE || "";
const root    = __dirname;
const dist    = path.join(root, "dist");

// Yang TIDAK ikut disalin ke dist:
// - artefak build/config : dist, node_modules, build.js, vercel.json
// - metadata repo        : .git (~19 MB, bikin deploy membengkak), .github, .vercel
// - backend PHP + MySQL  : api, database, uploads, .htaccess
//   (Vercel hanya statis; kredensial & data TIDAK boleh ikut ter-deploy)
// - kode sisi server lama: code.gs, rekap.gs
// - file kerja           : note.txt, screenshot, SETUP.md
const SKIP_EXACT = new Set([
  "dist", "node_modules", "build.js", "vercel.json",
  ".git", ".github", ".vercel", ".gitignore", ".vscode", ".DS_Store",
  "api", "database", "uploads", ".htaccess",
  "note.txt", "SETUP.md"
]);

function shouldSkip(name) {
  if (SKIP_EXACT.has(name)) return true;
  if (name.endsWith(".gs")) return true;
  if (/^Screenshot .*\.(png|jpe?g)$/i.test(name)) return true;
  return false;
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (shouldSkip(entry.name)) continue;
    const srcPath  = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(srcPath, destPath);
    else fs.copyFileSync(srcPath, destPath);
  }
}

// Mulai dari dist bersih supaya sisa build sebelumnya tidak ikut ter-deploy
fs.rmSync(dist, { recursive: true, force: true });
copyDir(root, dist);

// Inject alamat API ke js/config.js.
// JSON.stringify dipakai supaya URL dengan karakter aneh tidak merusak file JS.
if (apiBase) {
  const configPath = path.join(dist, "js", "config.js");
  const config = fs.readFileSync(configPath, "utf8");
  fs.writeFileSync(
    configPath,
    config.replace('window.WS_API_BASE = "";', `window.WS_API_BASE = ${JSON.stringify(apiBase)};`)
  );
}

console.log("Build selesai. WS_API_BASE:", apiBase ? apiBase : "(kosong - same origin)");
