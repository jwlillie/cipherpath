# CipherPath Lab Infrastructure
### Level 2 container lab — real Kali Linux in the browser

---

## How it works

```
Browser (xterm.js)
    ↕  WebSocket
Node.js server (server.js)
    ↕  node-pty → docker exec
Kali Linux container
    (isolated, resource-limited, auto-destroyed on disconnect)
```

Students get a genuine Kali Linux terminal in their browser tab.
No download, no VM, no setup on their end.

---

## Prerequisites

- **Node.js 18+**
- **Docker** (running, accessible to your user)
- On Linux: `sudo usermod -aG docker $USER` then log out/in
- On macOS: Docker Desktop

---

## Quick start (local development)

```bash
# 1. Install Node dependencies
npm install

# 2. Build the Kali challenge image
#    This takes a few minutes the first time (downloads Kali base)
npm run build-image

# 3. Start the server
npm start

# 4. Open in browser
open http://localhost:3000
```

The terminal will connect automatically. You should see the Kali
login banner and the session start within ~5 seconds.

---

## Production deployment (Docker Compose)

```bash
# Build both images
docker build -t cipherpath-challenge .
docker build -f Dockerfile.server -t cipherpath-server .

# Start everything
docker compose up -d

# View logs
docker compose logs -f server
```

The server container mounts the Docker socket from the host so it
can start/stop student containers. This is the standard pattern for
CI systems (Jenkins, GitLab runners, etc).

---

## Directory structure

```
labs/
├── Dockerfile           ← Kali challenge image (student environment)
├── Dockerfile.server    ← Node.js server image (production deployment)
├── docker-compose.yml   ← Compose for production
├── package.json
├── server.js            ← WebSocket bridge + container manager
├── public/
│   └── index.html       ← xterm.js frontend (served by Express)
└── challenge/
    ├── README.txt        ← Shown on container start
    ├── mission.txt       ← Challenge objectives (student reads with cat)
    ├── motd              ← Login banner
    └── bashrc            ← Student shell config
```

---

## Environment variables

| Variable         | Default               | Description                        |
|------------------|-----------------------|------------------------------------|
| `PORT`           | `3000`                | Server port                        |
| `DOCKER_IMAGE`   | `cipherpath-challenge`| Challenge image name               |
| `MAX_SESSIONS`   | `20`                  | Max concurrent students            |
| `SESSION_TTL_MS` | `2700000` (45 min)    | Auto-destroy timeout               |

---

## Security model

Each student container runs with:
- `--memory 256m` — hard memory cap
- `--cpus 0.5` — half a CPU core
- `--pids-limit 64` — prevents fork bombs
- `--cap-drop ALL` + selective re-add — minimal Linux capabilities
- `--network none` — fully network-isolated (no internet access)
- `--security-opt no-new-privileges` — SUID won't escalate outside container

Containers are force-removed (`docker rm -f`) on:
- WebSocket disconnect
- 45-minute session timeout
- Server shutdown

---

## Flags in this challenge

| Key     | Flag value                                           | Found via               |
|---------|------------------------------------------------------|-------------------------|
| `flag1` | `CIPHERPATH{ls_-la_reveals_all_hidden_dirs}`         | `ls -la` in home dir    |
| `flag2` | `CIPHERPATH{grep_finds_needles_in_haystacks_2024}`   | `cat /var/log/auth.log` |
| `flag3` | `CIPHERPATH{suid_privesc_vectors_are_dangerous}`     | Find + run SUID binary  |
| `bonus` | `CIPHERPATH{bonus_sudo_unlocks_root_files}`          | `sudo cat /root/...`    |

---

## Building new challenge images

Each activity gets its own Docker image tag:

```bash
# Linux CLI (this one)
docker build -t cipherpath-linux-cli .

# Web exploitation (future)
docker build -t cipherpath-web-sqli ./challenges/web-sqli/

# Point the server at a different image:
DOCKER_IMAGE=cipherpath-web-sqli npm start
```

---

## Troubleshooting

**"Failed to start lab environment"** in the browser:
→ The challenge image isn't built yet. Run `npm run build-image`.

**Terminal connects then immediately disconnects:**
→ The container crashed on startup. Run `docker logs cipherpath-<id>` to see why.

**`node-pty` compile errors on `npm install`:**
→ You need Python3, make, and g++. On Ubuntu: `sudo apt install python3 make g++`

**Permission denied accessing Docker socket:**
→ Add your user to the docker group: `sudo usermod -aG docker $USER`

---

## What to build next

1. **Mastery engine** — track which flags students have captured, gate next activity
2. **Multi-container labs** — Docker Compose per-challenge for attacker + target VMs
3. **Challenge image library** — web exploitation (DVWA), forensics, crypto, pwn
4. **Session persistence** — Redis store so refreshing doesn't kill the container
5. **Instructor dashboard** — see who's active, which flags are captured, time spent
