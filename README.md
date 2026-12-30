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

## Architecture

```text
Browser (phone or PC)
   | HTTP, port 80
   v
Nginx ---- /  --------------> /srv/media-lab/dist   (built React)
   |
   +------ /api/, /media/ --> Gunicorn 127.0.0.1:5000
                                 | runs
                                 v
                              Flask --> MariaDB (users, owners, shares, comments)
                                    --> backend/uploads (the media files)
```

| Part | Why it is there |
|---|---|
| Nginx | The only thing the network can reach. Sends static files itself and forwards the rest |
| Gunicorn | Runs several Flask workers. Flask's built-in server is only for development |
| Flask | The rules: who is logged in, who may see or change a file |
| MariaDB | Remembers information about files. The files themselves stay on disk |
| systemd | Starts services at boot and restarts Gunicorn if it fails |

**Logging in:** the browser sends your name and password to `/api/login`. Flask compares the password with the stored hash and sets a signed cookie, which the browser sends with later requests.

**Uploading:** Nginx checks the size, Flask checks login and file type, saves the file under a safe unused name, and records you as its owner. It starts private.

**Viewing:** every `/media/` request passes through Flask, which returns 404 if you are not allowed to see the file.

**Development differs:** Vite serves React on port 5173 and forwards `/api` and `/media` to Flask. Nginx is not involved.

## What the commands do

| Command | What it does |
|---|---|
| `sudo` | Runs one command as administrator |
| `apt update` / `apt install` | Refreshes the package list / installs programs |
| `systemctl enable --now X` | Starts service X now and at every boot |
| `systemctl restart X`, `is-active X` | Restarts a service / says whether it runs |
| `systemctl daemon-reload` | Makes systemd re-read service files you changed |
| `journalctl -u X -n 30` | Shows the last 30 log lines of a service |
| `git clone`, `git pull` | Downloads the project / fetches new changes |
| `git add`, `commit`, `push` | Selects changes, saves a snapshot, sends it to GitHub |
| `sudo mariadb` | Opens the database as administrator |
| `mariadb-dump --no-data` | Exports table structure without the rows |
| `python3 -m venv` | Creates a private Python environment for the project |
| `pip install -r requirements.txt` | Installs the Python packages listed in the file |
| `set -a; source FILE; set +a` | Loads the settings in FILE so programs can read them |
| `chmod 600 FILE` | Only the owner can read or write the file |
| `chmod -R a+rX DIR` | Everyone can read the files and enter the folders |
| `flask --app app create-admin` | Adds an admin account with a hashed password |
| `gunicorn -c gunicorn.conf.py app:app` | Runs the `app` object from `app.py` |
| `nvm install 24` | Installs Node.js version 24 |
| `npm install` / `npm run build` | Downloads frontend packages / builds the files in `dist/` |
| `cp -r dist/. DEST` | Copies the contents of `dist` into DEST |
| `tee FILE` | Writes text into a file; with `sudo`, into protected ones |
| `<< 'EOF' ... EOF` | Feeds all the lines in between into a command |
| `ln -sf` | Creates a shortcut; here it switches an Nginx site on |
| `nginx -t` | Checks the Nginx config before you restart |
| `curl` | Requests a web address from the terminal |
| `hostname -I` | Shows the machine's IP addresses |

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

**Get the code first** (skip if you already cloned it). This downloads the project into `~/Downloads`. If GitHub rejects your password, use an access token.

```bash
sudo apt install -y git
cd ~/Downloads
git clone https://github.com/Nazonokage/Media_lab.git
```

### 1. Packages

**Why:** Installs the web server, database and Python tools. `enable --now` starts Nginx and MariaDB now and after every reboot. `export REPO` saves the project path for later commands.

```bash
sudo apt update
sudo apt install -y git curl nginx mariadb-server python3-venv
sudo systemctl enable --now nginx mariadb
export REPO=~/Downloads/Media_lab
```

**Possible issues**

| If you see | Do this |
|---|---|
| `Could not get lock` | Update Manager is still running. Wait for it to finish, then retry. |
| `Unable to locate package` | Run `sudo apt update` again and check the internet connection. |

### 2. Database

**Why:** Creates an empty database and a limited user for the app. The app can change rows but cannot drop tables, so a bug does less damage. The last command creates the tables.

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

**Possible issues**

| If you see | Do this |
|---|---|
| `Table ... already exists` | The schema is already loaded. Skip that command. |
| `Access denied for user 'medialab'` | The password differs from `DB_PASSWORD`. Reset it with `ALTER USER 'medialab'@'localhost' IDENTIFIED BY '...';`. |
| `schema.sql: No such file` | `REPO` points to the wrong folder. Check with `ls $REPO/deploy`. |

### 3. Python packages and settings

**Why:** A virtual environment keeps this project's Python packages apart from the system's. The settings file holds secrets outside the repository, and `chmod 600` hides it from other users.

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

**Possible issues**

| If you see | Do this |
|---|---|
| `externally-managed-environment` | You used the system `pip`. Use `~/venvs/media-lab/bin/pip`. |
| `ensurepip is not available` | Install `python3-venv`, then create the environment again. |

### 4. Create the admin

**Why:** Makes the first admin from the terminal, so there is no default password and the website cannot create admins.

```bash
cd $REPO/backend
set -a; source ~/.medialab.env; set +a
~/venvs/media-lab/bin/flask --app app create-admin
```

