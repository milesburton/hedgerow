import { describe, expect, it } from 'vitest';
import { DAIRY, MARKET, MONEY } from '../src/sim/config.ts';
import {
  dairyCostPerCow,
  decide,
  endSeason,
  loanLimit,
  milkPrice,
  newGame,
  slurrySaving,
  stockRoom,
} from '../src/sim/engine.ts';
import { dairy, play, rotation } from '../src/sim/strategies.ts';
import type { Decision, FarmState } from '../src/sim/types.ts';

const must = (state: FarmState, decision: Decision): FarmState => {
  const result = decide(state, decision);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
};

const seasons = (state: FarmState, n: number): FarmState =>
  Array.from({ length: n }).reduce<FarmState>((s) => endSeason(s), state);

const ledger = (state: FarmState) => state.history.at(-1)?.ledger ?? [];
const newsThisTurn = (state: FarmState) =>
  state.news.filter((n) => n.turn === state.turn).map((n) => n.title);

/** Autumn 2025: a converted dairy unit, 55 ha of established leys (room for 110 cows) and cash to stock it. */
const converted = (seed = 1, build: 'full' | 'basic' = 'full'): FarmState => {
  const leys = ['brook', 'hollow', 'backlane'].reduce(
    (s, fieldId) => must(s, { kind: 'plant', fieldId, crop: 'grassLey' }),
    newGame(seed),
  );
  return { ...seasons(must(leys, { kind: 'buildDairy', build }), 4), cash: 500_000 };
};

describe('converting to dairy', () => {
  it('costs the build, takes two seasons, and can only happen once', () => {
    const start = newGame(1);
    const built = must(start, { kind: 'buildDairy', build: 'full' });
    expect(built.cash).toBe(start.cash - DAIRY.builds.full.cost);
    expect(built.dairyUnit).toEqual({ build: 'full', readyFrom: DAIRY.leadSeasons });
    expect(decide(built, { kind: 'buildDairy', build: 'basic' }).ok).toBe(false);
    const result = decide(built, { kind: 'buyStock', stock: 'dairy', head: 1 });
    expect(result.ok ? '' : result.reason).toMatch(/still being built/);
  });

  it('lets the bank lend more against the land', () => {
    const start = newGame(1);
    expect(loanLimit(start)).toBe(MONEY.loanLimit);
    expect(loanLimit(must(start, { kind: 'buildDairy', build: 'full' }))).toBe(
      MONEY.loanLimit + DAIRY.capitalLoan,
    );
  });

  it('buys cows in any season, within the grass and the buildings', () => {
    const state = converted();
    expect(stockRoom(state, 'dairy')).toBe(110);
    expect(decide(state, { kind: 'buyStock', stock: 'dairy', head: 111 }).ok).toBe(false);
    const herd = must(state, { kind: 'buyStock', stock: 'dairy', head: 110 });
    expect(herd.stock.dairy).toBe(110);
    const winter = endSeason(herd);
    expect(decide(winter, { kind: 'sellStock', stock: 'dairy', head: 10 }).ok).toBe(true);
    const crowded = {
      ...state,
      fields: state.fields.map((f) => ({ ...f, crop: 'grassLey' as const, drilled: true })),
    };
    const result = decide(crowded, { kind: 'buyStock', stock: 'dairy', head: DAIRY.capacity + 1 });
    expect(result.ok ? '' : result.reason).toMatch(/room for 120 more cows/);
  });
});

describe('milking', () => {
  it('sells milk every season and charges feed, vet, labour and the parlour', () => {
    const herd = must(converted(), { kind: 'buyStock', stock: 'dairy', head: 100 });
    const next = endSeason(herd);
    const litres = (100 * DAIRY.litresPerYear) / 4;
    const milk = ledger(next).find((l) => l.label.startsWith('Milk:'));
    expect(milk?.label).toContain(litres.toLocaleString('en-GB'));
    expect(milk?.amount).toBe(Math.round(litres * milkPrice(herd)));
    expect(ledger(next)).toContainEqual({
      label: 'Dairy: feed, vet, labour, parlour',
      amount: -Math.round((100 * dairyCostPerCow(herd)) / 4),
    });
    expect(ledger(next).some((l) => l.label === 'Dairy unit upkeep')).toBe(true);
  });

  it('pays an aligned contract on feed costs, not the market, and only changes at the autumn review', () => {
    const state = must(converted(), { kind: 'milkContract', contract: 'aligned' });
    expect(milkPrice({ ...state, prices: { ...state.prices, milk: 0.2 } })).toBeCloseTo(milkPrice(state));
    const dearFeed = { ...state, prices: { ...state.prices, barley: MARKET.base.barley + 50 } };
    expect(milkPrice(dearFeed)).toBeGreaterThan(
      milkPrice({ ...state, prices: { ...state.prices, barley: MARKET.base.barley } }),
    );
    expect(dairyCostPerCow(state)).toBeGreaterThan(dairyCostPerCow({ ...state, milkContract: 'standard' }));
    expect(decide(endSeason(state), { kind: 'milkContract', contract: 'standard' }).ok).toBe(false);
  });

  it('spreads slurry on the arable land in place of some fertiliser', () => {
    const state = converted();
    expect(slurrySaving(state)).toBe(0);
    const full = must(state, { kind: 'buyStock', stock: 'dairy', head: 110 });
    expect(slurrySaving(full)).toBeCloseTo(DAIRY.fertiliserSaving * (110 / DAIRY.capacity));
  });
});

describe('slurry rules', () => {
  it('a basic conversion risks enforcement in winter: a fine and the full store', () => {
    const hit = Array.from({ length: 200 }, (_, i) =>
      seasons(must(converted(i + 1, 'basic'), { kind: 'buyStock', stock: 'dairy', head: 60 }), 2),
    ).find((s) => newsThisTurn(s).includes('Environment Agency inspection'));
    expect(hit).toBeDefined();
    if (!hit) return;
    expect(hit.dairyUnit?.build).toBe('full');
    expect(ledger(hit)).toContainEqual({ label: 'Environment Agency fine', amount: -DAIRY.slurryFine });
  });

  it('a full conversion is never inspected', () => {
    const inspected = Array.from({ length: 100 }, (_, i) =>
      seasons(must(converted(i + 1, 'full'), { kind: 'buyStock', stock: 'dairy', head: 60 }), 2),
    ).some((s) => newsThisTurn(s).includes('Environment Agency inspection'));
    expect(inspected).toBe(false);
  });
});

describe('dairy disease and balance', () => {
  it('a TB breakdown culls dairy cows too', () => {
    const hit = Array.from({ length: 300 }, (_, i) =>
      endSeason(must(converted(i + 1), { kind: 'buyStock', stock: 'dairy', head: 100 })),
    ).find((s) => newsThisTurn(s).includes('TB breakdown in the herd'));
    expect(hit).toBeDefined();
    expect(hit?.stock.dairy).toBeLessThan(100);
  });

  it('a financed dairy conversion fails less often than an unfunded rotation', () => {
    const rate = (strategy: typeof dairy) =>
      Array.from({ length: 200 }, (_, i) => play(strategy, i + 1)).filter((s) => s.status === 'bankrupt')
        .length / 200;
    expect(rate(dairy)).toBeLessThan(rate(rotation));
  });
});
