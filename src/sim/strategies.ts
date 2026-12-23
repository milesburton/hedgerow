import { CROPS } from './config.ts';
import { decide, endSeason, newGame } from './engine.ts';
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

/** The farm shown by `#demo`: the adapt strategy on a fixed seed, in its second summer. */
export const DEMO = { seed: 2024, seasons: 7 } as const;
export const demoFarm = (): FarmState => playSeasons(adapt, DEMO.seed, DEMO.seasons);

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
