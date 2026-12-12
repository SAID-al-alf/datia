#!/bin/bash
# Doble clic para abrir Datia V2: levanta el servidor local y abre el navegador.
cd "$(dirname "$0")"
PUERTO=8123
# Si hay un servidor viejo que ya no encuentra los archivos (404), se reinicia.
# También se reemplaza un servidor antiguo que deja al navegador usar copias viejas.
if [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:$PUERTO/index.html)" != "200" ] || \
   ! curl -sI http://localhost:$PUERTO/index.html | grep -qi "no-store"; then
  lsof -tiTCP:$PUERTO -sTCP:LISTEN | xargs kill 2>/dev/null
  sleep 0.5
  python3 servidor.py $PUERTO >/dev/null 2>&1 &
  sleep 1
fi
URL="http://localhost:$PUERTO"
if [ -d "/Applications/Google Chrome.app" ]; then
  open -a "Google Chrome" "$URL"
else
  open "$URL"
fi
echo "Datia V2 corriendo en $URL"
echo "Deja esta ventana abierta mientras uses Datia. Ciérrala para detener el servidor."
wait
