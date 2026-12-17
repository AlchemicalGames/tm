// What a page has downloaded so far (TM0.7 budgets): its own HTML plus every script, style and font it fetched from the
// site, counted as gzip (as GitHub Pages sends them), from the built files in dist/.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const gz = new Map();
const gzipKB = (file) => {
  if (!gz.has(file)) gz.set(file, gzipSync(readFileSync(DIST + file)).length / 1024);
  return gz.get(file);
};

/** Run in the page before it loads (addInitScript), so no download is missed from the browser's list. */
export const DOWNLOADS_INIT = 'try { performance.setResourceTimingBufferSize(5000); } catch (e) {}';

/** { kb, files } for `page` (a Playwright page on the test server, whose site root is …/tm/). */
export async function downloaded(page) {
  const urls = await page.evaluate(() => [location.href, ...performance.getEntriesByType('resource').map((entry) => entry.name)]);
  const files = [...new Set(urls.map((url) => new URL(url).pathname).filter((path) => path.startsWith('/tm/')).map((path) => path.slice(4) || 'index.html'))]
    .filter((file) => /\.(html|js|css|woff2)$/.test(file));
  const sizes = files.map((file) => [file, gzipKB(file)]);
  return { kb: sizes.reduce((sum, [, kb]) => sum + kb, 0), files: Object.fromEntries(sizes.map(([f, kb]) => [f, Math.round(kb * 10) / 10])) };
}

/** Is this built file the SRD monster data (its own download since TM0.7)? */
export const isMonsterData = (file) => file.endsWith('.js') && readFileSync(DIST + file, 'utf8').includes('H4sIAAAAAAAC/+y9WZPbxpYu');

/** TM0.8: is this built file the roll stage (the dice animation, group board and log; fetched soon after the map opens)? */
export const isRollStage = (file) => file.endsWith('.js') && readFileSync(DIST + file, 'utf8').includes('plGroupDlg');
