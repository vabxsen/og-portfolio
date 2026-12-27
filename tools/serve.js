// Tiny local server for previewing the site, used by preview.bat.
// Run: node tools/serve.js [port]   (default port 5500). Close the window or press Ctrl+C to stop.
// It also runs the edit page, at http://localhost:5500/admin/. There it needs no sign-in, and saves into this folder:
// nothing goes live. Only this computer can open it, not others on the same Wi-Fi. Lives in tools/, which .vercelignore keeps off the live site.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { answer, versionOf, Refusal } = require("../api/_admin.js");

const root = path.resolve(__dirname, "..");
const port = Number(process.argv[2]) || 5500;
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
};

const pendingPictures = new Map();
const store = {
  where: "computer",
  github: (link, { headers } = {}) => fetch(`https://api.github.com${link}`, { headers: { "User-Agent": "portfolio-admin", ...headers }, signal: AbortSignal.timeout(9000) }),
  async read() {
    const text = await fs.promises.readFile(path.join(root, "content.js"), "utf8");
    return { text, version: versionOf(text.replace(/\r\n/g, "\n")) };
  },
  async keep(file, bytes) {
    const id = versionOf(bytes);
    pendingPictures.set(file, { id, bytes });
    return id;
  },
  async save({ text, pictures }) {
    const uploads = pictures.map(({ path: file, id }) => {
      const upload = pendingPictures.get(file);
      if (upload?.id !== id) throw new Refusal(409, "That picture is no longer staged. Save again to upload it");
      return { file, upload };
    });
    await Promise.all(uploads.map(({ file, upload }) => fs.promises.writeFile(path.join(root, file), upload.bytes)));
    await fs.promises.writeFile(path.join(root, "content.js"), text);
    uploads.forEach(({ file, upload }) => {
      if (pendingPictures.get(file) === upload) pendingPictures.delete(file);
    });
  },
};

/** The edit page's requests. Only from this computer, and only from the page itself */
async function admin(req, res) {
  const say = (status, body) => {
    res.writeHead(status, { "Content-Type": types[".json"], "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
  };
  const here = [`localhost:${port}`, `127.0.0.1:${port}`].includes(req.headers.host) && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
  if (!here || (req.method === "POST" && req.headers.origin !== `http://${req.headers.host}`)) return say(403, { say: "The edit page only works on this computer" });
  let ask = null;
  if (req.method === "POST") {
    const parts = [];
    for await (const part of req) parts.push(part);
    try { ask = JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { return say(400, { say: "The page sent something unreadable" }); }
  }
  const { status, body } = await answer(ask, store);
  return say(status, body);
}

function serve(req, res) {
  // Same as the live site: unknown paths get the 404 page
  const missing = () => {
    res.writeHead(404, { "Content-Type": types[".html"] });
    fs.createReadStream(path.join(root, "404.html")).pipe(res);
  };
  let url;
  try {
    url = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    res.writeHead(400);
    return res.end();
  }
  // Like the live site: hidden files and folders (.git and the like) don't exist. A NUL can't be part of a file's name
  if (/[\\/]\.|\0/.test(url)) return missing();
  if (url === "/api/admin") return void admin(req, res).catch(() => res.destroy());
  if (url === "/admin") { // like the live site
    res.writeHead(308, { Location: "/admin/" });
    return res.end();
  }
  if (url.endsWith("/")) url += "index.html";
  const file = path.join(root, path.normalize(url));
  // Never serve anything outside the project folder
  if (!file.startsWith(root + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  fs.readFile(file, (err, data) => {
    if (err) return missing();
    res.writeHead(200, { "Content-Type": types[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(data);
  });
}

// "localhost" can mean either of these two addresses. Both are this computer talking to itself
http.createServer(serve).listen(port, "127.0.0.1", () => console.log(`Previewing at http://localhost:${port} (close this window to stop)`));
http.createServer(serve).on("error", (error) => { if (error.code === "EADDRINUSE") throw error; }).listen(port, "::1"); // some computers don't have this one
