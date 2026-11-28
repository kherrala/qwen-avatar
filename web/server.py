#!/usr/bin/env python3
"""
Lightweight zero-dependency web server + streaming Strata API reverse proxy
for the 3D Talking-Head Avatar demo (desktop & mobile friendly).

Serves:
  /             -> ./web/
  /assets/*     -> ../assets/ (avatar_default.glb, avatar_masculine.glb)
  /api/strata/* -> proxies to http://192.168.1.36:8080/* (or X-Strata-URL header)
                   with full SSE streaming support and CORS headers.
"""
import argparse
import gzip
import http.client
import json
import mimetypes
import os
import posixpath
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

WEB_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.normpath(os.path.join(WEB_DIR, ".."))
ASSETS_DIR = os.path.join(PROJECT_ROOT, "assets")
DEFAULT_STRATA_URL = os.environ.get("STRATA_URL", "http://192.168.1.36:47832")
HAS_LOCAL_SAY = os.path.isfile("/usr/bin/say")

mimetypes.add_type("model/gltf-binary", ".glb")
mimetypes.add_type("model/gltf+json", ".gltf")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("image/webp", ".webp")

GZIP_EXTS = {".glb", ".gltf", ".js", ".css", ".html", ".json", ".svg"}
_GZIP_CACHE = {}  # path -> (mtime_ns, size, gz_bytes)
_GZIP_LOCK = threading.Lock()


class AvatarProxyHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        print(f"[{self.address_string()}] {fmt % args}")

    def _send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Strata-URL")

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        if self.path.startswith("/api/strata/"):
            self._proxy_to_strata("GET")
        elif self.path == "/api/config":
            payload = json.dumps({
                "defaultStrataUrl": DEFAULT_STRATA_URL,
                "localTtsAvailable": HAS_LOCAL_SAY,
            }).encode("utf-8")
            self.send_response(200)
            self._send_cors_headers()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        else:
            self._serve_static()

    def do_POST(self):
        if self.path.startswith("/api/strata/"):
            self._proxy_to_strata("POST")
        elif self.path == "/api/tts":
            self._handle_local_tts()
        else:
            self.send_error(404, "Not found")

    def _handle_local_tts(self):
        """Synthesize local WAV speech (Satu/Samantha/Daniel via macOS say+ffmpeg) for real-time WebAudio FFT lip-sync!"""
        if not HAS_LOCAL_SAY:
            self.send_error(501, "Local TTS unavailable on this host")
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            req = json.loads(raw.decode("utf-8"))
            text = (req.get("text") or "").strip()[:1200]
            lang = (req.get("lang") or "fi-FI").lower()
            gender = (req.get("gender") or "feminine").lower()
            rate = float(req.get("rate") or 1.0)
            if not text:
                self.send_error(400, "Empty TTS text")
                return

            if lang.startswith("fi"):
                voice = "Satu"
            elif gender == "masculine":
                voice = "Daniel"
            else:
                voice = "Samantha"

            # Apply smoky, low sleazy baritone formant + chest-bass EQ on masculine local TTS!
            # (Finnish macOS Satu shifts ~0.67x down into deep baritone; English Daniel shifts ~0.88x.)
            need_masc_shift = (gender == "masculine")
            ffmpeg_bin = shutil.which("ffmpeg") or ("/opt/homebrew/bin/ffmpeg" if os.path.isfile("/opt/homebrew/bin/ffmpeg") else None)

            base_wpm = 168 if gender == "masculine" else 182
            wpm = str(int(max(115, min(260, round(base_wpm * rate)))))
            with tempfile.TemporaryDirectory() as tmpdir:
                wav_path = os.path.join(tmpdir, "out.wav")
                raw_wav = os.path.join(tmpdir, "raw.wav") if (need_masc_shift and ffmpeg_bin) else wav_path
                # Direct native WAV synthesis via macOS say (~0.35s, skips ffmpeg subprocess overhead when not needed!)
                res_wav = subprocess.run(
                    ["/usr/bin/say", "-v", voice, "-r", wpm, "--file-format=WAVE", "--data-format=LEI16@22050", "-o", raw_wav, text],
                    timeout=20,
                    stderr=subprocess.DEVNULL,
                )
                if res_wav.returncode != 0 or not os.path.isfile(raw_wav) or os.path.getsize(raw_wav) < 64:
                    aiff_path = os.path.join(tmpdir, "out.aiff")
                    subprocess.run(["/usr/bin/say", "-v", voice, "-r", wpm, "-o", aiff_path, text], check=True, timeout=20)
                    subprocess.run(
                        [ffmpeg_bin or "ffmpeg", "-y", "-loglevel", "error", "-i", aiff_path, "-ar", "22050", "-ac", "1", raw_wav],
                        check=True,
                        timeout=15,
                    )
                if need_masc_shift and ffmpeg_bin and raw_wav != wav_path:
                    # Natural conversational male vocal-tract formant shift (clean Finnish mid-baritone, no muddy boom)
                    if lang.startswith("fi"):
                        af = "asetrate=22050*0.77,aresample=22050,atempo=1.30,equalizer=f=130:t=q:w=1.2:g=2.5,equalizer=f=2400:t=q:w=1.3:g=1.5,lowpass=f=6800"
                    else:
                        af = "asetrate=22050*0.95,aresample=22050,atempo=1.05,equalizer=f=130:t=q:w=1.2:g=2.0,lowpass=f=7200"
                    subprocess.run(
                        [ffmpeg_bin, "-y", "-loglevel", "error", "-i", raw_wav, "-af", af, "-ar", "22050", "-ac", "1", wav_path],
                        check=True,
                        timeout=15,
                    )
                with open(wav_path, "rb") as f:
                    wav_bytes = f.read()

            self.send_response(200)
            self._send_cors_headers()
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(wav_bytes)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(wav_bytes)
        except Exception as exc:
            err = json.dumps({"error": f"Local TTS failed: {exc}"}).encode("utf-8")
            self.send_response(500)
            self._send_cors_headers()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(err)))
            self.end_headers()
            self.wfile.write(err)

    def _serve_static(self):
        parsed = urllib.parse.urlparse(self.path)
        rel_path = posixpath.normpath(urllib.parse.unquote(parsed.path))
        if rel_path == "/" or rel_path == ".":
            rel_path = "/index.html"

        if rel_path.startswith("/assets/"):
            base_dir = ASSETS_DIR
            sub = rel_path[len("/assets/"):]
        else:
            base_dir = WEB_DIR
            sub = rel_path.lstrip("/")

        full_path = os.path.normpath(os.path.join(base_dir, sub))
        if not full_path.startswith(base_dir) or not os.path.isfile(full_path):
            self.send_error(404, f"File not found: {rel_path}")
            return

        st = os.stat(full_path)
        etag = f'W/"{st.st_mtime_ns}-{st.st_size}"'
        has_ver = bool(parsed.query)
        cache_ctrl = "public, max-age=86400" if has_ver else "public, max-age=0, must-revalidate"
        if self.headers.get("If-None-Match") == etag:
            self.send_response(304)
            self._send_cors_headers()
            self.send_header("ETag", etag)
            self.send_header("Cache-Control", cache_ctrl)
            self.end_headers()
            return

        ctype, _ = mimetypes.guess_type(full_path)
        ctype = ctype or "application/octet-stream"
        ext = os.path.splitext(full_path)[1].lower()
        accept_enc = self.headers.get("Accept-Encoding", "")
        use_gzip = ("gzip" in accept_enc) and (ext in GZIP_EXTS) and (st.st_size >= 1024)

        if use_gzip:
            with _GZIP_LOCK:
                cached = _GZIP_CACHE.get(full_path)
                if cached and cached[0] == st.st_mtime_ns and cached[1] == st.st_size:
                    gz_bytes = cached[2]
                else:
                    gz_bytes = None
            if gz_bytes is None:
                with open(full_path, "rb") as f:
                    raw = f.read()
                gz_bytes = gzip.compress(raw, compresslevel=5)
                with _GZIP_LOCK:
                    _GZIP_CACHE[full_path] = (st.st_mtime_ns, st.st_size, gz_bytes)
            self.send_response(200)
            self._send_cors_headers()
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
            self.send_header("Content-Length", str(len(gz_bytes)))
            self.send_header("ETag", etag)
            self.send_header("Cache-Control", cache_ctrl)
            self.end_headers()
            self.wfile.write(gz_bytes)
            return

        self.send_response(200)
        self._send_cors_headers()
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(st.st_size))
        self.send_header("ETag", etag)
        self.send_header("Cache-Control", cache_ctrl)
        self.end_headers()

        with open(full_path, "rb") as f:
            while True:
                chunk = f.read(65536)
                if not chunk:
                    break
                self.wfile.write(chunk)

    def _proxy_to_strata(self, method):
        target_base = self.headers.get("X-Strata-URL", DEFAULT_STRATA_URL).strip().rstrip("/")
        parsed_target = urllib.parse.urlparse(target_base)
        if parsed_target.scheme not in ("http", "https") or not parsed_target.hostname:
            self.send_error(400, f"Invalid Strata URL: {target_base}")
            return

        upstream_path = self.path[len("/api/strata"):]
        if not upstream_path.startswith("/"):
            upstream_path = "/" + upstream_path
        if parsed_target.path and parsed_target.path != "/":
            upstream_path = parsed_target.path.rstrip("/") + upstream_path

        body = None
        if method == "POST":
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(length) if length > 0 else b""

        port = parsed_target.port or (443 if parsed_target.scheme == "https" else 80)
        conn_cls = http.client.HTTPSConnection if parsed_target.scheme == "https" else http.client.HTTPConnection
        # Short 5s timeout for startup /v1/models probes; keep 300s for LLM streaming POSTs
        req_timeout = 5 if method == "GET" else 300
        conn = conn_cls(parsed_target.hostname, port, timeout=req_timeout)

        fwd_headers = {
            "Host": parsed_target.netloc,
            "Accept": self.headers.get("Accept", "*/*"),
            "Connection": "close",
        }
        if self.headers.get("Content-Type"):
            fwd_headers["Content-Type"] = self.headers.get("Content-Type")
        if self.headers.get("Authorization"):
            fwd_headers["Authorization"] = self.headers.get("Authorization")

        try:
            conn.request(method, upstream_path, body=body, headers=fwd_headers)
            resp = conn.getresponse()

            self.send_response(resp.status)
            self._send_cors_headers()
            content_type = resp.getheader("Content-Type", "application/json")
            self.send_header("Content-Type", content_type)
            is_stream = "text/event-stream" in content_type.lower() or resp.getheader("Transfer-Encoding") == "chunked"

            if is_stream:
                self.send_header("Cache-Control", "no-cache")
                self.send_header("X-Accel-Buffering", "no")
                self.send_header("Connection", "close")
                self.end_headers()
                # Line-by-line unbuffered flush so every SSE token & keep-alive arrives instantly!
                while True:
                    line = resp.readline()
                    if not line:
                        break
                    self.wfile.write(line)
                    self.wfile.flush()
                self.close_connection = True
            else:
                data = resp.read()
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Connection", "close")
                self.end_headers()
                self.wfile.write(data)
                self.close_connection = True
        except (socket.timeout, ConnectionRefusedError, OSError) as exc:
            err = json.dumps({"error": f"Cannot reach Strata backend at {target_base}: {exc}"}).encode("utf-8")
            self.send_response(502)
            self._send_cors_headers()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(err)))
            self.end_headers()
            self.wfile.write(err)
        finally:
            conn.close()


