#!/usr/bin/env bash
# Ouvre un salon de Nodz local au web, le temps d'une séance, par un tunnel Cloudflare rapide (adresse
# https://….trycloudflare.com, sans compte Cloudflare). Depuis la racine du dépôt :
#   ./deploy/share.sh        puis, dans Nodz (http://127.0.0.1:8000/universe) : Inviter, Ouvrir un salon, copier un lien
# Par le tunnel, on n'atteint que la porte d'un salon ouvert, puis ce salon en visiteur (toolbox/visitors.py,
# TunnelGate) ; son univers, l'administration et la connexion restent fermés. Ctrl+C ferme le tunnel et Nodz.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT=${PORT:-8000}
VERSION=2026.11.2  # cloudflared, release officielle (github.com/cloudflare/cloudflared)

./deploy/local.sh --no-run

# cloudflared : celui du système, sinon le nôtre ; téléchargé une fois, sa somme SHA-256 vérifiée contre celle que
# GitHub publie pour cette release.
CLOUDFLARED=$(command -v cloudflared || true)
if [ -z "$CLOUDFLARED" ]; then
    CLOUDFLARED=.venv/bin/cloudflared
    if [ ! -x "$CLOUDFLARED" ]; then
        case "$(uname -m)" in
            x86_64) ARCH=amd64 ;;
            aarch64|arm64) ARCH=arm64 ;;
            *) echo "Architecture $(uname -m) : installe cloudflared toi-même (https://github.com/cloudflare/cloudflared)"; exit 1 ;;
        esac
        ASSET=cloudflared-linux-$ARCH
        echo "Téléchargement de cloudflared $VERSION ($ASSET)…"
        EXPECTED=$(curl -fsSL "https://api.github.com/repos/cloudflare/cloudflared/releases/tags/$VERSION" | .venv/bin/python -c "
import json, sys
assets = {a['name']: a.get('digest') or '' for a in json.load(sys.stdin)['assets']}
print(assets.get('$ASSET', '').removeprefix('sha256:'))")
        [ -n "$EXPECTED" ] || { echo "Somme SHA-256 de $ASSET introuvable : installe cloudflared toi-même."; exit 1; }
        TMP=$(mktemp)
        curl -fsSL -o "$TMP" "https://github.com/cloudflare/cloudflared/releases/download/$VERSION/$ASSET"
        if [ "$(sha256sum "$TMP" | cut -d' ' -f1)" != "$EXPECTED" ]; then
            rm -f "$TMP"
            echo "Somme SHA-256 différente de celle publiée : cloudflared refusé."
            exit 1
        fi
        chmod +x "$TMP"
        mv "$TMP" "$CLOUDFLARED"
    fi
fi

LOG=$(mktemp)
"$CLOUDFLARED" tunnel --no-autoupdate --url "http://127.0.0.1:$PORT" > "$LOG" 2>&1 &
TUNNEL=$!
trap 'kill "$TUNNEL" 2>/dev/null; rm -f "$LOG"' EXIT

URL=""
for _ in $(seq 60); do
    URL=$(grep -o 'https://[-a-z0-9]*\.trycloudflare\.com' "$LOG" | head -1 || true)
    [ -n "$URL" ] && break
    kill -0 "$TUNNEL" 2>/dev/null || { cat "$LOG"; echo "Le tunnel n'a pas démarré."; exit 1; }
    sleep 1
done
[ -n "$URL" ] || { cat "$LOG"; echo "Pas d'adresse publique après 60 s."; exit 1; }

echo "Tunnel ouvert : $URL"
echo "Nodz : http://127.0.0.1:$PORT/universe, bouton Inviter, Ouvrir un salon : les liens donnés sont publics."
echo "Ctrl+C ferme le tunnel et Nodz."
NODZ_SHARE=1 NODZ_PUBLIC_URL="$URL" .venv/bin/daphne -b 127.0.0.1 -p "$PORT" nodz.asgi:application
