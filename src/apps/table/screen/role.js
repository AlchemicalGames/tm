// This screen's role ('dm', or 'tv' on the TV and a player's page), set when the screen code starts loading, after the
// page has said which screen it is (viewer/frame.js setRole). The files after this one may read it as they load.
import { pageRole } from '../../../viewer/frame.js';
import { scr } from './state.js';

scr.ROLE = pageRole();
