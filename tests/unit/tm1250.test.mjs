// TM1.25.0: the play screens' new look: theme colours, a player's token look (initials or class icon) kept with their
// character, the look message, and the class icons (tm-maps project-docs/tm1/tm1.25.0-plan.md).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { THEMES, isTheme, themeVars, themeSwatches } from '../../src/ui/play-look.js';
import { CLASS_ICONS, classIconSvg, isClassIcon } from '../../src/ui/class-icons.js';
import { cleanCharacter, cleanLook } from '../../src/rules/character.js';
import { validate } from '../../src/net/schema.js';

// changed on purpose in TM1.38.1: red and blue went (attacks, HP and spells wear them), brown came
test('eight theme colours, gold the default; a theme sets the gold values and readable text on its buttons', () => {
  assert.equal(THEMES.length, 8);
  assert.ok(!isTheme('red') && !isTheme('blue') && isTheme('brown'));
  assert.equal(THEMES[0][0], 'gold');
  assert.deepEqual(themeVars('gold'), {}, 'gold is the stylesheet’s own');
  assert.deepEqual(themeVars('nope'), {});
  const teal = themeVars('teal');
  assert.equal(teal['--accent'], '#36bfae');
  assert.match(teal['--gold2'], /^#[0-9a-f]{6}$/);
  assert.equal(teal['--accent-ink'], '#1a1306', 'dark text on a light colour');
  assert.equal(themeVars('brown')['--accent'], '#b0835a');
  assert.match(themeVars('brown')['--accent-ink'], /^#(1a1306|ffffff)$/);
  assert.equal(themeVars('purple')['--accent-ink'], '#1a1306');
  assert.ok(isTheme('teal') && !isTheme('pink'));
  assert.equal((themeSwatches('rose').match(/class="on"/g) || []).length, 1);
});

test('twelve class icons, one per class', () => {
  assert.equal(CLASS_ICONS.length, 12);
  for (const k of ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard']) assert.ok(isClassIcon(k), k);
  assert.match(classIconSvg('wizard'), /^<svg/);
  assert.equal(classIconSvg('nope'), '');
});

test('a character keeps its token look and theme colour; odd values are dropped', () => {
  assert.deepEqual(cleanLook({ th: 'teal', ini: 'AB', cic: 'wizard', x: 1 }), { th: 'teal', ini: 'AB', cic: 'wizard' });
  assert.equal(cleanLook({ th: 'Not ok', ini: 'ABCD' }), null);
  assert.equal(cleanLook(null), null);
  const c = cleanCharacter({ nm: 'Aria', cls: 'Wizard 1', lk: { th: 'rose', ini: 'AR' } });
  assert.deepEqual(c.lk, { th: 'rose', ini: 'AR' });
  assert.equal('lk' in cleanCharacter({ nm: 'Bo', cls: 'Fighter 1' }), false, 'no look: no field');
});

test('the look message passes the schema; bad values do not', () => {
  assert.ok(validate('up', { t: 'look', th: 'gold', ini: 'AB', cic: '' }));
  assert.ok(validate('up', { t: 'look', th: 'blue' }));
  assert.ok(!validate('up', { t: 'look', ini: 'ABCD' }));
  assert.ok(!validate('up', { t: 'look', th: '<b>' }));
});
