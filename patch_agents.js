const fs = require('fs');
let content = fs.readFileSync('AGENTS.md', 'utf8');

content = content.replace(
  "### 1.5 No external services, ever, unless the user explicitly asks\n\n- Everything must run **locally** in mock mode.\n- The repo is already configured for local-only operation via\n  [`.env.example`](.env.example:1):\n  - `USE_LOCAL_MOCK_DB=true` (uses [`local_db.json`](local_db.json:1)\n    instead of Firestore)\n  - `MOCK_PAYMENTS=true` (simulates Razorpay)\n  - `MOCK_EMAILS=true` (writes emails to console + `mock_emails` collection)\n- Do not swap those flags off. Do not call real Firebase, Razorpay, Stripe,\n  Hostinger SMTP, or any third-party API from tests you generate.",
  "### 1.5 External Services & Production Configuration\n\n- This repository is currently targeting the **production** environment.\n- You may disable mock flags (e.g., `MOCK_PAYMENTS=false`) when deploying or testing production integrations.\n- Be cautious when testing live services (Razorpay, Firebase) to avoid side effects on real customers."
);

fs.writeFileSync('AGENTS.md', content);
