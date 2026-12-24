import { CROPS, DAIRY, LIVESTOCK } from './config.ts';
import { dairyReady, decide, endSeason, loanLimit, newGame, stockRoom } from './engine.ts';
import type { Crop, Decision, FarmState, Field } from './types.ts';

/** A scripted player, used by the tests and the balance report. */
export type Strategy = (state: FarmState) => readonly Decision[];

const apply = (state: FarmState, decisions: readonly Decision[]): FarmState =>
  decisions.reduce((current, d) => {
    const result = decide(current, d);
    return result.ok ? result.state : current;
  }, state);

export function play(strategy: Strategy, seed: number): FarmState {
  return playSeasons(strategy, seed, Number.POSITIVE_INFINITY);
}

/** Play a strategy for a number of seasons, or until the game ends. */
export function playSeasons(strategy: Strategy, seed: number, seasons: number): FarmState {
  let state = newGame(seed);
  while (state.status === 'playing' && state.turn < seasons) state = endSeason(apply(state, strategy(state)));
  return state;
}

const GRASS_FIELDS = new Set(['brook', 'hollow', 'backlane']);

/** Rotation on the arable land, grass leys on the low fields and Back Lane, and a sheep flock to graze them. */
export const mixed: Strategy = (state) => {
  const crops = plantAll(state, (f) => {
    if (GRASS_FIELDS.has(f.id)) return 'grassLey';
    const last = f.history[0];
    if (last === undefined || !CROPS[last].cereal) return 'winterWheat';
    return 'fieldBeans';
  });
  const room = state.season === 'autumn' ? stockRoom(state, 'ewes') : 0;
  if (room === 0) return crops;
  const cost = room * LIVESTOCK.ewes.buyPrice;
  const loan = Math.min(loanLimit(state) - state.loan, Math.ceil(cost / 25_000) * 25_000);
  const finance: Decision[] = loan > 0 ? [{ kind: 'borrow', amount: loan }] : [];
  return [...crops, ...finance, { kind: 'buyStock', stock: 'ewes', head: room }];
};

/** Leys on the low fields and Back Lane for a dairy herd in the converted buildings, rotation elsewhere. */
export const dairy: Strategy = (state) => {
  const crops = plantAll(state, (f) => {
    if (GRASS_FIELDS.has(f.id)) return 'grassLey';
    const last = f.history[0];
    if (last === undefined || !CROPS[last].cereal) return 'winterWheat';
    return 'fieldBeans';
  });
  const build: Decision[] =
    state.dairyUnit === null
      ? [
          { kind: 'borrow', amount: DAIRY.builds.full.cost },
          { kind: 'buildDairy', build: 'full' },
        ]
      : [];
  const room = dairyReady(state)
    ? Math.min(stockRoom(state, 'dairy'), DAIRY.capacity - state.stock.dairy)
    : 0;
  if (room === 0) return [...build, ...crops];
  const loan = Math.min(
    loanLimit(state) - state.loan,
    Math.ceil((room * LIVESTOCK.dairy.buyPrice) / 25_000) * 25_000,
  );
  const finance: Decision[] = loan > 0 ? [{ kind: 'borrow', amount: loan }] : [];
  return [...build, ...crops, ...finance, { kind: 'buyStock', stock: 'dairy', head: room }];
};

/** The demo farm: adapt, with Back Lane down to grass and grazed by a flock bought with a loan. */
const showcase: Strategy = (state) => {
  const plans = adapt(state).map((d) =>
    d.kind === 'plant' && d.fieldId === 'backlane' ? { ...d, crop: 'grassLey' as const } : d,
  );
  const room = state.season === 'autumn' ? stockRoom(state, 'ewes') : 0;
  if (room === 0) return plans;
  const loan = Math.ceil((room * LIVESTOCK.ewes.buyPrice) / 25_000) * 25_000;
  return [...plans, { kind: 'borrow', amount: loan }, { kind: 'buyStock', stock: 'ewes', head: room }];
};

export const DEMO = { seed: 2024, seasons: 7 } as const;
export const demoFarm = (): FarmState => playSeasons(showcase, DEMO.seed, DEMO.seasons);

const plantAll = (state: FarmState, choose: (f: Field) => Crop): Decision[] =>
  state.season === 'autumn'
    ? state.fields
        .filter((f) => f.owned && f.crop === null)
        .map((f) => ({ kind: 'plant' as const, fieldId: f.id, crop: choose(f) }))
    : [];

/** Wheat everywhere, every year, and nothing else changes. */
export const carryOn: Strategy = (state) => plantAll(state, () => 'winterWheat');

/** A sensible rotation: wheat after a break crop, then a break. */
export const rotation: Strategy = (state) =>
  plantAll(state, (f) => {
    const last = f.history[0];
    if (last === undefined || !CROPS[last].cereal) return 'winterWheat';
    return f.history[1] === 'oilseedRape' ? 'fieldBeans' : 'oilseedRape';
  });

/** Rotation, plus margins on the flood-prone fields, a solar lease, a farm shop and succession planning. */
export const adapt: Strategy = (state) => {
  const extras: Decision[] =
    state.turn === 0
      ? [{ kind: 'solarLease', fieldId: 'top' }, { kind: 'openFarmShop' }, { kind: 'planSuccession' }]
      : [];
  const crops = plantAll(state, (f) => {
    if (f.floodProne) return 'wildflowerMargin';
    const last = f.history[0];
    if (last === undefined || !CROPS[last].cereal) return 'winterWheat';
    return 'fieldBeans';
  });
  return [...extras, ...crops];
};
