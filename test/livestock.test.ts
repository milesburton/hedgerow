import { describe, expect, it } from 'vitest';
import { GRAZING, LIVESTOCK, LIVESTOCK_EFFECT, YIELD } from '../src/sim/config.ts';
import {
  decide,
  endSeason,
  grazingHa,
  netWorth,
  newGame,
  rotationFactor,
  stockRoom,
} from '../src/sim/engine.ts';
import { mixed, play, rotation } from '../src/sim/strategies.ts';
import type { Decision, FarmState, Field } from '../src/sim/types.ts';

const must = (state: FarmState, decision: Decision): FarmState => {
  const result = decide(state, decision);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
};

const field = (state: FarmState, id: string): Field => {
  const found = state.fields.find((f) => f.id === id);
  if (!found) throw new Error(`no field ${id}`);
  return found;
};

const seasons = (state: FarmState, n: number): FarmState =>
  Array.from({ length: n }).reduce<FarmState>((s) => endSeason(s), state);

const ledger = (state: FarmState) => state.history.at(-1)?.ledger ?? [];
const newsThisTurn = (state: FarmState) =>
  state.news.filter((n) => n.turn === state.turn).map((n) => n.title);

/** Autumn 2025, with an established 18 ha ley on Brook Meadow. */
const withLey = (seed = 1): FarmState =>
  seasons(must(newGame(seed), { kind: 'plant', fieldId: 'brook', crop: 'grassLey' }), 4);

describe('grass leys', () => {
  it('carry stock once established, and stay down from year to year', () => {
    const planned = must(newGame(1), { kind: 'plant', fieldId: 'brook', crop: 'grassLey' });
    expect(grazingHa(planned)).toBe(0);
    const state = withLey();
    expect(field(state, 'brook')).toMatchObject({ crop: 'grassLey', drilled: true });
    expect(grazingHa(state)).toBe(18);
    expect(stockRoom(state, 'ewes')).toBe(18 * LIVESTOCK.ewes.perHa);
    expect(stockRoom(state, 'cows')).toBe(Math.floor(18 * LIVESTOCK.cows.perHa));
    expect(field(seasons(state, 4), 'brook')).toMatchObject({ crop: 'grassLey', drilled: true });
  });

  it('give the next cereal a lift', () => {
    expect(rotationFactor('winterWheat', 'grassLey')).toBe(YIELD.afterLey);
    expect(rotationFactor('fieldBeans', 'grassLey')).toBe(1);
  });
});

describe('buying and selling stock', () => {
  it('needs established grass', () => {
    expect(decide(newGame(1), { kind: 'buyStock', stock: 'ewes', head: 50 }).ok).toBe(false);
  });

  it('only buys what the grass will carry, at the autumn sales', () => {
    const state = withLey();
    const room = stockRoom(state, 'ewes');
    expect(decide(state, { kind: 'buyStock', stock: 'ewes', head: room + 1 }).ok).toBe(false);
    const bought = must(state, { kind: 'buyStock', stock: 'ewes', head: room });
    expect(bought.stock.ewes).toBe(room);
    expect(bought.cash).toBe(state.cash - room * LIVESTOCK.ewes.buyPrice);
    const winter = endSeason(bought);
    expect(decide(winter, { kind: 'buyStock', stock: 'ewes', head: 1 }).ok).toBe(false);
  });

  it('sells breeding stock at any time, and counts them in net worth', () => {
    const bought = must(withLey(), { kind: 'buyStock', stock: 'cows', head: 20 });
    expect(netWorth(bought)).toBe(
      netWorth(withLey()) - 20 * (LIVESTOCK.cows.buyPrice - LIVESTOCK.cows.sellPrice),
    );
    const sold = must(endSeason(bought), { kind: 'sellStock', stock: 'cows', head: 5 });
    expect(sold.stock.cows).toBe(bought.stock.cows - 5);
  });
});

