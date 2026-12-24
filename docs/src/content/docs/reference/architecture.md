---
title: Architecture
description: How the code is laid out.
---

Hedgerow is a static site: Vite, TypeScript and a canvas, with no server.

```
src/sim/      the simulation: pure, seeded, no DOM
  types.ts      state, fields, decisions
  config.ts     every number
  farm.ts       the farm plan: eight fields on a 1000×700 map
  rng.ts        mulberry32, carried in the state
  engine.ts     newGame, decide, endSeason and the scoring helpers
  strategies.ts scripted players for tests and balance
src/view/     drawing and sound
  map.ts        the farm map, crop colours by season, hit testing
  sound.ts      Web Audio tones
src/main.ts   the page: panels, events, save and load
scripts/      balance report
test/         Vitest
docs/         this site (Starlight)
```

## The engine

The engine never mutates state. The state is a plain object:

- `decide(state, decision)` returns `{ ok, state }` or a reason why the decision isn't allowed;
- `endSeason(state)` runs a fixed list of phases and returns the next state.

The phases, in order:

1. fill empty fields;
2. sow;
3. weather;
4. harvest;
5. livestock: disease, sales of lambs and calves, upkeep and any feed shortfall;
6. dairy: slurry inspections, milk, calves and dairy costs;
7. payments;
8. costs;
9. succession;
10. markets;
11. advance.

Every random draw comes from the seed carried in the state. So the same seed and the same decisions
always produce the same game. That is what makes share links and the tests work.

## Saving

The page saves the state to `localStorage` (`hedgerow-save-v3`) after every action. Version 2 added livestock and version 3 dairy. If the state
format changes, bump the key so old saves are dropped instead of misread.
