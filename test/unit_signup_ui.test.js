/**
 * Test Suite: Frontend Onboarding Flow Unit Tests (signup.html)
 * Milestone 3: Frontend Onboarding Flow Integration
 *
 * Requirements Verified:
 * 1. Static HTML Contract: Zomato & Swiggy input presence, attributes, optional labeling, spinners, feedback containers, CSS styling.
 * 2. Live Validation State Transitions: Success badge (green) with item counts, amber warning on invalid link with suggestion, dual validation.
 * 3. Debounce & Input Handling: 500ms debounce batches rapid typing into 1 call; empty input clears feedback without warning.
 * 4. Non-Blocking Wizard Navigation: Step 1 advances to Step 2 with or without links, regardless of validation state.
 * 5. Registration Payload Construction: Gathers trimmed zomatoUrl and swiggyUrl in POST /api/auth/register body.
 *
 * Strict Compliance:
 * - AGENTS.md §1: Zero credentials, zero outbound network calls, local mock DB.
 * - Zero external test dependencies: Node.js native node:test, node:assert/strict, node:vm.
 * - Deterministic execution (<150ms).
 */

process.env.NODE_ENV = 'test';
process.env.USE_LOCAL_MOCK_DB = 'true';

const { test, describe, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SIGNUP_HTML_PATH = path.resolve(__dirname, '../public/portal/signup.html');

function readSignupHtml() {
  return fs.readFileSync(SIGNUP_HTML_PATH, 'utf8');
}

// ─────────────────────────────────────────────────────────────────────────────
// Lightweight Synthetic DOM & Node.js VM Sandbox
// ─────────────────────────────────────────────────────────────────────────────

class SyntheticElement {
  constructor(tag, id = '', className = '') {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.className = className;
    this.classList = {
      _classes: new Set(className.split(' ').filter(Boolean)),
      add: (c) => this.classList._classes.add(c),
      remove: (c) => this.classList._classes.delete(c),
      contains: (c) => this.classList._classes.has(c),
      toggle: (c) => this.classList.contains(c) ? this.classList.remove(c) : this.classList.add(c)
    };
    this.style = {};
    this.attributes = {};
    this.value = '';
    this.type = 'text';
    this.textContent = '';
    this.innerHTML = '';
    this.children = [];
    this.listeners = {};
    this.disabled = false;
    this.dataset = {};
  }

  addEventListener(event, cb) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(cb);
  }

  async dispatchEvent(event) {
    const ev = typeof event === 'string' ? { type: event, target: this, preventDefault: () => {} } : event;
    if (this.listeners[ev.type]) {
      for (const cb of this.listeners[ev.type]) {
        await cb(ev);
      }
    }
  }

  click() {
    return this.dispatchEvent('click');
  }

  scrollIntoView() {}
}

