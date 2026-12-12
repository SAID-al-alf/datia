# Servidor local de Datia. Igual que "python3 -m http.server", pero le pide
# al navegador que no guarde copias viejas de los archivos, para que cada
# cambio en la app se vea al recargar.
import http.server
import sys


class SinCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()

    def log_message(self, *args):
        pass


puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
http.server.ThreadingHTTPServer(('', puerto), SinCache).serve_forever()