def get_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("192.168.1.1", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def ensure_dev_https_cert(lan_ip):
    cert_dir = os.path.join(tempfile.gettempdir(), "qwen_avatar_tls")
    os.makedirs(cert_dir, exist_ok=True)
    cert_file = os.path.join(cert_dir, "cert.pem")
    key_file = os.path.join(cert_dir, "key.pem")
    if not (os.path.isfile(cert_file) and os.path.isfile(key_file)):
        san = f"DNS:localhost,IP:127.0.0.1,IP:{lan_ip}"
        subprocess.run(
            [
                "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
                "-keyout", key_file, "-out", cert_file, "-days", "365",
                "-subj", "/CN=localhost",
                "-addext", f"subjectAltName={san}",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    return cert_file, key_file


def main():
    global DEFAULT_STRATA_URL
    parser = argparse.ArgumentParser(description="3D Talking-Head Avatar Web Server + Strata Proxy")
    parser.add_argument("--host", default="0.0.0.0", help="Bind host (default 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8090, help="Bind port (default 8090)")
    parser.add_argument("--strata", default=DEFAULT_STRATA_URL, help="Default Strata backend URL")
    parser.add_argument("--https", action="store_true", help="Serve over HTTPS (enables webcam/mic on LAN IPs & mobile)")
    args = parser.parse_args()

    DEFAULT_STRATA_URL = args.strata.rstrip("/")

    server = ThreadingHTTPServer((args.host, args.port), AvatarProxyHandler)
    lan_ip = get_lan_ip()
    scheme = "http"
    if args.https:
        cert_file, key_file = ensure_dev_https_cert(lan_ip)
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(certfile=cert_file, keyfile=key_file)
        server.socket = ctx.wrap_socket(server.socket, server_side=True)
        scheme = "https"

    print(f"3D Talking-Head Avatar Server running:")
    print(f"  Desktop: {scheme}://localhost:{args.port}")
    print(f"  Mobile : {scheme}://{lan_ip}:{args.port}")
    print(f"  Strata : {DEFAULT_STRATA_URL} (proxied via /api/strata/*)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")


if __name__ == "__main__":
    main()
