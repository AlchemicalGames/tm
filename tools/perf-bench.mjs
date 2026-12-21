// Camera speed bench for the DM table (TM1.0.3). Frames are timed one by one (no reliance on rAF), each phase CPU-profiled.
//   TM_NOMINIFY=1 npm run build
//   node tools/perf-bench.mjs dist <maps folder> <map.json,map2.json> [--layers=1] [--worker=1] [--dpr=1] [--w=1920 --h=1080]
//        [--zoom=1.25x1.25] [--wind=0] [--trees=30] [--out=x.json] [--quiet]
// Maps are read from the folder given; none are kept in this repo except the made-up fixtures in tests/fixtures/maps.
import { chromium } from 'playwright';
import { serveFolder } from './serve.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const BENCH = String.raw`
window.__phase = async (kind, arg) => {
  const T = window.tmTableNow.table, cam = T.cam;
  const ctx = document.getElementById('layGround').getContext('2d');
  const flush = () => { try { ctx.getImageData(0, 0, 1, 1); } catch {} };
  const time = (fn) => { const t0 = performance.now(); fn(); flush(); return performance.now() - t0; };
  const out = [];
  if (kind === 'idle') for (let i = 0; i < 20; i++) out.push(time(() => T.drawNow()));
  else if (kind === 'pan') {
    const x0 = cam.panX, y0 = cam.panY;
    for (let i = 0; i < 150; i++) out.push(time(() => { cam.panX = Math.round(x0 + Math.sin(i / 150 * Math.PI * 2) * 900); cam.panY = Math.round(y0 + Math.sin(i / 75 * Math.PI) * 200); T.viewChanged(); T.drawNow(); }));
    window.__mv = T.SCR.mv;
  } else if (kind === 'stop') { cam.panT = 0; out.push(time(() => T.drawNow())); for (let i = 0; i < 5; i++) out.push(time(() => T.drawNow())); }
  else if (kind === 'zoom') { // a wheel step: zoom about the middle, frames while held, then the exact frame after rest
    const v = document.getElementById('view'); const cx = v.clientWidth / 2, cy = v.clientHeight / 2;
    const f = arg || 1.25; const z = cam.zoom * f; cam.panX = cx - (cx - cam.panX) * f; cam.panY = cy - (cy - cam.panY) * f; cam.zoom = z;
    out.push(time(() => { T.viewChanged(); T.drawNow(); }));
    for (let i = 0; i < 5; i++) out.push(time(() => T.drawNow()));
  }
  return out;
};
window.__settle = async () => { // let timers fire (camera rest, tiles) until the busy sign is gone and the camera rests
  for (let i = 0; i < 400; i++) { await new Promise((d) => setTimeout(d, 50)); const c = window.tmTableNow.camera; if (document.getElementById('busy').hidden && !c.camMoving() && i > 10) break; }
  await new Promise((d) => setTimeout(d, 400));
};`;

export async function bench({ dist, mapsDir, maps, opt = {} }) {
  const DPR = +(opt.dpr || 1), W = +(opt.w || 1920), H = +(opt.h || 1080);
  const MODCACHE = new Map();
  const server = await serveFolder(dist);
  const browser = await chromium.launch();
  const results = [];
  try {
    for (const m of maps) {
      const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, bypassCSP: true });
      const init = [];
      if (opt.layers) init.push(`localStorage.setItem('tm1:layers','${opt.layers}')`);
      if (opt.worker) init.push(`localStorage.setItem('tm1:tileWorker','${opt.worker}')`);
      if (opt.wind === '0') init.push(`localStorage.setItem('tm1:wind', JSON.stringify({ on: false, trees: 30 }))`);
      if (opt.trees) init.push(`localStorage.setItem('tm1:wind', JSON.stringify({ on: true, trees: ${opt.trees} }))`);
      await ctx.addInitScript(init.join(';'));
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      await page.goto(server.url + 'table.html');
      await page.waitForSelector('body[data-table="ready"]');
      await page.evaluate(BENCH);
      const text = readFileSync(resolve(mapsDir, m), 'utf8');
      await page.evaluate(async ([t, n]) => { const mods = await window.tmTable; window.tmTableNow = mods; if (/"tmeGame"/.test(t.slice(0, 40))) await mods.table.gameLoad0(t, n); else await mods.table.openMap(t, n); }, [text, m]);
      await page.evaluate(() => window.__settle());
      if (opt.zoom) { for (const f of String(opt.zoom).split('x').map(Number)) { await page.evaluate((x) => window.__phase('zoom', x), f); await page.evaluate(() => window.__settle()); } }
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
      const row = { map: m, canvas: await page.evaluate(() => { const v = document.getElementById('view'); return v.width + 'x' + v.height + ' z' + window.tmTableNow.table.cam.zoom.toFixed(2) + ' single=' + window.tmTableNow.table.LAY.single; }) };
      for (const [ph, arg] of [['idle'], ['pan'], ['stop'], ['zoom', 1.25], ['zoom', 0.8]]) {
        if (ph === 'zoom') await page.evaluate(() => window.__settle());
        await cdp.send('Profiler.start');
        const t = await page.evaluate(([k, a]) => window.__phase(k, a), [ph, arg]);
        const { profile } = await cdp.send('Profiler.stop');
        const s = t.slice().sort((a, b) => a - b);
        const key = ph + (arg ? (arg > 1 ? 'In' : 'Out') : '');
        row[key] = { n: t.length, first: +t[0].toFixed(1), avg: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(1), p50: +s[s.length >> 1].toFixed(1), max: +s.at(-1).toFixed(1), over33: t.filter((x) => x > 33).length, prof: summarize(profile, dist, MODCACHE) };
        if (ph === 'pan') row.pan.margins = await page.evaluate(() => window.__mv);
      }
      row.errors = errs.slice(0, 3);
      results.push(row);
      if (!opt.quiet) {
        const brief = (p) => p && `n${p.n} first ${p.first} avg ${p.avg} p50 ${p.p50} max ${p.max} >33:${p.over33}`;
        console.log(m, row.canvas);
        for (const k of ['idle', 'pan', 'stop', 'zoomIn', 'zoomOut']) {
          console.log('  ', k.padEnd(7), brief(row[k]));
          if (opt.prof) console.log('      incl:', row[k].prof.incl.slice(0, 14).map(([f, v]) => f.replace(/ @.*\//, '@') + ' ' + v).join(' | '));
        }
        if (errs.length) console.log('ERRORS', errs.slice(0, 3));
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
  return results;
}

function summarize(p, dist, MODCACHE) {
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const dt = p.timeDeltas, incl = new Map();
  let total = 0;
  for (let i = 0; i < p.samples.length; i++) {
    const d = dt[i] || 0; total += d;
    const seen = new Set();
    let x = byId.get(p.samples[i]);
    while (x) { const cf = x.callFrame; if (cf.url) { const k = (cf.functionName || '(anon)') + ' @' + moduleOf(cf.url, cf.lineNumber, dist, MODCACHE); if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) || 0) + d); } } x = byId.get(parent.get(x.id)); }
  }
  const top = (M, n) => [...M].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, Math.round(v / 1000)]);
  return { totalMs: Math.round(total / 1000), incl: top(incl, 60) };
}
function moduleOf(url, line, dist, MODCACHE) {
  const name = url.split('/').pop();
  if (!MODCACHE.has(url)) {
    const marks = [];
    try { readFileSync(resolve(dist, 'assets', name), 'utf8').split('\n').forEach((l, i) => { const mm = /^\/\/ (src\/\S+)/.exec(l); if (mm) marks.push([i, mm[1]]); }); } catch { /* a minified build has no file marks */ }
    MODCACHE.set(url, marks);
  }
  let f = name;
  for (const [i, s] of MODCACHE.get(url)) { if (i <= line) f = s.replace(/^src\//, ''); else break; }
  return f;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dist, mapsDir, mapList] = process.argv.slice(2);
  const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
  if (!dist || !mapsDir || !mapList) { console.log('usage: node tools/perf-bench.mjs <dist> <maps folder> <map.json,…> [--layers=1 --worker=1 --zoom=1.25x1.25 --wind=0 --out=x.json --prof]'); process.exit(1); }
  const res = await bench({ dist, mapsDir, maps: mapList.split(','), opt });
  if (opt.out) writeFileSync(opt.out, JSON.stringify(res, null, 1));
}
