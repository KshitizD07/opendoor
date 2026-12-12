import { chromium } from 'playwright';

const BASE_URL = process.env.OPENDOOR_URL || 'http://localhost:3000';
const ROUTES = ['/', '/login', '/student/beds', '/guard/scanner'];
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
];

const browser = await chromium.launch({ channel: 'chrome' });
let failures = 0;

for (const vp of VIEWPORTS) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await context.newPage();

  for (const route of ROUTES) {
    const errors = [];
    page.removeAllListeners('console');
    page.removeAllListeners('pageerror');
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 15000 });

    const { overflowX, h1Font } = await page.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      h1Font: document.querySelector('h1') ? getComputedStyle(document.querySelector('h1')).fontFamily : '',
    }));

    if (errors.length > 0 || overflowX || (route === '/' && !h1Font.includes('Playfair Display'))) {
      failures += 1;
      console.error(`FAIL [${vp.name}] ${route}`, { errors, overflowX, h1Font });
    } else {
      console.log(`PASS [${vp.name}] ${route}`);
    }
  }
  await context.close();
}

await browser.close();
if (failures > 0) process.exit(1);
