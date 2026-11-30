"""Отдаёт локальные файлы и публичные звуковые ресурсы стенда."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if path.startswith('/audio/'):
            path = '/public' + path
        return super().translate_path(path)
ThreadingHTTPServer(('127.0.0.1', 43826), Handler).serve_forever()