describe('the livestock year', () => {
  const herd = (seed: number) => {
    const ewes = must(withLey(seed), { kind: 'buyStock', stock: 'ewes', head: 80 });
    return must(ewes, { kind: 'buyStock', stock: 'cows', head: 12 });
  };

  it('charges feed, vet and bedding every season', () => {
    const next = endSeason(herd(1));
    const upkeep = (80 * LIVESTOCK.ewes.costPerYear + 12 * LIVESTOCK.cows.costPerYear) / 4;
    expect(ledger(next)).toContainEqual({
      label: 'Livestock: feed, vet, bedding',
      amount: -Math.round(upkeep),
    });
  });

  it('sells lambs the next summer and calves the next autumn, never from stock bought that season', () => {
    const autumn = endSeason(herd(1));
    expect(ledger(autumn).some((l) => l.label.endsWith('calves'))).toBe(false);
    const summer = seasons(autumn, 3);
    const lambs = ledger(summer).find((l) => l.label.endsWith('lambs'));
    const expected = Math.round(80 * LIVESTOCK.ewes.offspring);
    expect(Number(lambs?.label.match(/\d+/)?.[0])).toBeGreaterThanOrEqual(Math.floor(expected * 0.96));
    const nextAutumn = endSeason(summer);
    expect(ledger(nextAutumn).some((l) => /^Sold \d+ calves$/.test(l.label))).toBe(true);
  });

  it('buys in feed when the stock outgrow the grass', () => {
    const full = must(withLey(), { kind: 'buyStock', stock: 'ewes', head: 144 });
    const ploughed = must(full, { kind: 'plant', fieldId: 'brook', crop: 'winterWheat' });
    const next = endSeason(ploughed);
    expect(ledger(next)).toContainEqual({
      label: 'Bought-in feed: not enough grass',
      amount: -Math.round(18 * GRAZING.shortfallPerHa),
    });
  });
});

describe('livestock disease', () => {
  it('bluetongue kills a few animals', () => {
    const hit = Array.from({ length: 300 }, (_, i) => {
      const summer = seasons(must(withLey(i + 1), { kind: 'buyStock', stock: 'ewes', head: 144 }), 3);
      return { before: summer.stock.ewes, after: endSeason(summer) };
    }).find(({ after }) => newsThisTurn(after).includes('Bluetongue on the farm'));
    expect(hit).toBeDefined();
    if (!hit) return;
    expect(hit.after.stock.ewes).toBe(Math.round(hit.before * (1 - LIVESTOCK_EFFECT.bluetongueLoss.ewes)));
  });

  it('a TB breakdown culls cows, pays compensation and stops buying cattle at the next autumn sales', () => {
    const hit = Array.from({ length: 300 }, (_, i) =>
      endSeason(must(withLey(i + 1), { kind: 'buyStock', stock: 'cows', head: 28 })),
    ).find((s) => newsThisTurn(s).includes('TB breakdown in the herd'));
    expect(hit).toBeDefined();
    if (!hit) return;
    expect(hit.stock.cows).toBeLessThan(28);
    expect(ledger(hit).some((l) => l.label.startsWith('TB compensation') && l.amount > 0)).toBe(true);
    const sold = must(hit, { kind: 'sellStock', stock: 'cows', head: hit.stock.cows });
    const nextAutumn = seasons(sold, 3);
    expect(nextAutumn.season).toBe('autumn');
    const retry = decide(nextAutumn, { kind: 'buyStock', stock: 'cows', head: 1 });
    expect(retry.ok ? '' : retry.reason).toMatch(/TB/);
  });
});

describe('livestock balance', () => {
  const rate = (strategy: typeof mixed) =>
    Array.from({ length: 200 }, (_, i) => play(strategy, i + 1)).filter((s) => s.status === 'bankrupt')
      .length / 200;

  it('a mixed farm with sheep, financed with a loan, fails less often than an unfunded rotation', () => {
    expect(rate(mixed)).toBeLessThan(rate(rotation));
  });
});
