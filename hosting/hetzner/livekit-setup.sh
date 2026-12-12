#!/usr/bin/env bash
# Einmalig als root: Schlüssel für LiveKit (In-App-Anrufe) anlegen und dem App-Backend geben.
#   bash /opt/xyntal/site/hosting/hetzner/livekit-setup.sh
# Schon vorhandene Schlüssel bleiben; das Skript kann gefahrlos noch einmal laufen.
set -euo pipefail

ROOT=/opt/xyntal
SECRETS=$ROOT/secrets
umask 077

if [ -s "$SECRETS/livekit.env" ]; then
  echo "LiveKit-Schlüssel gibt es schon ($SECRETS/livekit.env), bleiben unverändert."
  KEY=$(sed -n 's/^LIVEKIT_KEYS="\{0,1\}\([^:]*\):.*/\1/p' "$SECRETS/livekit.env")
  SECRET=$(sed -n 's/^LIVEKIT_KEYS="\{0,1\}[^:]*: *\([^"]*\)"\{0,1\}$/\1/p' "$SECRETS/livekit.env")
else
  KEY="API$(openssl rand -hex 6)"
  SECRET=$(openssl rand -base64 36 | tr -d '\n/+=')
  printf 'LIVEKIT_KEYS="%s: %s"\n' "$KEY" "$SECRET" > "$SECRETS/livekit.env"
  echo "Neue LiveKit-Schlüssel in $SECRETS/livekit.env."
fi

touch "$SECRETS/api.env"
# Alte mediasoup-Einstellung entfernen und LIVEKIT_* (neu) setzen.
sed -i '/^CALLS_MEDIA_/d;/^LIVEKIT_/d' "$SECRETS/api.env"
cat >> "$SECRETS/api.env" <<EOT
LIVEKIT_URL=wss://livekit.xyntal.de
LIVEKIT_API_URL=http://livekit:7880
LIVEKIT_API_KEY=$KEY
LIVEKIT_API_SECRET=$SECRET
EOT
chmod 600 "$SECRETS/api.env" "$SECRETS/livekit.env"
echo "App-Backend kennt LiveKit jetzt ($SECRETS/api.env)."

cd "$ROOT/site/hosting/hetzner"
docker compose up -d livekit
# api.env wird nur beim Erzeugen des Containers gelesen.
docker compose up -d --force-recreate --no-deps api
echo
echo "Fertig. Prüfen: curl -s https://livekit.xyntal.de  (Antwort: OK)"
