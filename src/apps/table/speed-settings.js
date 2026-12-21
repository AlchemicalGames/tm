// Settings → Speed on the DM table: the Speed test and the benchmark. start.js loads this the first time one of them
// is used (the table's download budget); the test and benchmark code itself loads only when clicked. The "Prepare
// the map before play" tick box is start.js's own.

export function speedSettings({ table, files, $, parts, camera, version }) {
  speedTestButton({ table, files, $, parts, camera });
  $('benchRun').onclick = () => import('./speed-test.js').then((m) => m.benchStart({ table, files, $, parts, camera, version }));
}

/** Settings → Speed → "Speed test" (speed-test.js loads when it is clicked). The list offers Redcliff when the
 * DM's own maps have it, and the public maps. */
function speedTestButton({ table, files, $, parts, camera }) {
  const sel = $('speedMap');
  let listed = false;
  sel.onfocus = async () => {
    if (listed) return;
    listed = true;
    const mine = await files.github.list().catch(() => []);
    const pub = await files.github.listPublic().catch(() => []);
    const red = (mine || []).filter((m) => /redcliff/i.test(m.name || ''));
    for (const m of [...red, ...pub.filter((p) => !red.some((q) => q.id === p.id))]) sel.add(new Option(m.name, m.id + '\n' + m.name));
  };
  $('speedRun').onclick = async () => {
    const btn = $('speedRun');
    btn.disabled = true;
    $('speedOut').innerHTML = '';
    try {
      const test = await import('./speed-test.js');
      if (sel.value) {
        const [id, name] = sel.value.split('\n');
        $('speedProg').textContent = 'Opening ' + name + '…';
        const doc = await files.github.load(id, name);
        table.openMap(doc.text, doc.name);
        await new Promise((done) => setTimeout(done, 1500));
      }
      if (!table.V.loaded) throw new Error('Open a map first.');
      const s = await test.runSpeedTest({ table, parts, camera }, { onTick: (f) => ($('speedProg').textContent = Math.round(f * 100) + '%') });
      $('speedOut').innerHTML = test.resultHTML(s, table.V.name || 'This map');
      $('speedProg').textContent = '';
    } catch (error) {
      $('speedProg').textContent = error.message || 'The speed test could not run.';
    } finally {
      btn.disabled = false;
    }
  };
}
