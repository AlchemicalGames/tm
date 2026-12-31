// Settings → Speed → "Speed test" on the DM table. A button only: it never runs on its own, and it loads only
// when clicked (no download until then). It plays the same 20-second pan and zoom over the open map (or a map picked
// from the list), the way a mouse would (wheel steps and drags on the map), and reports how long the frames took:
// median, 95th percentile and worst, how many went over the budget at 30 and 60 frames a second, and the slowest frames
// with what took their time (a tile redraw, a zoom settling, trees, wind and weather…). It uses the frame meter's
// breakdown (frame-parts.js) and the table's own frame scheduler; it adds no animation loop of its own. Nothing is saved.
//
// It also counts work that should stay level from run to run whatever the computer: tiles started, whole still pictures
// drawn and pan margins rebuilt. The browser tests compare those with a recorded baseline (tests/e2e/tm1190.test.mjs),
// since the test browser draws in software and its times mean nothing.

/** The scripted camera moves: [time from the start in ms, kind, amount]. 20 s in all. */
export const SCRIPT = (() => {
  const out = [];
  let t = 0;
  const pan = (ms, dx, dy) => {
    out.push([t, 'down']);
    const steps = Math.round(ms / 33);
    for (let i = 1; i <= steps; i++) out.push([t + i * 33, 'move', (dx * i) / steps, (dy * i) / steps]);
    t += ms;
    out.push([t, 'up']);
    t += 300;
  };
  const zoom = (n, dir) => {
    for (let i = 0; i < n; i++) out.push([t + i * 60, 'wheel', dir]);
    t += n * 60 + 500;
  };
  pan(2400, -600, 0);
  pan(2400, 0, -400);
  zoom(4, -1);
  pan(1800, 500, 300);
  zoom(6, 1);
  pan(2000, -300, 350);
  zoom(5, -1);
  pan(1500, 400, -200);
  zoom(3, 1);
  pan(1500, -350, -250);
  zoom(2, 1);
  pan(2400, 300, 250);
  zoom(3, -1);
  return out;
})();

/**
 * The benchmark (Run benchmark, Settings → Speed): the same kind of moves with play mixed in, timed from the start so
 * every run is the same path. Pan across, zoom in in steps, pan while zoomed, hold still, an area spell, a dice roll,
 * hold again, zoom back out, pan. About 30 s.
 */
export const BENCH = (() => {
  const out = [];
  let t = 0;
  const pan = (ms, dx, dy) => {
    out.push([t, 'down']);
    const steps = Math.round(ms / 33);
    for (let i = 1; i <= steps; i++) out.push([t + (i * ms) / steps, 'move', (dx * i) / steps, (dy * i) / steps]);
    t += ms;
    out.push([t, 'up']);
    t += 300;
  };
  const zoom = (n, dir) => {
    for (let i = 0; i < n; i++) out.push([t + i * 250, 'wheel', dir]);
    t += n * 250 + 500;
  };
  const hold = (ms) => (t += ms);
  pan(3000, -700, 0);
  pan(3000, 700, 0);
  zoom(3, -1);
  pan(2500, -400, 250);
  zoom(3, -1);
  pan(2500, 400, -250);
  hold(2500);
  out.push([t, 'fx']);
  hold(3000);
  out.push([t, 'dice']);
  hold(3000);
  zoom(6, 1);
  pan(2500, 300, 300);
  out.push([t, 'end']);
  return out;
})();

const PART_NAMES = { still: 'tile redraw', crowns: 'trees', animated: 'animated stamps', 'copy/traps': 'copying layers', sky: 'weather', water: 'waves', creatures: 'wildlife', air: 'wind and weather', tokens: 'tokens', hud: 'markers and labels', gpu: 'graphics card / browser' };
const pct = (list, p) => (list.length ? list[Math.min(list.length - 1, Math.floor(p * list.length))] : 0);

/** What took a frame's time: its biggest part, or the camera settling (an exact redraw just after it stopped). */
function cause(frame, rests) {
  const rest = rests.find((r) => frame.start >= r.at && frame.start - r.at < 450);
  const parts = [...frame.parts];
  if (frame.gpu) parts.push(['gpu', frame.gpu]);
  parts.sort((a, b) => b[1] - a[1]);
  const top = parts[0] ? PART_NAMES[parts[0][0]] || parts[0][0] : 'other';
  if (rest && parts[0] && parts[0][0] === 'still') return rest.zoom ? 'zoom settle' : 'pan settle';
  return top;
}