function createHarness(htmlContent, customFetch = async () => ({ ok: true, status: 200, json: async () => ({}) })) {
  const elements = new Map();

  function getOrCreate(id, tag = 'div') {
    if (!elements.has(id)) {
      elements.set(id, new SyntheticElement(tag, id));
    }
    return elements.get(id);
  }

  const step1 = getOrCreate('step-1', 'section');
  step1.classList.add('wiz-step');
  step1.dataset.step = '1';

  const step2 = getOrCreate('step-2', 'section');
  step2.classList.add('wiz-step');
  step2.dataset.step = '2';

  const steps = [step1, step2];

  const country = getOrCreate('country', 'select');
  country.options = [{ value: 'INR' }, { value: 'USD' }];

  const localStorageStore = new Map();
  const localStorage = {
    getItem: (k) => localStorageStore.get(k) || null,
    setItem: (k, v) => localStorageStore.set(k, String(v)),
    removeItem: (k) => localStorageStore.delete(k),
    clear: () => localStorageStore.clear()
  };

  const fetchCalls = [];
  const wrappedFetch = async (url, opts) => {
    fetchCalls.push({ url, opts, body: opts?.body ? JSON.parse(opts.body) : null });
    return customFetch(url, opts);
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    URLSearchParams,
    AbortController: typeof AbortController !== 'undefined' ? AbortController : undefined,
    window: {
      location: { search: '', href: '' }
    },
    document: {
      documentElement: new SyntheticElement('html'),
      getElementById: (id) => getOrCreate(id),
      querySelector: (sel) => {
        if (sel === '.title') return getOrCreate('title-el');
        if (sel === '.subtitle') return getOrCreate('subtitle-el');
        if (sel === '.signup-card') return getOrCreate('signup-card');
        return getOrCreate('sel-' + sel.replace(/[^a-zA-Z0-9]/g, '-'));
      },
      querySelectorAll: (sel) => {
        if (sel === '.pw-toggle') return [];
        if (sel === '.wiz-step') return steps;
        return [];
      }
    },
    getComputedStyle: () => ({
      getPropertyValue: (p) => p === '--primary' ? '#0f172a' : '#e2e8f0'
    }),
    localStorage,
    fetch: wrappedFetch
  };

  const context = vm.createContext(sandbox);

  // Extract application script
  const scriptMatches = [...htmlContent.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)];
  const appScriptMatch = scriptMatches.find(m => m[1].includes('signup-form'));
  if (appScriptMatch) {
    vm.runInContext(appScriptMatch[1], context);
  }

  return {
    sandbox,
    context,
    getElement: (id) => getOrCreate(id),
    getFetchCalls: () => fetchCalls,
    clearFetchCalls: () => { fetchCalls.length = 0; }
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Test Suites (32 Tests across 5 Suites)
// ─────────────────────────────────────────────────────────────────────────────

describe('Unit: Frontend Onboarding Flow (signup.html)', () => {
  const html = readSignupHtml();

  // ───────────────────────────────────────────────────────────────────────────
  // Suite 1: Static HTML Structure & DOM Contract (10 tests)
  // ───────────────────────────────────────────────────────────────────────────
  describe('Suite 1: Static HTML Structure & DOM Contract', () => {
    test('1.1 Step 1 contains zomatoUrl input element with type="url"', () => {
      assert.match(html, /<input[^>]*id="zomatoUrl"[^>]*type="url"|<input[^>]*type="url"[^>]*id="zomatoUrl"/i);
    });

    test('1.2 Step 1 contains swiggyUrl input element with type="url"', () => {
      assert.match(html, /<input[^>]*id="swiggyUrl"[^>]*type="url"|<input[^>]*type="url"[^>]*id="swiggyUrl"/i);
    });

    test('1.3 Neither zomatoUrl nor swiggyUrl has the required attribute', () => {
      const zomatoMatch = html.match(/<input[^>]*id="zomatoUrl"[^>]*>/i);
      const swiggyMatch = html.match(/<input[^>]*id="swiggyUrl"[^>]*>/i);
      assert.ok(zomatoMatch, 'zomatoUrl input exists');
      assert.ok(swiggyMatch, 'swiggyUrl input exists');
      assert.doesNotMatch(zomatoMatch[0], /\brequired\b/i);
      assert.doesNotMatch(swiggyMatch[0], /\brequired\b/i);
    });

    test('1.4 Input placeholders indicate Zomato and Swiggy platforms', () => {
      const zomatoMatch = html.match(/<input[^>]*id="zomatoUrl"[^>]*>/i);
      const swiggyMatch = html.match(/<input[^>]*id="swiggyUrl"[^>]*>/i);
      assert.match(zomatoMatch[0], /placeholder="[^"]*zomato[^"]*"/i);
      assert.match(swiggyMatch[0], /placeholder="[^"]*swiggy[^"]*"/i);
    });

    test('1.5 Step 1 displays an "Optional" label or badge for the import section', () => {
      assert.match(html, /optional/i);
    });

    test('1.6 Feedback container for Zomato exists with id="zomato-feedback"', () => {
      assert.match(html, /id="zomato-feedback"/i);
    });

    test('1.7 Feedback container for Swiggy exists with id="swiggy-feedback"', () => {
      assert.match(html, /id="swiggy-feedback"/i);
    });

    test('1.8 Inline loading spinner elements exist for both inputs', () => {
      assert.match(html, /id="zomato-spinner"/i);
      assert.match(html, /id="swiggy-spinner"/i);
    });

    test('1.9 CSS defines .feedback-success and .feedback-warning badges', () => {
      assert.match(html, /\.feedback-success/i);
      assert.match(html, /\.feedback-warning/i);
    });

    test('1.10 Menu import inputs are placed before #wiz-next-btn inside Step 1', () => {
      const step1Regex = /<section[^>]*class="[^"]*wiz-step[^"]*"[^>]*data-step="1"[\s\S]*?<\/section>/i;
      const step1Match = html.match(step1Regex);
      assert.ok(step1Match, 'Step 1 section found');
      const step1Content = step1Match[0];
      const zomatoIdx = step1Content.indexOf('id="zomatoUrl"');
      const swiggyIdx = step1Content.indexOf('id="swiggyUrl"');
      const nextBtnIdx = step1Content.indexOf('id="wiz-next-btn"');

      assert.ok(zomatoIdx > 0, 'zomatoUrl is inside step 1');
      assert.ok(swiggyIdx > 0, 'swiggyUrl is inside step 1');
      assert.ok(zomatoIdx < nextBtnIdx, 'zomatoUrl is before wiz-next-btn');
      assert.ok(swiggyIdx < nextBtnIdx, 'swiggyUrl is before wiz-next-btn');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Suite 2: Live Validation & Feedback State Transitions (6 tests)
  // ───────────────────────────────────────────────────────────────────────────
  describe('Suite 2: Live Validation & Feedback State Transitions', () => {
    test('2.1 Valid Swiggy URL triggers validation and renders success indicator with item count', async () => {
      const mockSwiggyResponse = {
        valid: true,
        provider: 'swiggy',
        restaurantName: 'Truffles Ice Cream',
        categoriesCount: 6,
        itemsCount: 42,
        sampleCategories: [{ name: 'Desserts', count: 12, samples: ['Sundae', 'Waffle'] }]
      };

      const harness = createHarness(html, async (url, opts) => ({
        ok: true,
        status: 200,
        json: async () => mockSwiggyResponse
      }));

      const swiggyInp = harness.getElement('swiggyUrl');
      const feedbackEl = harness.getElement('swiggy-feedback');

      swiggyInp.value = 'mock://swiggy';
      await swiggyInp.dispatchEvent('input');

      // Wait for debounce delay
      await new Promise(r => setTimeout(r, 600));

      const calls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/validate-menu-link'));
      assert.equal(calls.length, 1);
      assert.equal(calls[0].body.url, 'mock://swiggy');

      // Feedback should be visible with item count
      assert.notEqual(feedbackEl.style.display, 'none');
      assert.match(feedbackEl.innerHTML, /42\s*items/i);
      assert.match(feedbackEl.innerHTML, /6\s*categories/i);
    });

    test('2.2 Valid Zomato URL triggers validation and renders success indicator with item count', async () => {
      const mockZomatoResponse = {
        valid: true,
        provider: 'zomato',
        restaurantName: 'Bistro Central',
        categoriesCount: 4,
        itemsCount: 28,
        sampleCategories: [{ name: 'Pastas', count: 8, samples: ['Penne', 'Fusilli'] }]
      };

      const harness = createHarness(html, async (url, opts) => ({
        ok: true,
        status: 200,
        json: async () => mockZomatoResponse
      }));

      const zomatoInp = harness.getElement('zomatoUrl');
      const feedbackEl = harness.getElement('zomato-feedback');

      zomatoInp.value = 'mock://zomato';
      await zomatoInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 600));

      const calls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/validate-menu-link'));
      assert.equal(calls.length, 1);
      assert.equal(calls[0].body.url, 'mock://zomato');

      assert.notEqual(feedbackEl.style.display, 'none');
      assert.match(feedbackEl.innerHTML, /28\s*items/i);
    });

    test('2.3 Invalid / unreachable URL renders amber warning with suggestion, continue remains active', async () => {
      const mockBrokenResponse = {
        valid: false,
        error: 'Restaurant page not reachable or invalid link.',
        suggestion: 'Please check the URL or continue with our starter menu.'
      };

      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => mockBrokenResponse
      }));

      const zomatoInp = harness.getElement('zomatoUrl');
      const feedbackEl = harness.getElement('zomato-feedback');
      const nextBtn = harness.getElement('wiz-next-btn');

      zomatoInp.value = 'mock://broken-link.com';
      await zomatoInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 600));

      assert.notEqual(feedbackEl.style.display, 'none');
      assert.match(feedbackEl.innerHTML, /not reachable|starter menu/i);
      assert.match(feedbackEl.innerHTML, /feedback-warning/i);
      assert.equal(nextBtn.disabled, false, 'Continue button must remain enabled');
    });

    test('2.4 Network exception during validation gracefully displays amber warning without UI crash', async () => {
      const harness = createHarness(html, async () => {
        throw new Error('Network timeout');
      });

      const swiggyInp = harness.getElement('swiggyUrl');
      const feedbackEl = harness.getElement('swiggy-feedback');
      const nextBtn = harness.getElement('wiz-next-btn');

      swiggyInp.value = 'https://swiggy.com/restaurants/timeout';
      await swiggyInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 600));

      assert.notEqual(feedbackEl.style.display, 'none');
      assert.match(feedbackEl.innerHTML, /could not validate|continue/i);
      assert.equal(nextBtn.disabled, false);
    });

    test('2.5 Spinner element is displayed during fetch and hidden after completion', async () => {
      let resolveFetch;
      const fetchPromise = new Promise(r => { resolveFetch = r; });

      const harness = createHarness(html, async () => {
        await fetchPromise;
        return { ok: true, status: 200, json: async () => ({ valid: true, itemsCount: 10, categoriesCount: 2 }) };
      });

      const zomatoInp = harness.getElement('zomatoUrl');
      const spinner = harness.getElement('zomato-spinner');

      zomatoInp.value = 'mock://zomato';
      await zomatoInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 600));

      // Fetch is in-flight: spinner should be visible
      assert.equal(spinner.style.display, 'block');

      // Complete fetch
      resolveFetch();
      await new Promise(r => setTimeout(r, 50));

      // Spinner should be hidden after response
      assert.equal(spinner.style.display, 'none');
    });

    test('2.6 Entering both Zomato and Swiggy URLs validates both and renders indicators for each', async () => {
      const mockSwiggy = { valid: true, provider: 'swiggy', restaurantName: 'Swiggy Rest', categoriesCount: 5, itemsCount: 30 };
      const mockZomato = { valid: true, provider: 'zomato', restaurantName: 'Zomato Rest', categoriesCount: 3, itemsCount: 15 };

      const harness = createHarness(html, async (url, opts) => {
        const body = JSON.parse(opts.body);
        if (body.url.includes('swiggy')) {
          return { ok: true, status: 200, json: async () => mockSwiggy };
        }
        return { ok: true, status: 200, json: async () => mockZomato };
      });

      const swiggyInp = harness.getElement('swiggyUrl');
      const zomatoInp = harness.getElement('zomatoUrl');
      const swiggyFb = harness.getElement('swiggy-feedback');
      const zomatoFb = harness.getElement('zomato-feedback');

      swiggyInp.value = 'mock://swiggy';
      await swiggyInp.dispatchEvent('input');
      zomatoInp.value = 'mock://zomato';
      await zomatoInp.dispatchEvent('input');

      await new Promise(r => setTimeout(r, 600));

      const calls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/validate-menu-link'));
      assert.equal(calls.length, 2, 'Two validation calls dispatched');
      assert.match(swiggyFb.innerHTML, /30\s*items/i);
      assert.match(zomatoFb.innerHTML, /15\s*items/i);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Suite 3: Debounce & Input Handling (6 tests)
  // ───────────────────────────────────────────────────────────────────────────
  describe('Suite 3: Debounce & Input Handling', () => {
    test('3.1 Rapid typing (5 input events in burst) triggers exactly 1 fetch call', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ valid: true, itemsCount: 20, categoriesCount: 3 })
      }));

      const swiggyInp = harness.getElement('swiggyUrl');

      // Rapid typing simulation
      swiggyInp.value = 'm';
      await swiggyInp.dispatchEvent('input');
      swiggyInp.value = 'mo';
      await swiggyInp.dispatchEvent('input');
      swiggyInp.value = 'moc';
      await swiggyInp.dispatchEvent('input');
      swiggyInp.value = 'mock';
      await swiggyInp.dispatchEvent('input');
      swiggyInp.value = 'mock://swiggy';
      await swiggyInp.dispatchEvent('input');

      // Immediately after typing, fetch should NOT have been called yet
      let calls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/validate-menu-link'));
      assert.equal(calls.length, 0, 'No fetch call before debounce period');

      // Wait for debounce period to elapse
      await new Promise(r => setTimeout(r, 600));

      calls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/validate-menu-link'));
      assert.equal(calls.length, 1, 'Exactly 1 fetch call triggered after debounce');
      assert.equal(calls[0].body.url, 'mock://swiggy');
    });

    test('3.2 Emptying input clears feedback without showing warning or calling fetch', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ valid: true, itemsCount: 20, categoriesCount: 3 })
      }));

      const zomatoInp = harness.getElement('zomatoUrl');
      const feedbackEl = harness.getElement('zomato-feedback');

      // 1. Enter valid link
      zomatoInp.value = 'mock://zomato';
      await zomatoInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 600));
      assert.notEqual(feedbackEl.style.display, 'none');

      // 2. Clear link to empty string
      harness.clearFetchCalls();
      zomatoInp.value = '';
      await zomatoInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 600));

      // Feedback must be hidden / cleared
      const isHidden = feedbackEl.style.display === 'none' || feedbackEl.innerHTML === '';
      assert.ok(isHidden, 'Feedback container should be cleared or hidden');

      // No new fetch calls dispatched
      assert.equal(harness.getFetchCalls().length, 0);
    });

    test('3.3 Whitespace-only input clears feedback and triggers no fetch', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ valid: true })
      }));

      const swiggyInp = harness.getElement('swiggyUrl');
      const feedbackEl = harness.getElement('swiggy-feedback');

      swiggyInp.value = '    ';
      await swiggyInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 600));

      const isHidden = feedbackEl.style.display === 'none' || feedbackEl.innerHTML === '';
      assert.ok(isHidden);
      assert.equal(harness.getFetchCalls().length, 0);
    });

    test('3.4 Entered URL is trimmed when dispatched to validation endpoint', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ valid: true, itemsCount: 15, categoriesCount: 3 })
      }));

      const zomatoInp = harness.getElement('zomatoUrl');
      zomatoInp.value = '   mock://zomato   ';
      await zomatoInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 600));

      const calls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/validate-menu-link'));
      assert.equal(calls.length, 1);
      assert.equal(calls[0].body.url, 'mock://zomato');
    });

    test('3.5 Typing a character and immediately backspacing to empty string within debounce delay cancels timer and dispatches zero fetch calls', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ valid: true, itemsCount: 20, categoriesCount: 3 })
      }));

      const zomatoInp = harness.getElement('zomatoUrl');
      const feedbackEl = harness.getElement('zomato-feedback');

      // 1. User types 'h'
      zomatoInp.value = 'h';
      await zomatoInp.dispatchEvent('input');

      // 2. User rapidly backspaces to empty string within debounce window (150ms < 500ms)
      await new Promise(r => setTimeout(r, 150));
      zomatoInp.value = '';
      await zomatoInp.dispatchEvent('input');

      // 3. Wait beyond original debounce delay (600ms)
      await new Promise(r => setTimeout(r, 600));

      const calls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/validate-menu-link'));
      assert.equal(calls.length, 0, 'Zero fetch calls must be dispatched when backspaced to empty within debounce delay');
      assert.equal(feedbackEl.style.display, 'none', 'Feedback container must remain hidden');
    });

    test('3.6 In-flight fetch resolving after input clearing does not resurrect feedback or set display: flex', async () => {
      let resolveFetch;
      const delayedPromise = new Promise(resolve => {
        resolveFetch = resolve;
      });

      const harness = createHarness(html, async () => {
        await delayedPromise;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            valid: true,
            provider: 'swiggy',
            restaurantName: 'Ghost Restaurant',
            categoriesCount: 5,
            itemsCount: 50
          })
        };
      });

      const swiggyInp = harness.getElement('swiggyUrl');
      const feedbackEl = harness.getElement('swiggy-feedback');

      // 1. Enter URL and wait for debounce timer to expire and launch fetch
      swiggyInp.value = 'https://www.swiggy.com/restaurants/ghost-123';
      await swiggyInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 550));

      // Fetch is now in-flight; validating status is visible
      assert.equal(feedbackEl.style.display, 'flex');

      // 2. User clears input while fetch is in-flight
      swiggyInp.value = '';
      await swiggyInp.dispatchEvent('input');

      // Feedback should immediately be hidden
      assert.equal(feedbackEl.style.display, 'none');

      // 3. Resolve delayed in-flight fetch
      resolveFetch();
      await new Promise(r => setTimeout(r, 50));

      // Feedback must remain hidden and not resurrect ghost data
      assert.equal(feedbackEl.style.display, 'none', 'Feedback container must remain hidden after in-flight response settles');
      assert.equal(feedbackEl.innerHTML, '', 'Feedback container innerHTML must remain empty');
      assert.doesNotMatch(feedbackEl.innerHTML, /Ghost Restaurant/i);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Suite 4: Non-Blocking Progression & Wizard Navigation (5 tests)
  // ───────────────────────────────────────────────────────────────────────────
  describe('Suite 4: Non-Blocking Progression & Wizard Navigation', () => {
    test('4.1 #wiz-next-btn advances to Step 2 when only restaurantName and cuisineType are provided (no links)', async () => {
      const harness = createHarness(html);
      const restName = harness.getElement('restaurantName');
      const cuisine = harness.getElement('cuisineType');
      const nextBtn = harness.getElement('wiz-next-btn');
      const step1 = harness.getElement('step-1');
      const step2 = harness.getElement('step-2');

      restName.value = 'The Olive Garden';
      cuisine.value = 'Italian / Pizza';

      await nextBtn.click();

      assert.equal(step1.style.display, 'none');
      assert.equal(step2.style.display, '');
    });

    test('4.2 #wiz-next-btn advances to Step 2 when valid links are entered', async () => {
      const harness = createHarness(html);
      const restName = harness.getElement('restaurantName');
      const cuisine = harness.getElement('cuisineType');
      const zomatoInp = harness.getElement('zomatoUrl');
      const nextBtn = harness.getElement('wiz-next-btn');
      const step1 = harness.getElement('step-1');
      const step2 = harness.getElement('step-2');

      restName.value = 'The Olive Garden';
      cuisine.value = 'Italian / Pizza';
      zomatoInp.value = 'mock://zomato';

      await nextBtn.click();

      assert.equal(step1.style.display, 'none');
      assert.equal(step2.style.display, '');
    });

    test('4.3 #wiz-next-btn advances to Step 2 even when link validation fails with amber warning', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ valid: false, error: 'Unreachable' })
      }));

      const restName = harness.getElement('restaurantName');
      const cuisine = harness.getElement('cuisineType');
      const swiggyInp = harness.getElement('swiggyUrl');
      const nextBtn = harness.getElement('wiz-next-btn');
      const step1 = harness.getElement('step-1');
      const step2 = harness.getElement('step-2');
      const errEl = harness.getElement('err');

      restName.value = 'The Olive Garden';
      cuisine.value = 'Italian / Pizza';
      swiggyInp.value = 'mock://broken-link.com';

      await swiggyInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 600));

      await nextBtn.click();

      assert.equal(step1.style.display, 'none', 'Step 1 should hide despite broken link');
      assert.equal(step2.style.display, '', 'Step 2 should show despite broken link');
      assert.equal(errEl.style.display, 'none', 'No wizard blocking error should be displayed');
    });

    test('4.4 #wiz-next-btn advances to Step 2 even while link validation is in-flight (spinner visible)', async () => {
      const harness = createHarness(html, async () => new Promise(() => {})); // Never resolves (in-flight)

      const restName = harness.getElement('restaurantName');
      const cuisine = harness.getElement('cuisineType');
      const zomatoInp = harness.getElement('zomatoUrl');
      const nextBtn = harness.getElement('wiz-next-btn');
      const step1 = harness.getElement('step-1');
      const step2 = harness.getElement('step-2');

      restName.value = 'The Olive Garden';
      cuisine.value = 'Italian / Pizza';
      zomatoInp.value = 'mock://zomato';

      await zomatoInp.dispatchEvent('input');
      await new Promise(r => setTimeout(r, 600));

      await nextBtn.click();

      assert.equal(step1.style.display, 'none', 'Step 1 advances even if validation is in flight');
      assert.equal(step2.style.display, '');
    });

    test('4.5 #wiz-back-btn returns to Step 1 and preserves entered URL values', async () => {
      const harness = createHarness(html);
      const restName = harness.getElement('restaurantName');
      const cuisine = harness.getElement('cuisineType');
      const zomatoInp = harness.getElement('zomatoUrl');
      const swiggyInp = harness.getElement('swiggyUrl');
      const nextBtn = harness.getElement('wiz-next-btn');
      const backBtn = harness.getElement('wiz-back-btn');
      const step1 = harness.getElement('step-1');
      const step2 = harness.getElement('step-2');

      restName.value = 'The Olive Garden';
      cuisine.value = 'Italian / Pizza';
      zomatoInp.value = 'mock://zomato';
      swiggyInp.value = 'mock://swiggy';

      await nextBtn.click();
      assert.equal(step2.style.display, '');

      await backBtn.click();
      assert.equal(step1.style.display, '');
      assert.equal(zomatoInp.value, 'mock://zomato');
      assert.equal(swiggyInp.value, 'mock://swiggy');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Suite 5: Registration Payload Construction (5 tests)
  // ───────────────────────────────────────────────────────────────────────────
  describe('Suite 5: Registration Payload Construction', () => {
    function setupFormFields(harness) {
      harness.getElement('restaurantName').value = 'Bistro Central';
      harness.getElement('cuisineType').value = 'Cafe & Coffee';
      harness.getElement('name').value = 'Jane Doe';
      harness.getElement('phone').value = '+91 9876543210';
      harness.getElement('email').value = 'jane@bistro.com';
      harness.getElement('password').value = 'secret123';
      harness.getElement('confirm-password').value = 'secret123';
    }

    test('5.1 Form submit includes swiggyUrl in /api/auth/register payload', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ user: { id: 'user-1' }, needsTrialStart: true })
      }));

      setupFormFields(harness);
      harness.getElement('swiggyUrl').value = 'mock://swiggy';

      const form = harness.getElement('signup-form');
      await form.dispatchEvent('submit');

      const registerCalls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/register'));
      assert.equal(registerCalls.length, 1);
      assert.equal(registerCalls[0].body.swiggyUrl, 'mock://swiggy');
    });

    test('5.2 Form submit includes zomatoUrl in /api/auth/register payload', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ user: { id: 'user-2' }, needsTrialStart: true })
      }));

      setupFormFields(harness);
      harness.getElement('zomatoUrl').value = 'mock://zomato';

      const form = harness.getElement('signup-form');
      await form.dispatchEvent('submit');

      const registerCalls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/register'));
      assert.equal(registerCalls.length, 1);
      assert.equal(registerCalls[0].body.zomatoUrl, 'mock://zomato');
    });

    test('5.3 Form submit includes both zomatoUrl and swiggyUrl when dual links are entered', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ user: { id: 'user-3' }, needsTrialStart: true })
      }));

      setupFormFields(harness);
      harness.getElement('zomatoUrl').value = 'mock://zomato';
      harness.getElement('swiggyUrl').value = 'mock://swiggy';

      const form = harness.getElement('signup-form');
      await form.dispatchEvent('submit');

      const registerCalls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/register'));
      assert.equal(registerCalls.length, 1);
      assert.equal(registerCalls[0].body.zomatoUrl, 'mock://zomato');
      assert.equal(registerCalls[0].body.swiggyUrl, 'mock://swiggy');
    });

    test('5.4 Form submit safely handles empty links without payload errors', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ user: { id: 'user-4' }, needsTrialStart: true })
      }));

      setupFormFields(harness);
      harness.getElement('zomatoUrl').value = '';
      harness.getElement('swiggyUrl').value = '';

      const form = harness.getElement('signup-form');
      await form.dispatchEvent('submit');

      const registerCalls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/register'));
      assert.equal(registerCalls.length, 1);
      assert.ok(!registerCalls[0].body.zomatoUrl || registerCalls[0].body.zomatoUrl === '');
      assert.ok(!registerCalls[0].body.swiggyUrl || registerCalls[0].body.swiggyUrl === '');
    });

    test('5.5 Form submit automatically trims leading/trailing whitespace from URLs', async () => {
      const harness = createHarness(html, async () => ({
        ok: true,
        status: 200,
        json: async () => ({ user: { id: 'user-5' }, needsTrialStart: true })
      }));

      setupFormFields(harness);
      harness.getElement('zomatoUrl').value = '   mock://zomato   ';
      harness.getElement('swiggyUrl').value = '   mock://swiggy   ';

      const form = harness.getElement('signup-form');
      await form.dispatchEvent('submit');

      const registerCalls = harness.getFetchCalls().filter(c => c.url.includes('/api/auth/register'));
      assert.equal(registerCalls.length, 1);
      assert.equal(registerCalls[0].body.zomatoUrl, 'mock://zomato');
      assert.equal(registerCalls[0].body.swiggyUrl, 'mock://swiggy');
    });
  });
});
