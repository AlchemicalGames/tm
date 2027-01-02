// The Sound panel (speaker button) and the switches that change what is heard: a row per kind of sound (tick = on/off,
// slider = volume, ▶ = a sample at that setting), All sounds (S), the settings saved with the viewer options, and the
// ambience starting again for the level on screen.
import { ask, emit } from '../../../plugins/host.js';
import { V } from '../../../viewer/board.js';
import { $ } from '../../../viewer/view.js';
import { levelSound } from '../screen/level-sound.js';
import { toast } from '../screen/toast.js';
import { screenLink } from '../screen-link.js';
import { doorSfx, pingSfx, sparkleSfx, spellSfx, trapSfx, travelSfx } from './effects.js';
import { AMB_KINDS, SND_DEF, SND_KINDS, snd, sndApply } from './mixer.js';

/** The ambience starts again for the level on screen (with that level's echo). */
export function ambRefresh() {
  try {
    snd.LVL_WET = V.loaded && levelSound().under ? 0.35 : 0.08;
  } catch {
    // no level open yet: keep the echo as it is
  }
  emit('soundRefresh');
}

/** A sample of each kind of sound, for the ▶ buttons (combat, dice, weather and wildlife come from their plug-ins). */
export const SND_TEST = {
  doors: () => doorSfx({ type: 'door' }, 1),
  stairs: () => travelSfx({ type: 'stairs', x: 0, y: 0, to: -1 }, 0),
  traps: () => trapSfx('spikes'),
  reveal: () => sparkleSfx(),
  spells: () => spellSfx('fire'),
  combat: () => ask('soundTest', 'combat'),
  dice: () => ask('soundTest', 'dice'),
  pings: () => pingSfx(),
  weather: () => ask('soundTest', 'weather'),
  wildlife: () => ask('soundTest', 'wildlife'),
};
export function sndRow(k, label, tip, sub, max) {
  return (
    `<div class="srow${sub ? ' sub' : ''}" title="${tip || ''}"><input type="checkbox" data-k="${k}" aria-label="${label} on or off"><label>${label}</label>` +
    `<input type="range" data-k="${k}" min="0" max="${max || 1.5}" step="0.05" aria-label="${label} volume"><span class="v" data-k="${k}"></span>` +
    (SND_TEST[k]
      ? `<button class="stest" data-k="${k}" title="Play a sample" aria-label="Play a ${label.toLowerCase()} sample">▶</button>`
      : '<span></span>') +
    `</div>`
  );
}
export function sndBuild() {
  const p = $('sndBody');
  p.innerHTML =
    '<h2>Sound</h2>' +
    sndRow('master', 'All sounds (S)', 'Master volume. The tick is the same as pressing S.', 0, 1) +
    '<h2 style="margin-top:12px">Effects</h2>' +
    SND_KINDS.map(([k, l, t]) => sndRow(k, l, t)).join('') +
    '<h2 style="margin-top:12px">Background ambience</h2>' +
    sndRow('amb', 'Ambience (B)', 'All background sound. The tick is the same as pressing B.') +
    AMB_KINDS.map(([k, l, t]) => sndRow(k, l, t, 1)).join('') +
    // one tick for every sound
    `<label class="check sWave" title="Every sound slowly swells and fades, each on its own timing, between half and all of its volume above (never louder)."><input type="checkbox" data-k="wave" id="sndWave"> Rise and fall</label>`;
  p.querySelectorAll('input[type=checkbox]').forEach(
    (el) =>
      (el.onchange = () => {
        const k = el.dataset.k;
        if (k === 'master') {
          setSound(el.checked);
          return;
        }
        snd.SND[k].on = el.checked;
        sndSync();
        sndApply();
        screenLink.saveOpts();
        if (k === 'amb' || AMB_KINDS.some((a) => a[0] === k)) ambRefresh();
      }),
  );
  p.querySelectorAll('input[type=range]').forEach((el) => {
    el.oninput = () => {
      const k = el.dataset.k;
      snd.SND[k].v = +el.value;
      sndSync();
      sndApply();
    };
    el.onchange = () => screenLink.saveOpts();
  });
  p.querySelectorAll('.stest').forEach(
    (el) =>
      (el.onclick = () => {
        if (!snd.SFX_ON) {
          toast('All sounds are off. Tick “All sounds” first.');
          return;
        }
        if (!snd.SND[el.dataset.k].on) {
          toast('That sound is switched off.');
          return;
        }
        SND_TEST[el.dataset.k]();
      }),
  );
  sndSync();
}
export function sndSync() {
  snd.SND.master.on = snd.SFX_ON;
  const p = $('sndBody');
  if (!p || !p.firstChild) return;
  p.querySelectorAll('input[type=checkbox]').forEach((el) => {
    el.checked = snd.SND[el.dataset.k].on;
  });
  p.querySelectorAll('input[type=range]').forEach((el) => {
    const s = snd.SND[el.dataset.k];
    el.value = s.v;
    el.disabled =
      !s.on ||
      (el.dataset.k !== 'master' && !snd.SFX_ON) ||
      (AMB_KINDS.some((a) => a[0] === el.dataset.k) && !snd.SND.amb.on);
  });
  p.querySelectorAll('.v').forEach((el) => {
    el.textContent = Math.round(snd.SND[el.dataset.k].v * 100) + '%';
  });
}
export function sndLoad(o) {
  const d = SND_DEF();
  if (o && typeof o.snd === 'object' && o.snd)
    for (const k in d) {
      const x = o.snd[k];
      if (x && typeof x === 'object') {
        if (typeof x.on === 'boolean') d[k].on = x.on;
        if (+x.v >= 0 && +x.v <= 1.5) d[k].v = +x.v;
      }
    }
  else if (o) {
    if (typeof o.amb === 'boolean') d.amb.on = o.amb;
    if (+o.ambVol >= 0 && +o.ambVol <= 1) d.amb.v = Math.min(1.5, +o.ambVol / 0.5);
  } // the older options: ambience on/off and its volume
  d.master.v = Math.min(1, d.master.v);
  snd.SND = d;
}
export function showSndPanel(on) {
  $('sndPanel').hidden = !on;
  $('sndBtn').classList.toggle('on', on);
  $('sndBtn').setAttribute('aria-expanded', on);
  if (on) {
    if (!$('gridPanel').hidden) screenLink.showGridPanel(false);
    sndSync();
    screenLink.wake();
  }
}
/** All sounds on or off (S). */
export function setSound(on) {
  snd.SFX_ON = on;
  sndSync();
  sndApply();
  screenLink.saveOpts();
  ambRefresh();
}
