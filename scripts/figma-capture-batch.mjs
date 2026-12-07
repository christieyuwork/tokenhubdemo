/**
 * Sequential multi-capture in ONE browser (external Step 1A).
 * Usage: node scripts/figma-capture-batch.mjs <jobs.json> <promptId>
 */
import { chromium } from 'playwright';
import { readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const jobsPath = process.argv[2] || join(__dirname, 'capture-jobs.json');
const promptId = process.argv[3] || process.env.FIGMA_PROMPT_ID;
const resultsPath = join(__dirname, 'capture-results.jsonl');
const baseUrl = 'https://tokenopsdemo.vercel.app/';

if (!promptId) {
  console.error('promptId required');
  process.exit(1);
}

const jobs = JSON.parse(readFileSync(jobsPath, 'utf8'));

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

function log(msg) {
  console.error(`[batch] ${msg}`);
}

async function clickNav(page, value) {
  const label = LABEL_FOR[value] ?? value;
  const parent = PARENT_FOR[value];
  if (parent) {
    await page.getByRole('tab', { name: parent, exact: true }).first().click({ timeout: 15000 });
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
  await page.waitForTimeout(900);
}

async function openState(page, state) {
  if (state === 'state:scenario' || state === 'explore-scenario') {
    await clickNav(page, 'home');
    await page.getByRole('button', { name: /Explore a scenario/i }).first().click({ timeout: 15000 });
    await page.waitForTimeout(1200);
    return;
  }
  if (state === 'state:prompt' || state === 'test-a-prompt' || state === 'test-prompt') {
    await clickNav(page, 'home');
    await page.getByRole('button', { name: /Test a Prompt/i }).first().click({ timeout: 15000 });
    await page.waitForTimeout(1200);
    return;
  }
  if (state === 'state:notifications' || state === 'notifications') {
    await page.getByRole('button', { name: /Notifications/i }).first().click({ timeout: 15000 });
    await page.waitForTimeout(700);
    return;
  }
  throw new Error(`Unknown state: ${state}`);
}

async function ensureCaptureScript(page, context, cache) {
  if (cache.scriptText) {
    await page.evaluate((s) => {
      if (window.figma?.captureForDesign) return;
      const el = document.createElement('script');
      el.textContent = s;
      document.head.appendChild(el);
    }, cache.scriptText);
  } else {
    const scriptRes = await context.request.get('https://mcp.figma.com/mcp/html-to-design/capture.js');
    cache.scriptText = await scriptRes.text();
    await page.evaluate((s) => {
      const el = document.createElement('script');
      el.textContent = s;
      document.head.appendChild(el);
    }, cache.scriptText);
  }
  await page.waitForTimeout(400);
}

async function captureJob(page, context, job, cache) {
  const width = job.width || (job.viewport === 'Mobile' ? 390 : 1440);
  const height = job.viewport === 'Mobile' ? 844 : 900;
  await page.setViewportSize({ width, height });

  // Fresh load per capture so SPA state is clean
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForSelector('#app-shell, [aria-label="Main navigation"]', { timeout: 30000 });
  await page.waitForTimeout(800);

  const bodyText = await page.locator('body').innerText().catch(() => '');
  if (/Authentication Required|Vercel Authentication|Enter password/i.test(bodyText)) {
    return { ok: false, error: 'Vercel Deployment Protection blocked' };
  }

  if (width <= 700) {
    try {
      await page.locator('[aria-label="Main navigation"] button').first().click({ timeout: 1500 });
      await page.waitForTimeout(300);
    } catch {
      // ignore
    }
  }

  if (String(job.nav).startsWith('state:') || ['explore-scenario', 'test-a-prompt', 'test-prompt', 'notifications'].includes(job.nav)) {
    await openState(page, job.nav);
  } else {
    await clickNav(page, job.nav);
  }

  await ensureCaptureScript(page, context, cache);

  const endpoint = `https://mcp.figma.com/mcp/capture/${job.captureId}/submit?bindVariables=true&promptId=${promptId}`;
  const result = await Promise.race([
    page.evaluate(
      async ({ captureId, endpoint: ep }) => {
        if (!window.figma?.captureForDesign) {
          return { ok: false, error: 'figma.captureForDesign missing' };
        }
        try {
          const r = await window.figma.captureForDesign({
            captureId,
            endpoint: ep,
            selector: 'body',
          });
          return { ok: true, result: r };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      },
      { captureId: job.captureId, endpoint },
    ),
    new Promise((resolve) =>
      setTimeout(() => resolve({ ok: true, timedOut: true }), 25000),
    ),
  ]);

  return result;
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ deviceScaleFactor: 1 });
const page = await context.newPage();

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

const cache = {};
const summary = [];

log(`${jobs.length} jobs`);
for (const job of jobs) {
  log(`start ${job.screen} / ${job.viewport}`);
  let row;
  try {
    const result = await captureJob(page, context, job, cache);
    row = {
      ok: !!result?.ok,
      screen: job.screen,
      viewport: job.viewport,
      captureId: job.captureId,
      result,
      at: new Date().toISOString(),
    };
  } catch (e) {
    row = {
      ok: false,
      screen: job.screen,
      viewport: job.viewport,
      captureId: job.captureId,
      error: String(e?.message || e),
      at: new Date().toISOString(),
    };
  }
  appendFileSync(resultsPath, JSON.stringify(row) + '\n');
  summary.push(row);
  log(`done ${job.screen} / ${job.viewport} ok=${row.ok}`);
}

await browser.close();
writeFileSync(join(__dirname, 'capture-batch-summary.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ total: summary.length, ok: summary.filter((r) => r.ok).length, failed: summary.filter((r) => !r.ok).length }));
