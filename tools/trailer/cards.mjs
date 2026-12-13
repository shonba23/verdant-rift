// Renders the trailer's text cards (title, captions, subtitles, end card) as transparent PNGs,
// using the game's own fonts. Usage: node tools/trailer/cards.mjs <out-dir>
const { chromium } = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'));
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const site = fileURLToPath(new URL('../../site/', import.meta.url));
const out = process.argv[2] || '/tmp/cards';
fs.mkdirSync(out, { recursive: true });
const cards = JSON.parse(fs.readFileSync(here + 'cards.json', 'utf8'));
const font = f => `url(data:font/woff2;base64,${fs.readFileSync(site + 'fonts/' + f).toString('base64')})`;
const css = `
@font-face { font-family: Cinzel; font-weight: 700; src: ${font('cinzel-latin-700-normal.woff2')}; }
@font-face { font-family: Cinzel; font-weight: 600; src: ${font('cinzel-latin-600-normal.woff2')}; }
@font-face { font-family: Inter; font-weight: 400; src: ${font('inter-latin-400-normal.woff2')}; }
@font-face { font-family: Inter; font-weight: 600; src: ${font('inter-latin-600-normal.woff2')}; }
html, body { margin: 0; width: 1280px; height: 720px; background: transparent; color: #ece5cf; overflow: hidden; }
.full { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.title { font: 700 112px/1 Cinzel; letter-spacing: 0.04em; text-shadow: 0 0 40px rgba(220,178,92,.45), 0 4px 30px rgba(0,0,0,.8); }
.sub { font: 400 26px/1.4 Inter; color: #d9e6d4; margin-top: 22px; text-shadow: 0 2px 12px rgba(0,0,0,.9); }
.caption { position: absolute; left: 80px; bottom: 96px; font: 600 44px/1.15 Cinzel; letter-spacing: 0.02em; max-width: 640px;
  text-shadow: 0 0 24px rgba(0,0,0,.85), 0 2px 6px rgba(0,0,0,.9); }
.caption::before { content: ''; display: block; width: 64px; height: 3px; background: #74f0a8; margin-bottom: 18px; box-shadow: 0 0 12px #74f0a8; }
.subtitle { position: absolute; left: 80px; bottom: 44px; max-width: 660px; text-align: left; font: 400 italic 27px/1.35 Inter; color: #f3eedd;
  text-shadow: 0 0 10px rgba(0,0,0,1), 0 2px 4px rgba(0,0,0,1); }
.subtitle b { font: 600 19px Inter; letter-spacing: .12em; color: #74f0a8; display: block; font-style: normal; margin-bottom: 4px; }
.end { background: radial-gradient(60% 60% at 50% 45%, #18301f 0%, #0d1611 70%); }
.end .title { font-size: 96px; }
.end .play { margin-top: 40px; font: 600 30px Inter; color: #0d1611; background: #74f0a8; padding: 16px 34px; border-radius: 999px; }
.end .url { margin-top: 22px; font: 400 26px Inter; color: #ece5cf; }
.end .small { margin-top: 10px; font: 400 21px Inter; color: #a3b1a0; }
`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (const [name, html] of Object.entries(cards)) {
  await page.setContent(`<style>${css}</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}/${name}.png`, omitBackground: true });
}
await browser.close();
console.log('cards:', Object.keys(cards).join(', '));
