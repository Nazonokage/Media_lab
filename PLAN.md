# PLAN.md — Media Lab (Simple Upload + Gallery)

A small prototype for **learning to deploy on a Linux server**: upload images and short videos (e.g. TikTok clips), browse them in a gallery, play them in the browser. Not a CMS or a multi-user app.

**Stack:** React (Vite) + Flask + Gunicorn + Nginx + Cloudflare Tunnel

## 1. Environments

| Role | Machine | Used for |
|---|---|---|
| Dev | WSL2 Kali Linux | Writing and testing code |
| Server | Linux Mint VM (bridged network) | Nginx, Gunicorn, tunnel |

Both use `apt`.

## 2. Decisions

- **Access:** same Wi-Fi can upload and view (port 80). The Cloudflare URL is **view-only**.
- **Auth:** Nginx username and password on both, set up before any tunnel runs.
- **Upload limit:** 95 MB per request.
- **Formats:** png, jpg, jpeg, gif, webp, mp4, webm, mov. Test videos with MP4 (H.264).
- **Phones:** upload from Android; view on Android and iOS.
- **Frontend and backend:** React + Flask API (no Jinja).

## 3. How requests flow

```text
Phone on Wi-Fi ──────────────► Nginx :80            (upload + view)
Phone on mobile data ─► Cloudflare ─► cloudflared
                               ─► Nginx 127.0.0.1:8080  (view only)

Nginx:  /        → React files (/srv/media-lab/dist)
        /api/    → Gunicorn + Flask on 127.0.0.1:5000
        /media/  → /srv/media-lab/uploads
```

View-only is enforced twice:
- On 8080, Nginx allows only GET/HEAD on `/api/`.
- On 8080, Nginx sends `X-View-Only: 1` to Flask, and `/api/health` returns `can_upload: false` so React hides the upload button. On port 80, Nginx clears that header.

## 4. Repository layout

```text
media-lab/
├── PLAN.md
├── .gitignore
├── backend/    app.py, requirements.txt, uploads/ (dev only)
├── frontend/   Vite React project
└── deploy/     nginx-media-lab.conf, gunicorn-media-lab.service, deploy.sh
```

On the VM, everything runs from `/srv/media-lab/` (`backend/`, `dist/`, `uploads/`).

## 5. How we work (copy-paste, by hand)

- No Claude Code, Cursor or Antigravity. Code comes from the chat.
- One file at a time, as a **complete file**, with its path and a short explanation.
- I create it with `nano <path>`, paste, save (`Ctrl+O`, `Enter`, `Ctrl+X`), then run the test command.
- I ask about anything I don't understand before moving on.
- Each session starts with the current milestone and `git status`.
- Plan first; ask if unclear.
- Commit after each working step.

## 6. Setup

### WSL Kali

```bash
sudo apt update
sudo apt install -y git curl rsync python3 python3-venv nodejs npm nano
node --version    # Vite needs 20.19+ or 22.12+; if older, use nvm

mkdir -p ~/projects/media-lab/{backend,deploy}
cd ~/projects/media-lab
git init
printf '%s\n' '.venv/' 'uploads/' 'node_modules/' 'dist/' '__pycache__/' > .gitignore
```

Backend (Milestone 1):

```bash
cd ~/projects/media-lab/backend
python3 -m venv .venv
source .venv/bin/activate
pip install flask gunicorn
pip freeze > requirements.txt
```

Frontend (Milestone 2):

```bash
cd ~/projects/media-lab
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm run dev
```

### Linux Mint VM

```bash
sudo apt update
sudo apt install -y nginx python3 python3-venv rsync openssh-server apache2-utils curl
```

`cloudflared` (needed at Milestone 5):

```bash
sudo mkdir -p --mode=0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-public-v2.gpg | sudo tee /usr/share/keyrings/cloudflare-public-v2.gpg >/dev/null
echo 'deb [signed-by=/usr/share/keyrings/cloudflare-public-v2.gpg] https://pkg.cloudflare.com/cloudflared any main' | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt update && sudo apt install -y cloudflared
```

Nginx configs go in `/etc/nginx/sites-available/`, linked into `sites-enabled/`.

## 7. Milestones

### M0: Both machines ready
- [ ] Git repo created on Kali
- [ ] Tools installed on Kali and the VM
- **Done when:** version commands work and Kali can SSH into the VM.

### M1: Flask API (Kali)
- `GET /api/health` → `{"ok": true, "can_upload": true}`
- `GET /api/media` → list of allowed files
- `POST /api/upload` → safe filename, no overwriting, allowed types, 95 MB cap
- `GET /media/<name>` → for development only
- Upload folder set by `UPLOAD_DIR`
- **Done when:** health, upload and list work with `curl`.

### M2: React UI (Kali)
- File picker, upload progress, error messages
- Responsive grid; videos use `controls playsinline`
- Vite proxy for `/api` and `/media`
- **Done when:** `npm run build` produces `dist/`.

### M3: Full test on Kali
- **Done when:** upload → appears in gallery → video plays in the laptop browser.
- Phone testing waits for M4, since WSL2 networking can block phones.

### M4: Deploy to the Mint VM
- Service user `medialab` runs Gunicorn on `127.0.0.1:5000` through systemd
- `uploads/` is writable by `medialab` and readable by Nginx (`www-data`)
- Nginx: port 80 and `127.0.0.1:8080`, `client_max_body_size 95m`, basic auth (`htpasswd`)
- **Done when:** Android can log in and upload on Wi-Fi, iOS can view, and uploading through 8080 is refused.

### M5: Cloudflare Tunnel
```bash
cloudflared tunnel --url http://127.0.0.1:8080
```
- Always point the tunnel at **8080**, never 80 or 5000.
- The quick tunnel gives a new URL each run. A named tunnel (needs your own domain) is optional.
- **Done when:** a phone on mobile data can log in and play a video, and cannot upload.

### M6: Delete and polish
- `DELETE /api/media/<name>` (port 80 only)
- `deploy.sh` to build and `rsync` updates
- Optional: thumbnails, light animations

## 8. Guardrails

- Never run Flask's debug server on the VM.
- Gunicorn stays on `127.0.0.1`.
- Never commit `uploads/` or `.venv/`.
- Basic auth over Wi-Fi is plain HTTP, so use a password you don't use anywhere else.
- Out of scope: user accounts, transcoding, chunked uploads, HEIC.
