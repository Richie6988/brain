# Déploiement du serveur de test

Nodz est servi sous **https://paintit.click/nodz/**, sur le même VPS que paintit, par **Daphne** (ASGI, car Nodz utilise un WebSocket).

- Nodz tourne sous l'utilisateur `nodz`, dans `/home/nodz/brain`, sur `127.0.0.1:8001`.
- Seule modification de paintit : la ligne `include snippets/nodz.conf;` dans son bloc `server` HTTPS (fichier `deploy/nginx-nodz-path.conf`).
- Les cookies de Nodz s'appellent `nodz_sessionid` et `nodz_csrftoken`, limités à `/nodz/` : aucune collision avec les sessions de paintit.

## Usage personnel

Nodz privé (`NODZ_PRIVATE=1`) : pas de bouton Invité ni d'inscription, `/guest`, `/register` et le parrainage répondent
403. Seul le compte créé par `manage.py bootstrap` se connecte.

- **PC Linux** : `./deploy/local.sh` à la racine du dépôt (voir README). Pas d'écran de connexion : `NODZ_AUTOLOGIN=1`
  ouvre le compte `NODZ_LOCAL_EMAIL` pour les requêtes venues de 127.0.0.1, jamais derrière un proxy ; refusé au
  démarrage sans `DJANGO_DEBUG=1`, donc impossible sur le VPS. Changer un mot de passe sans se connecter :
  `manage.py changepassword <adresse>`. Salon ouvert au web : `./deploy/share.sh` (tunnel Cloudflare rapide, voir
  README) ; par le tunnel, seuls la porte d'un salon ouvert et ce salon en visiteur répondent. Données : `db.sqlite3` et `nodzapp/media` ;
  les copier suffit à sauvegarder. Pour un démarrage automatique à l'ouverture de session,
  `~/.config/systemd/user/nodz.service` :

  ```ini
  [Service]
  WorkingDirectory=%h/brain
  ExecStart=%h/brain/.venv/bin/daphne -b 127.0.0.1 -p 8000 nodz.asgi:application
  Restart=on-failure
  [Install]
  WantedBy=default.target
  ```

  puis `systemctl --user enable --now nodz` (adapter `%h/brain` au chemin du dépôt).
- **VPS** : installation ci-dessous (le `.env` généré contient `NODZ_PRIVATE=1`), puis `bootstrap` pour créer ton
  compte. Tant que la branche `phase-4` n'est pas fusionnée, remplacer `main` par `phase-4` dans l'URL et l'argument
  d'`install.sh`. Sur une installation existante : ajouter `NODZ_PRIVATE=1` à `/home/nodz/brain/.env`, puis
  `sudo systemctl restart nodz`.

## Installation en une commande

```bash
ssh root@<serveur>
curl -fsSL https://raw.githubusercontent.com/Richie6988/brain/main/deploy/install.sh -o install.sh
bash install.sh main
sudo -u nodz /home/nodz/brain/.venv/bin/python /home/nodz/brain/manage.py bootstrap --email <toi> --password <mot de passe>
```

Le script est relançable. Il installe le venv, génère `.env` (clé secrète aléatoire, `NODZ_URL_PREFIX=/nodz`), migre, installe le service systemd et la règle sudoers de redémarrage, copie le bloc nginx dans `/etc/nginx/snippets/nodz.conf` puis ajoute l'`include` au site de paintit. Avant de toucher au site de paintit, il le sauvegarde (`.bak-nodz`) et le restaure si `nginx -t` échoue. Il s'arrête si le port 8001 est déjà pris ou si le site de paintit est introuvable (`PAINTIT_SITE=...` pour un autre chemin que `/etc/nginx/sites-available/paintit`).

`.env` généré :

```
DJANGO_SECRET_KEY=<aléatoire>
DJANGO_DEBUG=0
DJANGO_ALLOWED_HOSTS=paintit.click,127.0.0.1
DJANGO_CSRF_TRUSTED_ORIGINS=https://paintit.click
NODZ_URL_PREFIX=/nodz
SQLITE_PATH=/home/nodz/brain/db.sqlite3
NODZ_PRIVATE=1
```

