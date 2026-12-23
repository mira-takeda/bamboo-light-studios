// Renders public/social.jpg (link previews) from the site's own scene. Needs `npm run preview` running.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await p.goto('http://127.0.0.1:4180/?graphics=high');
await p.waitForSelector('#painting.ready', { state: 'attached', timeout: 60000 });
await p.addStyleTag({ content: '.nav,.foot,.explore{display:none!important}.title{top:24%!important}' });
await p.waitForTimeout(800);
await p.screenshot({ path: 'public/social.jpg', type: 'jpeg', quality: 86 });
await b.close();
