"""Run the local static website on an available loopback port."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import webbrowser
BASE = Path(__file__).resolve().parent
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(BASE),**kwargs)
def main():
    for port in (8888,9000,8080,0):
        try:
            server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
            break
        except OSError:
            continue
    else:
        raise RuntimeError('Tidak dapat membuka server lokal.')
    with server:
        url=f'http://127.0.0.1:{server.server_port}/dashboard/index.html'
        print('Raja Ampat — Thermal Refugia Explorer')
        print(url,flush=True)
        print('Jangan tutup terminal. Ctrl+C untuk berhenti.')
        try: webbrowser.open(url)
        except Exception: pass
        try: server.serve_forever()
        except KeyboardInterrupt: pass
if __name__=='__main__':main()