**Possible issues**

| If you see | Do this |
|---|---|
| `KeyError: 'DB_PASSWORD'` | Load the settings again with `set -a; source ~/.medialab.env; set +a`. Each new terminal needs it. |
| `Can't connect ... No such file` | Wrong `DB_SOCKET`, or MariaDB is stopped. |

### 5. Build the frontend

**Why:** React source cannot be served as it is. `npm run build` turns it into plain files, which go to `/srv`, a standard place for data a server hands out.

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

**Possible issues**

| If you see | Do this |
|---|---|
| `nvm: command not found` | Run `source ~/.nvm/nvm.sh` or open a new terminal. |
| Vite reports an old Node version | Run `nvm use 24`. |
| The old design still shows | Copy `dist` again and press `Ctrl+F5`. |

### 6. Run Flask as a service

**Why:** A systemd service starts Flask at boot and restarts it if it crashes, so no terminal has to stay open.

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

**Possible issues**

| If you see | Do this |
|---|---|
| `failed` or restarting | Read `sudo journalctl -u gunicorn-media-lab -n 30`. |
| `Address already in use` | A Gunicorn started by hand is still running. Stop it with `Ctrl+C`. |
| Edited the service, nothing changed | Run `sudo systemctl daemon-reload`, then restart it. |

### 7. Nginx

**Why:** Tells Nginx to serve the built files and forward `/api/` and `/media/` to Flask. Removing the default site frees port 80, and `nginx -t` catches mistakes before the restart.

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

**Possible issues**

| If you see | Do this |
|---|---|
| Nginx welcome page | The default site is still enabled, or Nginx was not restarted. |
| `500` or `403` on the page | Check `sudo tail -n 20 /var/log/nginx/error.log`. Run the `chmod` from step 5. |
| `413` on upload | The file is over 95 MB. |

### 8. Check

**Why:** Tests each layer: the services, then Nginx through to Flask, then finds the address for your phone.

```bash
systemctl is-active nginx mariadb gunicorn-media-lab
curl -s http://localhost/api/me
hostname -I
```

Open `http://<that IP>` on your phone, on the same Wi-Fi.

**Possible issues**

| If you see | Do this |
|---|---|
| `502 Bad Gateway` | Gunicorn is not running. See step 6. |
| `hostname -I` shows `10.0.2.15` | The VM is still on NAT. Switch to Bridged and reboot. |
| Phone times out | Same Wi-Fi, VPN off, and check the firewall with `sudo ufw status`. If active: `sudo ufw allow 80/tcp`. |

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

## Deployment notes from the Mint VM

Problems hit on the first real deployment.

| Symptom | Cause | Fix |
|---|---|---|
| `Could not open ... '/backend/requirements.txt'`, or service fails with `status=200/CHDIR` | `$REPO` was empty in that terminal | `export REPO=~/Downloads/Media_lab`. Service files need full paths |
| `Could not resolve host`, but `ping 8.8.8.8` works | `/etc/resolv.conf` was a broken link | See below |
| `Unknown command verb` | `enable` was left out | `sudo systemctl enable --now gunicorn-media-lab` |
| `bad unit file setting` or `Unknown key name` | Typos (`ExeStart`, `restart=`, `newtwork.target`, `confy.py`). Keys are case-sensitive | `sudo nano` the file, then verify and reload |
| `source` fails while installing `nvm` | Commands were pasted before the download finished | Run them one line at a time |

**DNS fix.** This gets downloads working. It leaves a fixed DNS server in place:

```bash
sudo rm -f /etc/resolv.conf
echo "nameserver 8.8.8.8" | sudo tee /etc/resolv.conf
```

To return to automatic DNS later, if `systemctl is-active systemd-resolved` says `active`:

```bash
sudo ln -sf ../run/systemd/resolve/stub-resolv.conf /etc/resolv.conf
```

**Check a service file after editing:**

```bash
sudo systemd-analyze verify /etc/systemd/system/gunicorn-media-lab.service
sudo systemctl daemon-reload
sudo systemctl restart gunicorn-media-lab
```

**Working service file** (for user `tawo`):

```ini
[Unit]
Description=Media Lab (Gunicorn)
After=network.target mariadb.service

[Service]
User=tawo
WorkingDirectory=/home/tawo/Downloads/Media_lab/backend
EnvironmentFile=/home/tawo/.medialab.env
ExecStart=/home/tawo/venvs/media-lab/bin/gunicorn -c gunicorn.conf.py app:app
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

### Optional: a friendly name

This lets you use `http://medialab.local` in place of the IP address:

```bash
sudo hostnamectl set-hostname medialab
sudo sed -i 's/^127\.0\.1\.1.*/127.0.1.1\tmedialab/' /etc/hosts
sudo systemctl enable --now avahi-daemon
sudo systemctl restart avahi-daemon
```

If `ufw` is active, also run `sudo ufw allow 5353/udp` and `sudo ufw allow 80/tcp`. Some Android phones and browsers do not resolve `.local` names, so use the IP address there.

### Start and shutdown

Nginx, MariaDB and Gunicorn are enabled, so they start when the VM boots. Shut down with `sudo shutdown -h now` or from the Mint menu.

## Known limitations

- Plain HTTP, so use throwaway passwords
- Anyone on the network can register
- No file deletion yet
- No login rate limiting
- Cloudflare Tunnel is **not set up**. It needs a view-only Nginx entry first