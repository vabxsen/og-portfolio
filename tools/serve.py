"""Read-only portfolio preview for machines without Node.js."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parent.parent
PORT = 5500
PUBLIC_FILES = {
    "index.html", "404.html", "404.js", "about-map.js", "art.js", "content.js",
    "favicon.svg", "keys-worker.js", "og-image.png", "robots.txt", "script.js",
    "site.webmanifest", "sitemap.xml", "style.css", "admin/index.html",
    "admin/admin.css", "admin/admin.js", "admin/format.js",
}
ASSET_TYPES = {".css", ".js", ".jpg", ".jpeg", ".png", ".svg", ".webp", ".woff2", ".mp3"}
COMPONENT = re.compile(r"[\w-]+(?:\.[\w-]+)*", re.ASCII)


def public_file(url):
    route = unquote(urlsplit(url).path, errors="strict")
    if route in ("/", "/admin", "/admin/"):
        route = "/index.html" if route == "/" else "/admin/index.html"
    if not route.startswith("/"):
        return None
    relative = route[1:]
    parts = relative.split("/")
    if not all(COMPONENT.fullmatch(part) for part in parts):
        return None
    candidate = ROOT.joinpath(*parts)
    is_asset = parts[0] == "assets" and candidate.suffix.lower() in ASSET_TYPES
    if relative not in PUBLIC_FILES and not is_asset:
        return None
    resolved = candidate.resolve()
    if resolved == candidate and resolved.is_file():
        return resolved
    return None


class Preview(SimpleHTTPRequestHandler):
    def send_head(self):
        if self.headers.get_all("Host") not in ([f"127.0.0.1:{PORT}"], [f"localhost:{PORT}"]):
            self.send_error(403)
            return None
        try:
            file = public_file(self.path)
            if file is not None:
                size = file.stat().st_size
                stream = file.open("rb")
        except (ValueError, OSError, RuntimeError):
            file = None
        if file is None:
            self.send_error(404)
            return None
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(str(file)))
        self.send_header("Content-Length", str(size))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        return stream


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", PORT), Preview) as server:
        print(f"Previewing at http://127.0.0.1:{PORT} (close this window to stop)")
        server.serve_forever()
