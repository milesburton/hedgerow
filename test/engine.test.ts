import { describe, expect, it } from 'vitest';
import { CROPS, DELINKED_PAYMENTS, MONEY, SCHEMES, SUCCESSION } from '../src/sim/config.ts';
import {
  biodiversity,
  decide,
  endSeason,
  expectedYield,
  inheritanceTax,
  landValue,
  newGame,
  rotationFactor,
  soilFactor,
} from '../src/sim/engine.ts';
import { draws } from '../src/sim/rng.ts';
import { adapt, carryOn, DEMO, demoFarm, play, rotation } from '../src/sim/strategies.ts';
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

describe('random numbers', () => {
  it('repeat for the same seed', () => {
    expect(draws(42, 5).values).toEqual(draws(42, 5).values);
    expect(draws(42, 5).values).not.toEqual(draws(43, 5).values);
  });
});

describe('a new game', () => {
  it('starts in autumn 2024 on 200 ha with the policy news', () => {
    const state = newGame(1);
    expect(state.season).toBe('autumn');
    expect(state.year).toBe(2024);
    expect(state.fields.reduce((sum, f) => sum + f.hectares, 0)).toBe(200);
    expect(state.news.map((n) => n.title)).toContain('Budget: inheritance tax on farms');
  });

  it('plays out the same way for the same seed and decisions', () => {
    expect(play(rotation, 9)).toEqual(play(rotation, 9));
  });
});

describe('the calendar', () => {
  it('runs autumn, winter, spring, summer, with the year turning in winter', () => {
    const states = [1, 2, 3, 4].map((n) => seasons(newGame(1), n));
    expect(states.map((s) => `${s.season} ${s.year}`)).toEqual([
      'winter 2025',
      'spring 2025',
      'summer 2025',
      'autumn 2025',
    ]);
  });

  it('ends after 20 seasons, five harvests', () => {
    const state = play(adapt, 3);
    expect(state.status).toBe('finished');
    expect(state.turn).toBe(20);
  });
});

describe('planting', () => {
  it('refuses winter crops after autumn', () => {
    const spring = seasons(newGame(1), 2);
    const empty = spring.fields.find((f) => !f.drilled && f.owned);
    expect(empty).toBeDefined();
    const result = decide(spring, { kind: 'plant', fieldId: empty?.id ?? '', crop: 'winterWheat' });
    expect(result.ok).toBe(false);
  });

  it('charges drilling costs for winter crops in autumn', () => {
    const planted = must(newGame(1), { kind: 'plant', fieldId: 'top', crop: 'winterWheat' });
    const next = endSeason(planted);
    expect(field(next, 'top').drilled || field(next, 'top').crop === 'springBarley').toBe(true);
    expect(next.history.at(-1)?.ledger.some((l) => l.label.startsWith('Autumn drilling'))).toBe(true);
  });

  it('leaves unplanned fields fallow', () => {
    expect(endSeason(newGame(1)).fields.every((f) => f.crop === 'fallow')).toBe(true);
  });

  it('only allows new wildflower margins while SFI is open', () => {
    const closed = seasons(newGame(1), 2);
    expect(closed.sfiOpen).toBe(false);
    const result = decide(closed, { kind: 'plant', fieldId: 'brook', crop: 'wildflowerMargin' });
    expect(result.ok).toBe(false);
  });
});

describe('yields', () => {
  it('rise with soil health', () => {
    expect(soilFactor(80)).toBeGreaterThan(soilFactor(50));
    expect(soilFactor(50)).toBeCloseTo(1, 5);
  });

  it('punish wheat after a cereal and reward a break crop', () => {
    expect(rotationFactor('winterWheat', 'winterWheat')).toBeLessThan(1);
    expect(rotationFactor('winterWheat', 'fieldBeans')).toBeGreaterThan(1);
    expect(rotationFactor('fieldBeans', 'winterWheat')).toBe(1);
  });

  it('depend on the field’s soil and last crop', () => {
    const base = field(newGame(1), 'top');
    const afterBeans = { ...base, history: ['fieldBeans' as const] };
    expect(expectedYield(afterBeans, 'winterWheat')).toBeGreaterThan(expectedYield(base, 'winterWheat'));
  });
});

describe('soil', () => {
  it('improves under beans and declines under continuous wheat', () => {
    const wheat = play(carryOn, 11);
    const better = play(adapt, 11);
    const soilOf = (s: FarmState, id: string) => field(s, id).soil;
    expect(soilOf(wheat, 'church')).toBeLessThan(52);
    expect(soilOf(better, 'brook')).toBeGreaterThan(52);
    expect(CROPS.fieldBeans.soil).toBeGreaterThan(0);
  });
});

