/**
 * The polaroid gallery on Home is physics-animated, so capture.ts masks it out of the
 * screenshots. This check covers it instead: it compares the cards the script builds
 * (image, alt, label, order, initial active card, caption) between the baseline site and
 * the site under test.
 *
 *   BASE_URL=http://localhost:3100 npx tsx tests/visual/gallery-check.ts
 * Baseline is read from http://localhost:4001/index.html (override with BASELINE_URL).
 */
import { chromium, type Browser } from 'playwright';

const baselineUrl = process.env.BASELINE_URL ?? 'http://localhost:4001/index.html';
const currentUrl = process.env.BASE_URL ?? 'http://localhost:3000';

async function readGallery(browser: Browser, url: string) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#polaroidCards .pl-card', { timeout: 15000 });
  const data = await page.evaluate(() => ({
    cards: [...document.querySelectorAll('#polaroidCards .pl-card')].map((card) => {
      const img = card.querySelector('img');
      return {
        // Compare the path only: both servers are on different origins.
        image: img ? new URL(img.getAttribute('src') ?? '', location.href).pathname : null,
        alt: img?.getAttribute('alt') ?? null,
        label: card.querySelector('.pl-note')?.textContent ?? null,
        on: card.getAttribute('data-on'),
      };
    }),
    caption: document.getElementById('polaroidCaption')?.textContent?.trim() ?? null,
  }));
  await page.close();
  return data;
}

async function main() {
  const browser = await chromium.launch();
  try {
    const [before, after] = [await readGallery(browser, baselineUrl), await readGallery(browser, currentUrl)];
    const a = JSON.stringify(before, null, 2);
    const b = JSON.stringify(after, null, 2);
    if (a === b) {
      console.log(`gallery PASS (${before.cards.length} cards identical)`);
    } else {
      console.log('gallery FAIL\n--- baseline\n' + a + '\n--- current\n' + b);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main();