/**
 * what else happened around a slow frame, from samples taken every 10 ms ({ at, tiles, heap, net }): an
 * update from the DM arrived in it (player pages), tiles were started in the 100 ms before it, or memory was cleaned up
 * (the browser's used memory fell by over 1 MB: Chrome and Edge only).
 */
export function aroundFrame(frame, samples, cost) {
  const end = frame.start + cost;
  const inside = samples.filter((s) => s.at >= frame.start - 100 && s.at <= end + 10);
  if (inside.length < 2) return [];
  const first = inside[0];
  const last = inside.at(-1);
  const out = [];
  const during = samples.filter((s) => s.at >= frame.start - 12 && s.at <= end + 10);
  if (during.length >= 2 && during.at(-1).net > during[0].net) out.push('DM update');
  const tiles = (samples.filter((s) => s.at <= frame.start).at(-1) || first).tiles - first.tiles;
  if (tiles > 0) out.push(tiles + ' tile' + (tiles === 1 ? '' : 's') + ' just before');
  let drop = 0;
  for (let i = 1; i < inside.length; i++) if (inside[i].heap && inside[i - 1].heap) drop = Math.max(drop, inside[i - 1].heap - inside[i].heap);
  if (drop > 1e6) out.push('memory cleaned up');
  void last;
  return out;
}

/**
 * What the page did between this frame and the next (the time counted as 'gpu'): the named work or, failing that, any long
 * task, when it fills at least half of it. '' when the page was idle: then it was the browser or the graphics card.
 */
export function between(frame, busy) {
  const gap = frame.gpu || 0;
  const from = frame.start + frame.ms;
  const to = frame.start + frame.ms + gap + 17; // the wait is counted from the next frame's slot
  const by = new Map();
  for (const b of busy) {
    const ms = Math.min(to, b.start + b.ms) - Math.max(from, b.start);
    if (ms > 0) by.set(b.name, (by.get(b.name) || 0) + ms);
  }
  const named = [...by].filter(([name]) => name !== LONG).sort((a, b) => b[1] - a[1])[0];
  if (named && named[1] >= gap / 2) return named[0];
  return (by.get(LONG) || 0) >= gap / 2 && gap ? LONG : '';
}
const LONG = 'other work on the page';

/** Sum up the recorded frames and counts. `busy`: the work done between frames ({ name, start, ms }). */
export function summarise(frames, rests, work, samples = [], busy = []) {
  const cost = (f) => f.ms + (f.gpu || 0);
  const times = frames.map(cost).sort((a, b) => a - b);
  const causeOf = (f) => ((f.gpu || 0) > f.ms && between(f, busy)) || cause(f, rests);
  const spikes = frames.filter((f) => cost(f) > 1000 / 30).sort((a, b) => cost(b) - cost(a)).slice(0, 6).map((f) => ({ ms: Math.round(cost(f)), cause: causeOf(f), also: aroundFrame(f, samples, cost(f)) }));
  return {
    frames: frames.length,
    median: +pct(times, 0.5).toFixed(1),
    p95: +pct(times, 0.95).toFixed(1),
    p99: +pct(times, 0.99).toFixed(1),
    worst: +(times.at(-1) || 0).toFixed(1),
    over30: times.filter((t) => t > 1000 / 30).length,
    over60: times.filter((t) => t > 1000 / 60).length,
    spikes,
    work,
  };
}

/**
 * Run the test. `t` = { table, parts, camera }. `onTick(fraction)` shows progress. Resolves to the summary.
 * `speed` < 1 plays the script faster (the browser tests use it); the moves are the same.
 */