`127.0.0.1` dans `DJANGO_ALLOWED_HOSTS` sert au healthcheck local.

## Mises à jour

```bash
sudo -iu nodz /home/nodz/brain/deploy/update.sh
```

Le script fait `git pull`, installe les dépendances, migre, collecte les statiques, lance `check --deploy`, redémarre le service et interroge `/healthz`.

## Passage à Nodz sans IA (une fois)

La migration `toolbox.0013_remove_ai` supprime la dimension « Gardien » de chaque compte (ses nodes et liens), puis
les tables de l'IA et les champs Stripe. Elle est irréversible : sauvegarder la base avant la mise à jour.

```bash
sudo -u nodz cp /home/nodz/brain/db.sqlite3 /home/nodz/brain/db.sqlite3.avant-sans-ia
sudo -iu nodz /home/nodz/brain/deploy/update.sh
```

Puis le ménage de ce qui ne sert plus :

```bash
sudo rm -f /etc/cron.d/nodz-schedules
sudo -u nodz rm -rf /home/nodz/brain/var/models /home/nodz/brain/var/workspace /home/nodz/brain/var/pyenv /home/nodz/brain/var/sd
sudo -u nodz /home/nodz/brain/.venv/bin/pip uninstall -y llama-cpp-python huggingface_hub stripe
sudo -u nodz sed -i -E '/^(MODELS_DIR|HF_TOKEN|LLM_[A-Z_]+|GUARDIAN_[A-Z_]+|WORKSPACE_DIR|MCP_SERVERS|SD_BIN|BRAVE_API_KEY|SEARXNG_URL|STRIPE_[A-Z_]+|PREMIUM_PRICE_LABEL)=/d' /home/nodz/brain/.env
sudo cp /home/nodz/brain/deploy/nginx-nodz-path.conf /etc/nginx/snippets/nodz.conf && sudo nginx -t && sudo systemctl reload nginx
sudo systemctl restart nodz
```

Côté Stripe (tableau de bord) : supprimer le webhook `…/nodz/api/v1/toolbox/premium/webhook` et résilier les
abonnements encore actifs, que Nodz ne gère plus.

## Nodes de code (IDE)

L'IDE des nodes de code exécute JavaScript et Python dans le navigateur, rien sur le serveur (Bash s'écrit mais ne
s'exécute pas).

Python dans le navigateur utilise Pyodide, chargé depuis le CDN jsdelivr au premier usage. Pour un serveur sans accès
au CDN (ou pour ne rien charger d'ailleurs), installer une copie locale (14 Mo, hors dépôt), elle sera prise d'abord :

```bash
cd nodzapp/static/vendor && npm pack pyodide@0.27.7 && tar xzf pyodide-0.27.7.tgz \
  && mkdir -p pyodide && cp package/{pyodide.js,pyodide.asm.js,pyodide.asm.wasm,python_stdlib.zip,pyodide-lock.json} pyodide/ \
  && rm -rf package pyodide-0.27.7.tgz && cd - && python manage.py collectstatic --noinput
```

## Désinstallation

```bash
sed -i '/include snippets\/nodz.conf;/d' /etc/nginx/sites-available/paintit && nginx -t && systemctl reload nginx
systemctl disable --now nodz && rm /etc/systemd/system/nodz.service /etc/sudoers.d/nodz /etc/nginx/snippets/nodz.conf
```

## Limites connues du serveur de test

- Un seul processus Daphne : le channel layer est en mémoire (suffisant pour les curseurs partagés sur une instance ; Redis sera nécessaire au-delà).
- SQLite : sauvegarder `db.sqlite3` et `nodzapp/media/` (fichiers des utilisateurs, jamais exposés directement par nginx).
- `GeoLite2-Country.mmdb` absent : la géolocalisation à l'inscription est inactive.
- LibreOffice non installé par le script : `apt install libreoffice-core` pour la conversion docx/pptx.
