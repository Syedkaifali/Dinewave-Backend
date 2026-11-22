# AGENTS.md — DineWaves Repository Instructions

This file is read by every AI coding agent (Zoo / Claude / Cursor / etc.) that
operates in this repository. **Follow every rule below. Do not bypass them.**

---

## 1. Security & Compliance (MANDATORY — corporate policy)

The corporate security team (Zscaler / EDR) monitors every shell command the
agent spawns. Violations trigger an incident that Syed Kaif (repo owner) has to
personally justify to the security team. To avoid that:

### 1.1 Never send credentials, passwords, tokens, or secrets on a command line

- **Do NOT** put a password, API key, secret, session token, cookie, JWT, or
  Razorpay/Firebase/SMTP credential inside a `curl`, `wget`, `http`, `httpie`,
  `psql`, `mysql`, `mongo`, `redis-cli`, `ssh`, `scp`, or any other shell
  invocation you generate.
- **Do NOT** interpolate `.env` values into shell commands (e.g.
  `curl -d "password=$PASSWORD"`).
- **Do NOT** hard-code test passwords such as `password123` in a curl
  `-d '{"password":"..."}'` payload. Even test passwords are flagged by DLP.
- If an API endpoint genuinely needs a body with a password (e.g. login,
  register), write it to a temporary JSON file first and reference the file:
  ```bash
  # ✅ Acceptable (secret is in a file, not the process command line)
  echo '{"email":"qa@test.com","password":"password123"}' > /tmp/req.json
  curl -s -X POST http://localhost:3001/api/auth/register \
       -H 'Content-Type: application/json' --data-binary @/tmp/req.json
  rm -f /tmp/req.json
  ```
  Prefer, however, **not to test auth flows from the shell at all** — ask the
  human to test in the browser instead.

### 1.2 Never make outbound network calls from the shell

- **Do NOT** run `curl`, `wget`, `fetch`, `http`, `ping`, `nslookup`,
  `dig`, `traceroute`, `openssl s_client`, `git clone`, `npm install`,
  `pip install`, `brew install`, or any other command that reaches an
  external host, unless the user has **explicitly** asked for that action in
  their most recent message.
- Only `http://localhost` / `http://127.0.0.1` / `http://0.0.0.0` /
  loopback URLs are allowed for smoke tests.
- If you truly need a package installed, **ask the user first** using
  `ask_followup_question` — never trigger `npm install` on your own.

### 1.3 Prefer minimal shell activity

- Prefer built-in tools (`read_file`, `search_files`, `apply_diff`,
  `write_to_file`, `list_files`) over shell commands.
- Never spawn a shell just to `ls`, `cat`, `grep`, or `find` — use
  `list_files` / `read_file` / `search_files` instead. Every shell spawn is
  logged by the corporate EDR.
- Never chain multiple sub-processes in one command just to save round-trips
  (e.g. avoid long `&&`/`;` chains that spawn Python + Node + grep + jq).
- If a shell command is required, keep it short, single-purpose, and
  purely local.

### 1.4 Never start long-running background processes without permission

- Do not launch dev servers (`node server.js`, `npm run dev`,
  `tailwindcss --watch`, `firebase emulators:start`) unless the user
  explicitly requests it in the current turn.
- When the user does ask you to run the server, always **stop it** (`pkill`,
  `Ctrl+C via terminate`) at the end of the task or when the user says
  the test is done.

### 1.5 External Services & Production Configuration

- This repository is currently targeting the **production** environment.
- You may disable mock flags (e.g., `MOCK_PAYMENTS=false`) when deploying or testing production integrations.
- Be cautious when testing live services (Razorpay, Firebase) to avoid side effects on real customers.

### 1.6 Do not exfiltrate repository data

- Never `curl`, `scp`, `rsync`, `git push`, or otherwise copy files or
  content outside this workstation.
- Never send file contents to a remote endpoint, paste-bin, gist, or webhook.

---

## 2. Repository Conventions

### 2.1 Local run
```bash
# Everything is already wired for local mock-mode.
node server.js
# → http://localhost:3001
```

- The port is set by `PORT` in [`.env`](.env.example:9), default `3001`.
- Startup will fail fast if `SESSION_SECRET` isn't set.
- On startup you should see:
  ```
  ✓ Mock Local Database ready
  DineWaves backend running on http://localhost:3001
  ```

### 2.2 Files & structure
- Static site → [`public/`](public/index.html:1)
- Server entry → [`server.js`](server.js:1)
- Routes → [`routes/`](routes/auth.js:1)
- Utilities → [`utils/`](utils/trialService.js:1)
- Portal SPA → [`public/portal/`](public/portal/index.html:1)

### 2.3 Testing new features
- **UI/HTML/CSS/JS changes**: verify by opening
  http://localhost:3001/ in a browser — do NOT hit protected APIs via
  shell curl, especially not with any credential payload.
- **Server logic**: prefer writing a dedicated Jest/vitest test locally
  (added to `package.json`) over ad-hoc curl scripts.

### 2.4 Coding style
- Preserve the surrounding style of the file being edited.
- Prefer surgical `apply_diff` edits over full-file rewrites.
- Do not introduce new dependencies without explicit permission
  (see §1.2 — no `npm install` without asking).
- Always deploy to Firebase (`firebase deploy`) after making code changes.

---

## 3. Incident History (context so this doesn't recur)

- **2026-08-24 (approx 01:34–01:35 UTC):** Corporate EDR flagged that the
  agent had spawned multiple `/bin/sh` interpreters and executed a long
  curl chain against `http://localhost:3999/api/auth/register` that
  included the literal password `password123` on the command line.
  Vikash Kumar (Security) had to review the alert.
- **Root cause:** the agent tried to smoke-test the 14-day-trial flow
  end-to-end from the terminal because the human asked "run on my local".
- **Correct behaviour going forward** (encoded in §1 above):
  1. Start the server only.
  2. Do simple, credential-free `curl -o /dev/null -w "%{http_code}"`
     health checks against public routes.
  3. Ask the human to test the authenticated flows in the browser.
  4. Never place a password / secret on any shell command line.

---

## 4. Escalation

If following these rules blocks a task the user asked for, **stop and
ask** via `ask_followup_question`. Do not silently work around a rule.
The user (Syed Kaif) prefers a short clarifying question over an
avoidable security ticket.
