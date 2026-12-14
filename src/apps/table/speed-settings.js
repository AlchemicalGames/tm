// Settings → Speed on the DM table: the Speed test, the benchmark and "Prepare the map before play". DM only, so it
// loads apart from start.js, which the TV and players' pages share (their download budgets). The test and benchmark
// code itself loads only when clicked.
import { prepareOn, setPrepare } from '../../core/prepare.js';

export function speedSettings({ table, files, $, parts, camera, version }) {
  speedTestButton({ table, files, $, parts, camera });
  $('benchRun').onclick = () => import('./speed-test.js').then((m) => m.benchStart({ table, files, $, parts, camera, version }));
  prepareBox($);
}

/** The setting's tick box, under Smoother motion. It counts from the next map or level opened. */
function prepareBox($) {
  const after = $('fps60Chk') && $('fps60Chk').closest('label');
  if (!after || $('prepChk')) return;
  after.insertAdjacentHTML('afterend', '<label class="check" title="When a map or level opens, draw all of it first (a loading bar shows the steps), then the zoom steps around it while the camera is still. Play is smoother; opening takes longer. Off: parts are drawn as they come into view."><input type="checkbox" id="prepChk"> Prepare the map before play</label>');
  const box = $('prepChk');
  box.checked = prepareOn();
  box.onchange = () => setPrepare(box.checked);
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
