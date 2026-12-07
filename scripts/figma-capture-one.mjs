/**
 * Single-screen Figma capture via Playwright (external Step 1A).
 * Usage:
 *   node scripts/figma-capture-one.mjs \
 *     --captureId <uuid> --promptId <uuid> \
 *     --screen <name> --nav <value|state:...> \
 *     --viewport Desktop|Mobile [--width 1440]
 */
import { chromium } from 'playwright';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    captureId: { type: 'string' },
    promptId: { type: 'string' },
    screen: { type: 'string' },
    nav: { type: 'string' },
    viewport: { type: 'string', default: 'Desktop' },
    width: { type: 'string' },
    baseUrl: { type: 'string', default: 'https://tokenopsdemo.vercel.app/' },
  },
});

const captureId = values.captureId;
const promptId = values.promptId;
const screen = values.screen ?? 'unknown';
const nav = values.nav ?? 'home';
const viewportName = values.viewport ?? 'Desktop';
const width = Number(values.width) || (viewportName === 'Mobile' ? 390 : 1440);
const height = viewportName === 'Mobile' ? 844 : 900;
const baseUrl = values.baseUrl;

if (!captureId || !promptId) {
  console.error(JSON.stringify({ ok: false, error: 'captureId and promptId required' }));
  process.exit(1);
}

const PARENT_FOR = {
  'cost-by-model': 'Cost',
  'cost-by-trace': 'Cost',
  'invoice-reconciliation': 'Cost',
  'pricing-and-rates': 'Cost',
  'intelligent-routing': 'Optimization',
  'prompt-lab': 'Optimization',
  'routing-decisions': 'Optimization',
  'model-analyzer': 'Optimization',
  caching: 'Optimization',
  energy: 'Optimization',
  'model-registry': 'Operations',
  'model-deployments': 'Operations',
  'gpu-fleet': 'Operations',
  'gpu-registry': 'Operations',
  'alert-list': 'Alerts',
  'alert-rules': 'Alerts',
  connections: 'Administration',
  'access-keys': 'Administration',
  quotas: 'Administration',
};

const LABEL_FOR = {
  home: 'Explore',
  dashboard: 'Dashboard',
  cost: 'Cost',
  optimization: 'Optimization',
  operations: 'Operations',
  administration: 'Administration',
  alerts: 'Alerts',
  'cost-by-model': 'Cost by model',
  'cost-by-trace': 'Cost by trace',
  'invoice-reconciliation': 'Invoice reconciliation',
  'pricing-and-rates': 'Pricing and rates',
  'intelligent-routing': 'Intelligent routing',
  'prompt-lab': 'Prompt lab',
  'routing-decisions': 'Routing decisions',
  'model-analyzer': 'Model analyzer',
  caching: 'Caching',
  energy: 'Energy',
  'model-registry': 'Model registry',
  'model-deployments': 'Model deployments',
  'gpu-fleet': 'GPU fleet',
  'gpu-registry': 'GPU registry',
  'alert-list': 'Alerts',
  'alert-rules': 'Alert rules',
  connections: 'Connections',
  'access-keys': 'Access keys',
  quotas: 'Quotas',
};

function log(step) {
  console.error(`[capture] ${step}`);
}

async function clickNav(page, value) {
  const label = LABEL_FOR[value] ?? value;
  const parent = PARENT_FOR[value];

  if (parent) {
    const parentTab = page.getByRole('tab', { name: parent, exact: true }).first();
    await parentTab.click({ timeout: 15000 });
    await page.waitForTimeout(700);
    if (value === 'alert-list') {
      const tabs = page.getByRole('tab', { name: 'Alerts', exact: true });
      const count = await tabs.count();
      if (count > 1) await tabs.nth(1).click({ timeout: 15000 });
      else await tabs.first().click({ timeout: 15000 });
    } else {
      await page.getByRole('tab', { name: label, exact: true }).first().click({ timeout: 15000 });
    }
  } else {
    await page.getByRole('tab', { name: label, exact: true }).first().click({ timeout: 15000 });
  }
  await page.waitForTimeout(1000);
}

