import { chromium } from '@playwright/test';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.goto('https://punchline-kiroween.vercel.app/', { waitUntil: 'networkidle' });
await p.waitForSelector('[data-station="cpu"]');
await p.screenshot({ path: 'live-shots/home-desktop-t0.png' });
await p.keyboard.press('Escape');
for (const t of [2000, 5000]) { await p.waitForTimeout(t); await p.screenshot({ path: `live-shots/home-desktop-after-${t}.png` }); }
const vis = await p.evaluate(() => [...document.querySelectorAll('[data-station]')].map(e => e.getAttribute('data-station') + ':' + getComputedStyle(e).opacity));
console.log(vis.join(' '));
await b.close();
