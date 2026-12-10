"""
webgis_3d/run_3d_cockpit.py (v2)
Server HTTP lokal anti-cache untuk Kokpit WebGIS 3D Raja Ampat v2.
"""
import http.server
import os
import socketserver
import webbrowser
from pathlib import Path

WEB_DIR = Path(__file__).resolve().parent


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


class ReusableTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


def main():
    os.chdir(WEB_DIR)
    for port in [8050, 8000, 8080, 8081]:
        try:
            httpd = ReusableTCPServer(("", port), NoCacheHandler)
            url = f"http://localhost:{port}/index.html"
            print(f"=== Kokpit WebGIS 3D Raja Ampat v2 aktif di: {url} ===")
            print("Tekan Ctrl + C di terminal untuk menghentikan server.")
            webbrowser.open(url)
            try:
                httpd.serve_forever()
            except KeyboardInterrupt:
                print("\n[INFO] Server dihentikan.")
            finally:
                httpd.server_close()
            return
        except OSError:
            continue
    print("[ERROR] Port lokal sedang dipakai.")


if __name__ == "__main__":
    main()