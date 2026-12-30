# Media Lab

A small self-hosted media app: upload photos and short videos, control who sees them, post them and comment. Built as a prototype to learn how to deploy on a Linux server.

## Features

- Register, log in and log out, with hashed passwords
- Two roles: `admin` and `user`
- Uploads up to 95 MB (png, jpg, jpeg, gif, webp, mp4, webm, mov)
- Uploads are private until you choose **Chosen people** or **Everyone**
- Feed of posts with captions and comments
- **Mine** tab to manage your files, **All** tab for admins
- Parallax landing page and scroll animations, with reduced-motion support

## Stack

| Layer | Tool |
|---|---|
| Frontend | React, Vite, GSAP |
| Backend | Flask, Gunicorn, PyMySQL |
| Database | MariaDB |
| Web server | Nginx |
| Machines | WSL2 Kali (development), Linux Mint VM (deployment) |

## How a request flows

```text
Phone → Nginx :80 ─┬─ /              built React files (/srv/media-lab/dist)
                   └─ /api/, /media/ Gunicorn + Flask :5000 → MariaDB
                                                           → backend/uploads
```

Media goes through Flask so that permissions are checked on every file.

## Project layout

```text
backend/
  app.py            upload, list, serve media
  auth.py           register, login, logout
  social.py         permissions, posts, captions, comments
  db.py             database connection, create-admin command
  gunicorn.conf.py  binds to 127.0.0.1:5000
  requirements.txt  Python packages
  uploads/          media files (not in git)
frontend/src/
  Gate.jsx          login screen, then the app
  App.jsx           upload, viewer, page layout
  Hero.jsx          parallax landing screen
  Posts.jsx         Feed, Mine and All tabs
  FilePanel.jsx     sharing, caption, comments
  Timeline.jsx      "where an upload goes" section
  Reveal.jsx        scroll reveal
deploy/
  schema.sql        database tables (no data)
```

## Database

| Table | Holds |
|---|---|
| `users` | username, password hash, role |
| `files` | filename, owner, visibility, caption |
| `file_shares` | which people a file is shared with |
| `comments` | comments on a file |

## Deploy on Linux Mint

Set the VM's network adapter to **Bridged**. The commands assume the repo is in `~/Downloads/Media_lab`; change `REPO` if yours is elsewhere.

### 1. Packages

```bash
sudo apt update
sudo apt install -y git curl nginx mariadb-server python3-venv
sudo systemctl enable --now nginx mariadb
export REPO=~/Downloads/Media_lab
```

### 2. Database

```bash
sudo mariadb << 'EOF'
CREATE DATABASE IF NOT EXISTS medialab CHARACTER SET utf8mb4;
CREATE USER IF NOT EXISTS 'medialab'@'localhost' IDENTIFIED BY 'okayokay';
GRANT SELECT, INSERT, UPDATE, DELETE ON medialab.* TO 'medialab'@'localhost';
EOF
# only if the tables don't exist yet
sudo mariadb medialab < $REPO/deploy/schema.sql
```

`okayokay` is a prototype password. Use a different one for anything real.

### 3. Python packages and settings

```bash
python3 -m venv ~/venvs/media-lab
~/venvs/media-lab/bin/pip install -r $REPO/backend/requirements.txt

cat > ~/.medialab.env << EOF
DB_PASSWORD=okayokay
DB_SOCKET=/run/mysqld/mysqld.sock
SECRET_KEY=$(python3 -c 'import secrets; print(secrets.token_hex(32))')
EOF
chmod 600 ~/.medialab.env
```

Find your socket path with `sudo mariadb -e "SELECT @@socket;"`.

### 4. Create the admin

```bash
cd $REPO/backend
set -a; source ~/.medialab.env; set +a
~/venvs/media-lab/bin/flask --app app create-admin
```

### 5. Build the frontend

Vite needs Node 20.19+ or 22.12+, which may be newer than what `apt` provides, so use nvm.

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.nvm/nvm.sh
nvm install 24

cd $REPO/frontend
npm install
npm run build
sudo mkdir -p /srv/media-lab/dist
sudo cp -r dist/. /srv/media-lab/dist/
sudo chmod -R a+rX /srv/media-lab
```

### 6. Run Flask as a service

```bash
sudo tee /etc/systemd/system/gunicorn-media-lab.service > /dev/null << EOF
[Unit]
Description=Media Lab (Gunicorn)
After=network.target mariadb.service

[Service]
User=$USER
WorkingDirectory=$REPO/backend
EnvironmentFile=$HOME/.medialab.env
ExecStart=$HOME/venvs/media-lab/bin/gunicorn -c gunicorn.conf.py app:app
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now gunicorn-media-lab
```

### 7. Nginx

```bash
sudo tee /etc/nginx/sites-available/media-lab > /dev/null << 'EOF'
server {
    listen 80;
    client_max_body_size 95m;
    root /srv/media-lab/dist;

    proxy_set_header Host $host;
    proxy_set_header X-View-Only "";

    location / { try_files $uri /index.html; }
    location /api/   { proxy_pass http://127.0.0.1:5000; }
    location /media/ { proxy_pass http://127.0.0.1:5000; }
}
EOF
sudo ln -sf /etc/nginx/sites-available/media-lab /etc/nginx/sites-enabled/media-lab
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx
```

### 8. Check

```bash
systemctl is-active nginx mariadb gunicorn-media-lab
curl -s http://localhost/api/me
hostname -I
```

Open `http://<that IP>` on your phone, on the same Wi-Fi.

## Development on WSL Kali

```bash
# terminal 1, from backend/
set -a; source ~/.medialab.env; set +a
~/venvs/media-lab/bin/gunicorn -c gunicorn.conf.py app:app

# terminal 2, from frontend/
npm run dev        # http://localhost:5173
```

## Updating the VM

```bash
export REPO=~/Downloads/Media_lab
source ~/.nvm/nvm.sh
cd $REPO && git pull
~/venvs/media-lab/bin/pip install -r backend/requirements.txt
cd frontend && npm install && npm run build
sudo cp -r dist/. /srv/media-lab/dist/
sudo systemctl restart gunicorn-media-lab
```

## Troubleshooting

| Problem | Check |
|---|---|
| 502 Bad Gateway | `sudo journalctl -u gunicorn-media-lab -n 30` |
| Login errors | MariaDB is running and `DB_SOCKET` is correct |
| Nginx won't start | `sudo nginx -t` |
| Phone can't connect | VM is Bridged; same Wi-Fi; VPN off |
| MariaDB fails on WSL (missing `/run/mariadbd`) | Add `d /run/mariadbd 0755 mysql mysql -` to `/etc/tmpfiles.d/mariadbd.conf` |

## Known limitations

- Plain HTTP, so use throwaway passwords
- Anyone on the network can register
- No file deletion yet
- No login rate limiting
- Cloudflare Tunnel is **not set up**. It needs a view-only Nginx entry first