describe('payments', () => {
  it('pays the delinked payment each autumn, shrinking to nothing after 2027', () => {
    const paid = (state: FarmState) =>
      state.history
        .flatMap((r) => r.ledger)
        .filter((l) => l.label.startsWith('Delinked'))
        .map((l) => l.amount);
    expect(paid(play(adapt, 5))).toEqual([2024, 2025, 2026, 2027].map((y) => DELINKED_PAYMENTS[y]));
  });

  it('starts solar rent only after the lead time', () => {
    const leased = must(newGame(1), { kind: 'solarLease', fieldId: 'windmill' });
    const rentTurns = seasons(leased, 8).history.filter((r) =>
      r.ledger.some((l) => l.label === 'Solar lease rent'),
    );
    expect(rentTurns[0]?.turn).toBe(SCHEMES.solarLeadSeasons + 1);
  });

  it('caps solar at the grid connection', () => {
    const first = must(newGame(1), { kind: 'solarLease', fieldId: 'top' });
    expect(decide(first, { kind: 'solarLease', fieldId: 'church' }).ok).toBe(false);
  });
});

describe('money', () => {
  it('lends up to the limit and charges interest', () => {
    expect(decide(newGame(1), { kind: 'borrow', amount: MONEY.loanLimit + 1 }).ok).toBe(false);
    const borrowed = must(newGame(1), { kind: 'borrow', amount: 100_000 });
    const after = endSeason(borrowed);
    expect(after.history.at(-1)?.ledger.find((l) => l.label === 'Loan interest')?.amount).toBe(
      -Math.round((100_000 * MONEY.loanRate) / 4),
    );
  });

  it('pays the land value, less fees, when a field is sold', () => {
    const before = newGame(1);
    const sold = must(before, { kind: 'sellField', fieldId: 'hollow' });
    expect(sold.cash - before.cash).toBeCloseTo(15 * MONEY.landValuePerHa * (1 - MONEY.landSaleFees));
    expect(landValue(sold)).toBe(185 * MONEY.landValuePerHa);
  });

  it('ends the game when the overdraft limit is breached', () => {
    const broke = { ...newGame(1), cash: -MONEY.overdraftLimit - 1 };
    expect(endSeason(broke).status).toBe('bankrupt');
  });
});

describe('inheritance tax', () => {
  it('taxes the value above the relief cap at the effective rate', () => {
    const state = newGame(1);
    expect(inheritanceTax(state)).toBeCloseTo(
      (landValue(state) - SUCCESSION.reliefCap) * SUCCESSION.rateAboveCap,
    );
  });

  it('is cut by the planning share, not removed', () => {
    const planned = must(newGame(1), { kind: 'planSuccession' });
    const unplanned = inheritanceTax(newGame(1));
    expect(unplanned).toBeGreaterThan(0);
    expect(inheritanceTax(planned)).toBeCloseTo(unplanned * (1 - SUCCESSION.planningReduction));
  });

  it('cannot fall due before the rules change', () => {
    const early = seasons({ ...newGame(1) }, SUCCESSION.firstTurn);
    expect(early.successionDone).toBe(false);
  });
});

describe('balance', () => {
  const rate = (strategy: typeof carryOn) =>
    Array.from({ length: 200 }, (_, i) => play(strategy, i + 1)).filter((s) => s.status === 'bankrupt')
      .length / 200;

  it('makes carrying on as before a losing game', () => {
    expect(rate(carryOn)).toBeGreaterThan(0.5);
  });

  it('lets a farm that adapts usually survive', () => {
    expect(rate(adapt)).toBeLessThan(0.1);
    expect(rate(rotation)).toBeLessThan(rate(carryOn));
  });

  it('scores nature higher on an adapted farm', () => {
    expect(biodiversity(play(adapt, 2))).toBeGreaterThan(biodiversity(play(carryOn, 2)));
  });
});

describe('wildflower margins', () => {
  it('carry on from year to year without new seed, and can be returned to cropping', () => {
    const sown = must(newGame(1), { kind: 'plant', fieldId: 'brook', crop: 'wildflowerMargin' });
    const nextAutumn = seasons(sown, 4);
    const brook = field(nextAutumn, 'brook');
    expect(brook.crop).toBe('wildflowerMargin');
    expect(brook.drilled).toBe(true);
    const yearTwo = seasons(nextAutumn, 4).history.slice(-4);
    expect(yearTwo.every((r) => r.ledger.some((l) => l.label === 'SFI wildflower margins'))).toBe(true);
    expect(yearTwo.some((r) => r.ledger.some((l) => l.label === 'Spring drilling'))).toBe(false);
    const back = must(nextAutumn, { kind: 'plant', fieldId: 'brook', crop: 'winterWheat' });
    expect(field(back, 'brook').drilled).toBe(false);
  });
});

describe('the demo farm', () => {
  it('is the same every time, in summer, still farming, with crops, margins, solar and sheep on a ley', () => {
    const demo = demoFarm();
    expect(demo).toEqual(demoFarm());
    expect(demo.turn).toBe(DEMO.seasons);
    expect(demo.season).toBe('summer');
    expect(demo.status).toBe('playing');
    const crops = new Set(demo.fields.map((f) => f.crop));
    expect(crops.has('wildflowerMargin')).toBe(true);
    expect(crops.has('solar')).toBe(true);
    expect(crops.has('grassLey')).toBe(true);
    expect(demo.stock.ewes).toBeGreaterThan(0);
    expect([...crops].some((c) => c !== null && CROPS[c].commodity !== null)).toBe(true);
  });
});
