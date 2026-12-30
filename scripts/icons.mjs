// Renders icons/icon.svg to the PNG sizes the manifest lists.
// Needs Chromium (MDV_CHROMIUM, default /usr/bin/chromium) and `npm install`.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'icons', 'icon.svg'), 'utf8');

const browser = await puppeteer.launch({
  executablePath: process.env.MDV_CHROMIUM || '/usr/bin/chromium',
  headless: true,
});
const page = await browser.newPage();

for (const size of [16, 32, 48, 128]) {
  await page.setViewport({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: join(root, 'icons', `icon-${size}.png`), omitBackground: true });
  console.log(`icons/icon-${size}.png`);
}

await browser.close();
