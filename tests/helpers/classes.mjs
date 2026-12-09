// TM1.13.0: every class slot file, loaded for unit tests (the browser loads them lazily: srd/load.js needClasses).
import { useClasses } from '../../src/rules/class-read.js';
import barbarian from '../../src/rules/slots/classes/barbarian.slots.json' with { type: 'json' };
import bard from '../../src/rules/slots/classes/bard.slots.json' with { type: 'json' };
import cleric from '../../src/rules/slots/classes/cleric.slots.json' with { type: 'json' };
import druid from '../../src/rules/slots/classes/druid.slots.json' with { type: 'json' };
import fighter from '../../src/rules/slots/classes/fighter.slots.json' with { type: 'json' };
import monk from '../../src/rules/slots/classes/monk.slots.json' with { type: 'json' };
import paladin from '../../src/rules/slots/classes/paladin.slots.json' with { type: 'json' };
import ranger from '../../src/rules/slots/classes/ranger.slots.json' with { type: 'json' };
import rogue from '../../src/rules/slots/classes/rogue.slots.json' with { type: 'json' };
import sorcerer from '../../src/rules/slots/classes/sorcerer.slots.json' with { type: 'json' };
import warlock from '../../src/rules/slots/classes/warlock.slots.json' with { type: 'json' };
import wizard from '../../src/rules/slots/classes/wizard.slots.json' with { type: 'json' };
export const CLASS_FILES = [barbarian, bard, cleric, druid, fighter, monk, paladin, ranger, rogue, sorcerer, warlock, wizard];
useClasses(CLASS_FILES);
