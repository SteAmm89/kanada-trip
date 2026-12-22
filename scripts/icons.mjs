// Erzeugt die PNG-Icons aus public/favicon.svg (benötigt Playwright, nur bei Icon-Änderungen nötig).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const svg = readFileSync('public/favicon.svg', 'utf8').replace('rx="112"', 'rx="0"');
const b = await chromium.launch();
for (const [f, s, k] of [['icon-192', 192, 1], ['icon-512', 512, 1], ['apple-touch-icon', 180, 1], ['icon-maskable-512', 512, 0.8]]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<style>body{margin:0;background:#17455a;display:grid;place-items:center;height:100vh}svg{width:${s * k}px;height:${s * k}px}</style>${svg}`);
  await p.screenshot({ path: `public/${f}.png` });
}
await b.close();