export async function runSpeedTest(t, { onTick = () => {}, speed = 1, script = SCRIPT, play = {} } = {}) {
  const { table, parts, camera } = t;
  const view = document.getElementById('view');
  const r = view.getBoundingClientRect();
  const x0 = r.left + r.width / 2;
  const y0 = r.top + r.height / 2;
  const { VC, SCR } = table;
  const counts = () => ({ tiles: VC.made || 0, full: SCR.full || 0, margins: SCR.mv || 0, masks: table.scr.maskN || 0, updates: table.scr.netRx || 0 });
  const samples = []; // tiles, memory and DM updates every 10 ms
  const heap = () => (performance.memory && performance.memory.usedJSHeapSize) || 0;
  const before = counts();
  const wasOn = parts.FP.on;
  parts.FP.on = true;
  parts.FP.rec = [];
  parts.FP.work = [];
  const long = []; // tasks over 50 ms, whatever they were (Chrome and Edge only)
  let tasks = null;
  try {
    tasks = new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push({ name: LONG, start: e.startTime, ms: e.duration })));
    tasks.observe({ entryTypes: ['longtask'] });
  } catch {
    // this browser can't tell
  }
  const rests = [];
  let moving = false;
  let lastWheel = -1e9;
  const watch = setInterval(() => {
    samples.push({ at: performance.now(), tiles: VC.made || 0, heap: heap(), net: table.scr.netRx || 0 });
    const now = camera.camMoving() || table.panning();
    if (moving && !now) rests.push({ at: performance.now(), zoom: performance.now() - lastWheel < 1200 });
    moving = now;
  }, 10);
  let px = x0;
  let py = y0;
  const fire = (step) => {
    const [, kind, a, b] = step;
    if (kind === 'fx' || kind === 'dice') return play[kind] && play[kind]();
    if (kind === 'end') return;
    if (kind === 'wheel') {
      lastWheel = performance.now();
      view.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 * a, clientX: x0, clientY: y0, bubbles: true, cancelable: true }));
      return;
    }
    if (kind === 'down') [px, py] = [x0, y0];
    else if (kind === 'move') [px, py] = [x0 + a, y0 + b];
    const type = kind === 'down' ? 'pointerdown' : kind === 'up' ? 'pointerup' : 'pointermove';
    view.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: kind === 'up' ? 0 : 1, clientX: px, clientY: py, bubbles: true }));
  };
  const total = script.at(-1)[0];
  const started = performance.now();
  // the drags are made up (no real pointer to capture): the map's pointer capture does nothing during the run
  const capture = [view.setPointerCapture, view.releasePointerCapture];
  view.setPointerCapture = view.releasePointerCapture = () => {};
  try {
    for (const step of script) {
      const due = started + step[0] * speed;
      const wait = due - performance.now();
      if (wait > 0) await new Promise((done) => setTimeout(done, wait));
      fire(step);
      onTick(step[0] / total);
    }
    await new Promise((done) => setTimeout(done, 900 * Math.max(speed, 0.5))); // the last settle
  } finally {
    clearInterval(watch);
    tasks?.disconnect();
    [view.setPointerCapture, view.releasePointerCapture] = capture;
    delete view.setPointerCapture;
    delete view.releasePointerCapture;
  }
  const frames = parts.FP.rec;
  parts.FP.rec = null;
  parts.FP.on = wasOn;
  const after = counts();
  const work = Object.fromEntries(Object.keys(after).map((k) => [k, after[k] - before[k]]));
  return summarise(frames, rests, work, samples, [...parts.FP.work, ...long]);
}

