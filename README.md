# Nodz Next

Mind map multidimensionnel (Django + SVG), léger : pas d'IA, tout se passe dans le navigateur et dans la base du
serveur. Voir `CLAUDE.md` pour la feuille de route.

## Installation locale

Usage personnel sur Linux, en une commande depuis la racine du dépôt :

```bash
./deploy/local.sh
```

Le script crée `.venv` et `.env` (Nodz privé, `NODZ_PRIVATE=1`), migre, crée ton compte et lance
http://127.0.0.1:8000/universe, qui s'ouvre directement sur ton univers, sans écran de connexion (`NODZ_AUTOLOGIN=1`,
depuis ce PC seulement). Relançable pour mettre à jour.

Ouvrir un salon au web depuis ce PC : `./deploy/share.sh` (à la place de `local.sh`). Il ouvre un tunnel Cloudflare
rapide (adresse `https://….trycloudflare.com`, sans compte ; `cloudflared` téléchargé une fois, somme SHA-256 vérifiée).
Dans Nodz, Inviter puis Ouvrir un salon : les deux liens donnés (éditer, lecture seule) sont publics. Par le tunnel, on
n'atteint que la porte du salon, puis ce salon en visiteur. Ctrl+C ferme tout.

Installation à la main, pour développer :

Prérequis : Python 3.12 ou plus (le code utilise des f-strings imbriquées, PEP 701).

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate && python manage.py bootstrap
python manage.py runserver
```

`bootstrap` crée l'utilisateur local (`local@nodz.local` par défaut, superuser) avec son layer `Home`, et affiche le mot de passe généré. Il est idempotent. Pour fixer le mot de passe : `python manage.py bootstrap --password ...` ou `NODZ_LOCAL_PASSWORD` dans `.env`.

Ouvrir ensuite http://localhost:8000/universe puis LOGIN.

## Configuration

Toute la configuration passe par `.env` (voir `.env.example`). Sans `EMAIL_HOST`, les emails sont affichés dans la console. Hors `DJANGO_DEBUG=1`, un vrai `DJANGO_SECRET_KEY` est obligatoire.

Dépendance optionnelle à l'exécution : la base `GeoLite2-Country.mmdb` à la racine pour la géolocalisation. Les documents (PDF, Word, Excel, PowerPoint) sont dessinés par le navigateur : rien à installer sur le serveur.

## Déploiement

Voir `DEPLOY.md` (serveur de test : nginx + Daphne + systemd).

## Tests

```bash
python manage.py test
```
