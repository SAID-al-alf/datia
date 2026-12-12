#!/bin/bash
# Doble clic para abrir el Laboratorio de Datia (prueba con un video grabado).
# Usa el mismo servidor local que la app; si no está corriendo, lo inicia.
cd "$(dirname "$0")"
PUERTO=8123
if [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:$PUERTO/laboratorio/)" != "200" ]; then
  lsof -tiTCP:$PUERTO -sTCP:LISTEN | xargs kill 2>/dev/null
  sleep 0.5
  python3 servidor.py $PUERTO >/dev/null 2>&1 &
  sleep 1
fi
URL="http://localhost:$PUERTO/laboratorio/"
if [ -d "/Applications/Google Chrome.app" ]; then open -a "Google Chrome" "$URL"; else open "$URL"; fi
echo "Laboratorio de Datia en $URL"
echo "Deja esta ventana abierta mientras lo uses."
wait
