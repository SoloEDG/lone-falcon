#!/usr/bin/env python3
"""Play only the packaged web assets over loopback, with no installation."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile
import webbrowser

ROOT = Path(__file__).resolve().parent
DEFAULT = ROOT.parent / 'artifacts' / 'lone-falcon-0.7.2.apk'
TYPES = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
    '.wasm': 'application/wasm', '.json': 'application/json', '.glb': 'model/gltf-binary',
    '.jpg': 'image/jpeg', '.png': 'image/png', '.wav': 'audio/wav',
}


class Game(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == '/':
            path = '/index.html'
        if path == '/favicon.ico':
            self.send_response(204)
            self.end_headers()
            return
        try:
            data = self.server.assets[path]
        except KeyError:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', TYPES.get(Path(path).suffix, 'application/octet-stream'))
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='代号孤隼 · 本机试玩')
    parser.add_argument('apk', nargs='?', type=Path, default=DEFAULT)
    parser.add_argument('--no-open', action='store_true')
    args = parser.parse_args()
    if not args.apk.is_file():
        parser.error('请先运行 tools/build-apk.sh 或指定一个试玩 APK')
    with ZipFile(args.apk) as package, ThreadingHTTPServer(('127.0.0.1', 17874), Game) as server:
        package.getinfo('assets/index.html')
        # Python 3.9 ZipFile shares one seek cursor between request threads.
        # Read the small offline bundle once before the browser fans out.
        server.assets = {
            '/' + name[7:]: package.read(name)
            for name in package.namelist()
            if name.startswith('assets/') and not name.endswith('/')
        }
        url = 'http://127.0.0.1:17874/'
        print('绝命追逐 · 选择赤峡公路，再点驾车出发', url, flush=True)
        print('E 互动　W 油门　A/D 转向　S 倒车　空格刹车　F 开火　Q 后视　B 便道　Esc 暂停')
        print('保持此窗口打开。结束试玩后按 Control+C 停止。')
        if not args.no_open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
