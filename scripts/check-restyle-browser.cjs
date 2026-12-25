const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.RESTYLE_TEST_URL || 'http://127.0.0.1:5000';
async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
  fs.mkdirSync('generated-artifacts/reference-restyle', { recursive: true });
  const errors = [];
  try {
    for (const mode of ['light', 'dark']) {
      for (const width of [390, 1440]) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
        await context.addInitScript(value => localStorage.setItem('gospelai.appearance', value), mode);
        const page = await context.newPage();
        page.setDefaultTimeout(30000);
        page.on('pageerror', error => errors.push(error.message));
        let chatRequests = 0;
        await page.route('**/api/chat', route => { chatRequests++; return route.abort(); });
        const other = mode === 'light' ? 'dark' : 'light';
        const screenshot = async name => {
          await page.waitForTimeout(400);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${name} horizontal overflow`);
          await page.screenshot({ path: `generated-artifacts/reference-restyle/${name}-${mode}-${width}.jpg` });
        };
        await page.goto(`${base}/today`, { waitUntil: 'networkidle' });
        await page.getByRole('button', { name: `Switch to ${other} mode`, exact: true }).waitFor();
        await page.getByRole('link', { name: 'Study library', exact: true }).waitFor();
        await screenshot('today');
        const expected = mode === 'light' ? 'rgb(237, 240, 235)' : 'rgb(13, 23, 27)';
        assert.equal(await page.evaluate(color => [...document.querySelectorAll('div')].some(node => {
          const box = node.getBoundingClientRect();
          return box.width > innerWidth / 2 && box.height > innerHeight / 2 && getComputedStyle(node).backgroundColor === color;
        }), expected), true, 'Shared reference background is rendered');
        const next = page.getByRole('button', { name: 'Next photograph', exact: true });
        await next.click();
        await page.getByRole('button', { name: 'Photograph credits', exact: true }).click();
        await page.getByRole('link', { name: 'Original photograph', exact: false }).waitFor();
        await screenshot('photo-credits');
        await page.getByRole('button', { name: 'Done', exact: true }).click();
        for (const [path, name] of [['/bible', 'bible'], ['/study', 'study'], ['/saved', 'saved'], ['/notes', 'notes'], ['/library', 'authors'], ['/settings', 'settings']]) {
          await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
          if (path === '/bible') {
            await page.getByRole('button', { name: 'Bible text appearance', exact: true }).waitFor();
            await page.getByRole('button', { name: 'Choose chapter', exact: true }).waitFor();
            assert.equal(await page.getByRole('textbox', { name: 'Chapter number', exact: true }).count(), 0, 'Chapter input stays in picker, not the reader bar');
            assert.equal(await page.getByRole('textbox', { name: 'Find words in this chapter', exact: true }).count(), 0, 'Chapter search stays behind search icon');
          }
          if (path === '/study') {
            await page.getByText('Tyndale Open Study Notes ›', { exact: true }).waitFor();
            assert.equal(new URL(page.url()).pathname, '/study', 'Guest study route must not redirect to marketing');
          }
          await screenshot(name);
        }
        await page.goto(`${base}/new`, { waitUntil: 'networkidle' });
        const input = page.getByRole('textbox', { name: 'Write a message', exact: true });
        await input.fill('A draft that must survive appearance changes.');
        await page.getByRole('button', { name: `Switch to ${other} mode`, exact: true }).click();
        await page.getByRole('button', { name: `Switch to ${mode} mode`, exact: true }).waitFor();
        assert.equal(await input.inputValue(), 'A draft that must survive appearance changes.');
        await page.getByRole('button', { name: `Switch to ${mode} mode`, exact: true }).click();
        assert.equal(chatRequests, 0, 'No auto-send when drafting or switching theme');
        await screenshot('chat-draft');
        await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
        await page.getByRole('textbox', { name: 'Search conversation history', exact: true }).fill('test history');
        await screenshot('drawer');
        await page.getByRole('button', { name: 'Support GospelAI', exact: true }).click();
        await page.getByText('Support online', { exact: true }).waitFor();
        await screenshot('support');
        if (await page.getByText('Online checkout is unavailable until Revolut eligibility is confirmed.', { exact: false }).isVisible()) {
          assert.equal(await page.getByRole('link', { name: 'One-time support', exact: true }).isDisabled(), true, 'Unconfirmed checkout stays disabled');
        }
        assert.equal(await page.getByText('Payment preview only', { exact: false }).count(), 0, 'No prototype payment preview');
        await context.close();
        console.log(`PASS ${mode} ${width}: app screens, credits, drawer, draft preservation, no auto-send, checkout gating`);
      }
    }
    assert.deepEqual(errors, [], 'No uncaught browser errors');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
