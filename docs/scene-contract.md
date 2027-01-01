# The scene contract

What the DM table tells each screen, in one format: the in-person TV (`tv.html`) and every remote player (`play.html`) draw
only from this. The DM table knows everything; nothing it holds goes out unless it is on the list for that screen.

The lists are code: `src/net/scene-contract.js` (which fields, which messages, and a validator, `sceneProblems`).
`src/net/schema.js` checks the shape of each message. This page says how they fit together.

## The messages

| Message | What it is | TV | Player |
|---|---|---|---|
| `map` | The whole map as text, `id`, `v` | The DM's numbering, stand-ins for what is hidden | Only what is known; its own numbering |
| `snap` | The whole state of one level: `v`, `seq`, `s` | yes | yes, of the level their token is on |
| `patch` | What changed since `seq - 1`: `v`, `seq`, `d` | yes | yes |
| `view`, `center` | Where the DM is looking | yes | as `goto` |
| `live` | The ruler, a drag, an area being aimed | what the party can see | what the party can see |
| `trap`, `spark`, `ping`, `prul`, `wind`, `wx`, `wxf`, `fx` | Moments | yes (`fx`: only the finisher) | yes |
| `wl` | The DM window's animals | yes | no: a player's page makes its own |
| `pic` | A token's picture | no (it draws no tokens) | the first time they see that creature |
| Rolls, the log, verdicts, hits | What happened | no | yes, never a secret one |
| `say`, `emote` | Speech and emotes | when the DM turns it on, never a whisper | sent to each player on their own: a whisper only to whom it is for; an unseen creature's words only as "a voice", without its id, name or place |
| `sheet`, `save`, `prompt`, `talkset`, `gift`, `coins`, `msg`… | One player's own business | no | that player only, never broadcast |

`AUDIENCE` in `scene-contract.js` says for every message who it may go to. `rsAll` (to every player) and `forTv` refuse the rest.

## The state (`s`)

`STATE`, `TOKEN` and `AREA` list the fields. Each is in one group: `everyone`, `own` (a token: only the player whose it is),
`tv`, or `dm` (never sent).

- **A creature:** name, place, size, conditions, how it looks, and `bl` when bloodied. Its hit points, stat block, notes and
  a disguise's real numbers stay at the table. Creatures the party can't see are left out.
- **Their own token:** also spell slots, items, coins, speed and what else their sheet needs (`withOwn`).
- **A spell area:** its shape, place and look. Not its DC, its slot level or that it is an illusion. Only areas the party can see.
- **The map's secrets:** an unsprung trap, an unfound hidden thing, a prep token or the Party start is not in the players' map.
  The TV's map keeps every number, so each is a stand-in there, and all stand-ins are the same. An unfound secret door is
  the wall it sits in, on both.
- **`shown`** (TV only): the hidden things found and traps sprung so far, `[[number, object]]`, put in their stand-ins' places.
- **Blood and burnt ground:** only where the party can see.

## Versions and missed messages

- `v` is `PROTOCOL` in `schema.js`, in `map`, `snap` and `patch`, and in the TV's `hello`. A screen that gets another version
  asks for a reload; the DM table says so too when an old TV window calls. Raise it when a page of the last version would
  misread a message.
- `seq` counts up by one. A screen that misses one asks for a fresh `snap`: a player with `need`, the TV with `hello`.

## Adding something

1. A new field on the state, a token or an area: put it in its group in `scene-contract.js`. Until then it is kept back and the
   console says so, which fails the browser tests.
2. A new message: its shape in `schema.js` and its audience in `AUDIENCE` (a unit test wants both).
3. Anything private: add it to the fixture in `tests/unit/tm1330.test.mjs`.

## Where it happens

```
table state (tvSnap) ─ seen-by-players.js ─ player-view.js ─ withOwn ─ patch.js ─> one player
                                        └─ tv-view.js (tv-feed.js) ─ patch.js ─> the TV (tv-scene.js)
```
