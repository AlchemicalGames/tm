// TM1.23.0 (B): the one-off map previews for maps saved before previews existed. Each map in the given folders is opened
// in the built editor in a hidden browser, its preview drawn (as the players see it: no grid, nothing hidden) and written
// as <folder>/previews/<map id>.webp, the map's id being its file name. The editor makes them itself on every save.
//
//   npm run build && node tools/make-previews.mjs maps/public ../tm-maps/maps
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { serveFolder } from './serve.mjs';

const folders = process.argv.slice(2);
if (!folders.length) {
  console.log('Usage: node tools/make-previews.mjs <maps folder>...  (run npm run build first)');
  process.exit(1);
}
const REPO = resolve(import.meta.dirname, '..');
const server = await serveFolder(join(REPO, 'dist'), { basePath: '/tm/' });
const browser = await chromium.launch();
let made = 0;
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript("try{localStorage.setItem('tm1:welcomed','1')}catch(e){}");
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error('page error:', String(e)));
  await page.goto(server.url + 'editor.html');
  await page.waitForSelector('body[data-editor="ready"]');
  for (const folder of folders) {
    const out = join(folder, 'previews');
    mkdirSync(out, { recursive: true });
    for (const file of readdirSync(folder).filter((n) => n.endsWith('.json') && n !== 'index.json').sort()) {
      const id = basename(file, '.json');
      const text = readFileSync(join(folder, file), 'utf8');
      const b64 = await page.evaluate(async (mapText) => {
        const { session, frame, editor, preview } = await window.tmEditor;
        session.openMapText(mapText);
        // wait until the ground tiles, blend masks and sprites are all drawn (as tests/helpers/editor-page.mjs settled())
        for (let final = 0, tries = 0; final < 2 && tries < 200; tries++) {
          const before = frame.frameStats().frames;
          editor.render();
          const started = performance.now();
          while (frame.frameStats().frames === before && performance.now() - started < 2000) await new Promise((r) => setTimeout(r, 10));
          const stats = frame.frameStats();
          final = !stats.working && !stats.showsOldGround && document.getElementById('edBusy').hidden ? final + 1 : 0;
          await new Promise((r) => setTimeout(r, final ? 40 : 150));
        }
        const blob = await (await preview()).previewBlob();
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let s = '';
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(s);
      }, text);
      const buf = Buffer.from(b64, 'base64');
      writeFileSync(join(out, id + '.webp'), buf);
      made++;
      console.log(`${join(out, id + '.webp')}  ${(buf.length / 1024).toFixed(1)} KB`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(`${made} previews made.`);
