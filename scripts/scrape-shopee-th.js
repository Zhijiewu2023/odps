import ExcelJS from 'exceljs';
import { chromium } from 'playwright';

const SEARCH_TERM = process.env.SEARCH_TERM || '宠物用品';
const TARGET_COUNT = Number.parseInt(process.env.TARGET_COUNT || '50', 10);
const OUTPUT_FILE = process.env.OUTPUT_FILE || 'competitor_data.xlsx';
const HEADLESS = process.env.HEADLESS !== 'false';
const BASE_URL = 'https://shopee.co.th/';

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
];

const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const randomDelay = (min = 700, max = 2200) => wait(randomInt(min, max));

function buildSearchUrl(keyword) {
  return `${BASE_URL}search?keyword=${encodeURIComponent(keyword)}`;
}

async function dismissPopups(page) {
  const candidates = [
    'button:has-text("English")',
    'button:has-text("ไทย")',
    'button:has-text("OK")',
    'button:has-text("Accept")',
    'button:has-text("ยอมรับ")',
    '[aria-label="Close"]',
    '.shopee-popup__close-btn',
  ];

  for (const selector of candidates) {
    const element = page.locator(selector).first();
    if (await element.isVisible({ timeout: 800 }).catch(() => false)) {
      await element.click({ timeout: 1500 }).catch(() => {});
      await randomDelay(400, 1000);
    }
  }
}

async function humanLikeScroll(page) {
  const viewportHeight = page.viewportSize()?.height || 900;
  const steps = randomInt(3, 6);

  for (let i = 0; i < steps; i += 1) {
    const distance = randomInt(Math.floor(viewportHeight * 0.25), Math.floor(viewportHeight * 0.55));
    await page.mouse.wheel(0, distance);
    await randomDelay(250, 850);
  }

  if (Math.random() < 0.25) {
    await page.mouse.wheel(0, -randomInt(120, 320));
    await randomDelay(300, 900);
  }
}

async function countProductCards(page) {
  return page.locator('li[data-sqe="item"], div[data-sqe="item"]').count();
}

async function collectProducts(page) {
  return page.evaluate((limit) => {
    const clean = (value = '') => value.replace(/\s+/g, ' ').trim();
    const cards = Array.from(document.querySelectorAll('li[data-sqe="item"], div[data-sqe="item"]'));
    const seen = new Set();
    const results = [];

    for (const card of cards) {
      const linkElement = card.querySelector('a[href]');
      const url = linkElement ? new URL(linkElement.getAttribute('href'), location.origin).href : '';
      const text = clean(card.innerText || '');
      if (!text || seen.has(url || text)) continue;

      const lines = text.split('\n').map(clean).filter(Boolean);
      const priceLine = lines.find((line) => /฿|\d[\d,.]*\s*-\s*\d[\d,.]*/.test(line)) || '';
      const soldLine = lines.find((line) => /sold|ขายแล้ว|ยอดขาย/i.test(line)) || '';
      const title = lines.find((line) => line !== priceLine && line !== soldLine && line.length > 4) || '';

      if (!title && !priceLine) continue;

      seen.add(url || text);
      results.push({
        rank: results.length + 1,
        title,
        price: priceLine,
        historicalSales: soldLine,
        url,
      });

      if (results.length >= limit) break;
    }

    return results;
  }, TARGET_COUNT);
}

async function scrollUntilProductsLoaded(page) {
  let lastCount = 0;
  let stagnantRounds = 0;

  for (let round = 1; round <= 30; round += 1) {
    const count = await countProductCards(page);
    if (count >= TARGET_COUNT) break;

    stagnantRounds = count <= lastCount ? stagnantRounds + 1 : 0;
    lastCount = count;

    if (stagnantRounds >= 6) {
      console.warn(`Only found ${count} product cards after repeated scrolling; continuing with available data.`);
      break;
    }

    await humanLikeScroll(page);
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await randomDelay(900, 2300);
  }
}

async function exportToExcel(products) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Shopee TH');

  sheet.columns = [
    { header: 'Rank', key: 'rank', width: 8 },
    { header: 'Title', key: 'title', width: 60 },
    { header: 'Listed Price', key: 'price', width: 22 },
    { header: 'Historical Sales / Sold Text', key: 'historicalSales', width: 28 },
    { header: 'Product URL', key: 'url', width: 80 },
  ];

  sheet.getRow(1).font = { bold: true };
  for (const product of products) sheet.addRow(product);
  await workbook.xlsx.writeFile(OUTPUT_FILE);
}

async function main() {
  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    userAgent: USER_AGENTS[randomInt(0, USER_AGENTS.length - 1)],
    viewport: { width: randomInt(1280, 1440), height: randomInt(820, 980) },
  });

  const page = await context.newPage();

  try {
    console.log(`Opening Shopee Thailand and searching for: ${SEARCH_TERM}`);
    await page.goto(buildSearchUrl(SEARCH_TERM), { waitUntil: 'domcontentloaded', timeout: 60000 });
    await randomDelay(1800, 3500);
    await dismissPopups(page);
    await page.waitForSelector('li[data-sqe="item"], div[data-sqe="item"]', { timeout: 30000 });

    await scrollUntilProductsLoaded(page);
    const products = await collectProducts(page);

    if (products.length === 0) {
      throw new Error('No products were extracted. Shopee may have changed its page structure or blocked the page load.');
    }

    await exportToExcel(products);
    console.log(`Saved ${products.length} products to ${OUTPUT_FILE}`);
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
