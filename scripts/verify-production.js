// scripts/verify-production.js
// Probes live production endpoints to verify deployment.

async function verify() {
  const targets = [
    'https://dinewaves-b0471.web.app/deploy-version.json',
    'https://dinewaves-b0471.web.app/portal/signup.html',
    'https://dinewaves-b0471.web.app/portal/index.html',
    'https://dinewave-b0471.web.app/deploy-version.json'
  ];

  console.log('--- Probing Live Production Endpoints ---');

  for (const url of targets) {
    try {
      const res = await fetch(url, { method: 'GET' });
      console.log(`URL: ${url}`);
      console.log(`Status: ${res.status} ${res.statusText}`);
      const text = await res.text();
      if (url.endsWith('.json')) {
        console.log(`Payload:\n${text}`);
        const parsed = JSON.parse(text);
        if (parsed.release === 'release-2026-11-22-menu-importer') {
          console.log('RELEASE MATCH: SUCCESS (release-2026-11-22-menu-importer)');
        } else {
          console.error(`RELEASE MISMATCH: Got ${parsed.release}`);
        }
      } else {
        console.log(`Content-Length: ${text.length} chars | Contains doctype: ${text.includes('<!DOCTYPE html>') || text.includes('<html')}`);
        if (url.includes('signup.html')) {
          console.log(`Signup page contains zomatoUrl input: ${text.includes('id="zomatoUrl"')}`);
          console.log(`Signup page contains swiggyUrl input: ${text.includes('id="swiggyUrl"')}`);
          console.log(`Signup page contains Auto-Import box: ${text.includes('Auto-Import Your Menu')}`);
        }
        if (url.includes('index.html')) {
          console.log(`Index portal contains Outreach Sample Studio / modal references: ${text.includes('modal-add-rest') || text.includes('sample-preview') || text.includes('zomato')}`);
        }
      }
      console.log('-------------------------------------------');
    } catch (err) {
      console.error(`Error probing ${url}:`, err.message);
    }
  }
}

verify();