async function openState(page, state) {
  if (state === 'state:scenario' || state === 'explore-scenario') {
    await clickNav(page, 'home');
    await page.getByRole('button', { name: /Explore a scenario/i }).first().click({ timeout: 15000 });
    await page.waitForTimeout(1500);
    return;
  }
  if (state === 'state:prompt' || state === 'test-a-prompt' || state === 'test-prompt') {
    await clickNav(page, 'home');
    await page.getByRole('button', { name: /Test a Prompt/i }).first().click({ timeout: 15000 });
    await page.waitForTimeout(1500);
    return;
  }
  if (state === 'state:notifications' || state === 'notifications') {
    await page.getByRole('button', { name: /Notifications/i }).first().click({ timeout: 15000 });
    await page.waitForTimeout(800);
    return;
  }
  throw new Error(`Unknown state: ${state}`);
}

async function maybeExpandMobileNav(page) {
  if (width > 700) return;
  try {
    const toggle = page.locator('[aria-label="Main navigation"] button').first();
    await toggle.click({ timeout: 2000 });
    await page.waitForTimeout(400);
  } catch {
    // ignore
  }
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: 1,
});
const page = await context.newPage();

try {
  // Strip CSP only on document navigations (avoid hanging all asset routes)
  await page.route('**/*', async (route) => {
    const request = route.request();
    if (request.resourceType() !== 'document') {
      await route.continue();
      return;
    }
    try {
      const response = await route.fetch();
      const headers = { ...response.headers() };
      delete headers['content-security-policy'];
      delete headers['content-security-policy-report-only'];
      await route.fulfill({ response, headers });
    } catch {
      await route.continue();
    }
  });

  log(`goto ${baseUrl} @ ${width}x${height}`);
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForSelector('#app-shell, [aria-label="Main navigation"]', { timeout: 30000 });
  await page.waitForTimeout(1200);

  const bodyText = await page.locator('body').innerText().catch(() => '');
  if (/Authentication Required|Vercel Authentication|Enter password/i.test(bodyText)) {
    console.log(JSON.stringify({ ok: false, error: 'Vercel Deployment Protection blocked', screen, viewport: viewportName }));
    process.exit(2);
  }

  await maybeExpandMobileNav(page);

  log(`navigate ${nav}`);
  if (nav.startsWith('state:') || ['explore-scenario', 'test-a-prompt', 'test-prompt', 'notifications'].includes(nav)) {
    await openState(page, nav);
  } else {
    await clickNav(page, nav);
  }

  log('inject capture.js');
  const scriptRes = await context.request.get('https://mcp.figma.com/mcp/html-to-design/capture.js');
  if (!scriptRes.ok()) {
    throw new Error(`Failed to fetch capture.js: ${scriptRes.status()}`);
  }
  const scriptText = await scriptRes.text();
  await page.evaluate((s) => {
    const el = document.createElement('script');
    el.textContent = s;
    document.head.appendChild(el);
  }, scriptText);
  await page.waitForTimeout(600);

  const endpoint = `https://mcp.figma.com/mcp/capture/${captureId}/submit?bindVariables=true&promptId=${promptId}`;
  log('captureForDesign');
  // captureForDesign can hang after a successful submit; race with a timeout.
  const result = await Promise.race([
    page.evaluate(
      async ({ captureId: id, endpoint: ep }) => {
        if (!window.figma?.captureForDesign) {
          return { ok: false, error: 'figma.captureForDesign missing', keys: Object.keys(window.figma || {}) };
        }
        try {
          const r = await window.figma.captureForDesign({
            captureId: id,
            endpoint: ep,
            selector: 'body',
          });
          return { ok: true, result: r };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      },
      { captureId, endpoint },
    ),
    new Promise((resolve) =>
      setTimeout(() => resolve({ ok: true, timedOut: true, note: 'submit likely completed; confirm via poll' }), 90000),
    ),
  ]);

  console.log(
    JSON.stringify({
      ok: !!result?.ok,
      screen,
      viewport: viewportName,
      captureId,
      width,
      result,
    }),
  );
  process.exit(result?.ok ? 0 : 1);
} catch (e) {
  console.log(
    JSON.stringify({
      ok: false,
      screen,
      viewport: viewportName,
      captureId,
      error: String(e?.message || e),
    }),
  );
  process.exit(1);
} finally {
  await browser.close();
}
