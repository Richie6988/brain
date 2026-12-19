#!/usr/bin/env bash
# Nodz en local sur un PC Linux, pour soi seul (sans root). Depuis la racine du dépôt :
#   ./deploy/local.sh            installe ou met à jour, puis lance http://127.0.0.1:8000/universe
#   ./deploy/local.sh --no-run   installe ou met à jour sans lancer
# Relançable sans risque : le .env, la base (db.sqlite3) et les fichiers (nodzapp/media) sont gardés.
# Pas d'écran de connexion : la page ouvre directement le compte local (NODZ_LOCAL_EMAIL=... au premier passage pour
# choisir son adresse). Le mot de passe affiché au premier passage ne sert que si NODZ_AUTOLOGIN est retiré du .env.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT=${PORT:-8000}

PY=""
for candidate in python3.13 python3.12 python3; do
    if command -v "$candidate" >/dev/null && "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 12))'; then
        PY=$candidate; break
    fi
done
[ -n "$PY" ] || { echo "Python 3.12 ou plus requis (ex. sudo apt install python3.12-venv)"; exit 1; }

[ -d .venv ] || "$PY" -m venv .venv
.venv/bin/pip install -q --disable-pip-version-check -r requirements.txt

if [ ! -f .env ]; then
    SECRET=$(.venv/bin/python -c "import secrets; print(secrets.token_urlsafe(50))")
    # DJANGO_DEBUG=1 : en http, les cookies sécurisés du mode production empêcheraient la connexion.
    cat > .env <<EOF
DJANGO_SECRET_KEY=$SECRET
DJANGO_DEBUG=1
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
NODZ_PRIVATE=1
NODZ_AUTOLOGIN=1
NODZ_LOCAL_EMAIL=${NODZ_LOCAL_EMAIL:-local@nodz.local}
EOF
    chmod 600 .env
fi
# Ouvert sans connexion sur ce PC (ajouté aussi à un .env plus ancien).
grep -q '^NODZ_AUTOLOGIN=' .env || echo 'NODZ_AUTOLOGIN=1' >> .env

.venv/bin/python manage.py migrate --noinput -v0
.venv/bin/python manage.py collectstatic --noinput -v0
.venv/bin/python manage.py bootstrap

[ "${1:-}" = "--no-run" ] && exit 0
echo "Nodz : http://127.0.0.1:$PORT/universe (Ctrl+C pour arrêter)"
exec .venv/bin/daphne -b 127.0.0.1 -p "$PORT" nodz.asgi:application