/** The result as a few lines for the Settings window. */
export function resultHTML(s, mapName, run = 'the 20 s run') {
  const row = (a, b) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`;
  const spikes = s.spikes.length ? s.spikes.map((p) => `${p.ms} ms (${[p.cause, ...(p.also || [])].join('; ')})`).join(', ') : 'none';
  return `<p class="hint" style="margin:6px 0 4px">${mapName}: ${s.frames} frames in ${run}.</p>
<table style="border-collapse:collapse;font-size:.92em">${row('Median frame', s.median + ' ms')}${row('95th percentile', s.p95 + ' ms')}${row('99th percentile', s.p99 + ' ms')}${row('Worst frame', s.worst + ' ms')}${row('Over budget at 30 fps (33 ms)', s.over30)}${row('Over budget at 60 fps (17 ms)', s.over60)}${row('Slowest frames', spikes)}${row('Work done', `${s.work.tiles} tiles started · ${s.work.full} whole redraws · ${s.work.margins} pan margins${s.work.updates ? ` · ${s.work.updates} DM updates` : ''}`)}</table>`;
}

/** The benchmark's report as plain text for Copy report: what ran, where, and each map's numbers. */
export function reportText(runs, about) {
  const lines = ['TM speed benchmark ' + about.version + ' · ' + about.when, about.screen];
  for (const r of runs) {
    if (r.skip) {
      lines.push('', r.name + ': skipped (' + r.skip + ')');
      continue;
    }
    const s = r.s;
    lines.push('', r.name + ' (' + s.frames + ' frames)', 'median ' + s.median + ' ms · 95th ' + s.p95 + ' ms · 99th ' + s.p99 + ' ms · worst ' + s.worst + ' ms', 'over 16.7 ms: ' + s.over60 + ' · over 33.3 ms: ' + s.over30, 'tiles built: ' + s.work.tiles + ' · whole redraws: ' + s.work.full + ' · pan margins: ' + s.work.margins + (s.work.updates ? ' · DM updates: ' + s.work.updates : ''));
    if (s.spikes.length) lines.push('slowest: ' + s.spikes.map((p) => p.ms + ' ms (' + [p.cause, ...(p.also || [])].join('; ') + ')').join(', '));
  }
  return lines.join('\n');
}

/**
 * Settings → Speed → Run benchmark: the fixed BENCH path on Goblin Cave (the public copy) and on Redcliff (from the DM's
 * own maps) in a forced storm, then Copy report. Before-and-after runs of a change are compared by hand.
 */
export function benchStart({ table, files, $, parts, camera, version }) {
  let report = '';
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const play = {
    fx: () => {
      const r = document.getElementById('view').getBoundingClientRect();
      const { cam } = table;
      const pt = [(r.width / 2 - cam.panX) / cam.zoom / 60, (r.height / 2 - cam.panY) / cam.zoom / 60];
      return import('../../plugins/play/index.js').then((p) => p.benchArea(pt)).catch(() => {});
    },
    dice: () => {
      const d20 = document.querySelector('.plDie[data-n="20"]');
      if (!d20) return;
      d20.click();
      document.getElementById('plRoll')?.click();
    },
  };
  const prog = (text) => ($('speedProg').textContent = text);
  $('benchCopy').onclick = () => navigator.clipboard.writeText(report).then(() => prog('Report copied.'), () => prog('Could not copy.'));
  $('benchRun').onclick = async () => {
    $('benchRun').disabled = $('speedRun').disabled = true;
    $('benchCopy').hidden = true;
    $('speedOut').innerHTML = '';
    const runs = [];
    try {
      const mine = (await files.github.list().catch(() => [])) || [];
      const pub = (await files.github.listPublic().catch(() => [])) || [];
      const maps = [
        { name: 'Goblin Cave', doc: pub.find((m) => /goblin/i.test(m.name || m.id || '')) },
        { name: 'Redcliff (storm)', doc: mine.find((m) => /redcliff/i.test(m.name || '')), storm: true },
      ];
      for (const m of maps) {
        if (!m.doc) {
          runs.push({ name: m.name, skip: 'not in the map list' });
          continue;
        }
        prog('Opening ' + m.name + '…');
        const doc = await files.github.load(m.doc.id, m.doc.name);
        table.openMap(doc.text, doc.name);
        await wait(2500);
        if (m.storm) {
          document.querySelector('#wxBtns button[data-x="storm"]')?.click();
          // straight to a full storm (forcing it fades in over many seconds)
          await import('../../plugins/weather/index.js')
            .then((w) => {
              for (const k in w.WX.c) w.WX.c[k] = k === 'storm' ? 1 : 0;
              w.WX.wet = 1;
            })
            .catch(() => {});
          await wait(1500);
        }
        const s = await runSpeedTest({ table, parts, camera }, { script: BENCH, play, onTick: (f) => prog(m.name + ' ' + Math.round(f * 100) + '%') });
        runs.push({ name: m.name, s });
        $('speedOut').insertAdjacentHTML('beforeend', resultHTML(s, m.name, 'the benchmark'));
      }
      for (const r of runs) if (r.skip) $('speedOut').insertAdjacentHTML('beforeend', `<p class="hint">${r.name}: skipped (${r.skip}).</p>`);
      const fps = $('fps60Chk') && $('fps60Chk').checked ? 60 : 30;
      const screen = `${innerWidth}×${innerHeight} at ${devicePixelRatio}× · quality ${($('rqSel') || {}).value || 'auto'} · ${fps} fps`;
      report = reportText(runs, { version, when: new Date().toLocaleString(), screen });
      $('benchCopy').hidden = false;
      prog('');
    } catch (error) {
      prog(error.message || 'The benchmark could not run.');
    } finally {
      $('benchRun').disabled = $('speedRun').disabled = false;
    }
  };
  $('benchRun').onclick();
}
