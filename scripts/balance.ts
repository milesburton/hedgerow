import { averageSoil, biodiversity, netWorth } from '../src/sim/engine.ts';
import { adapt, carryOn, dairy, mixed, play, rotation, type Strategy } from '../src/sim/strategies.ts';

const SEEDS = 500;
const strategies: Record<string, Strategy> = { carryOn, rotation, mixed, dairy, adapt };

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

for (const [name, strategy] of Object.entries(strategies)) {
  const results = Array.from({ length: SEEDS }, (_, i) => play(strategy, i + 1));
  const bankrupt = results.filter((s) => s.status === 'bankrupt').length;
  const cash = results.map((s) => s.cash);
  const worth = results.map((s) => netWorth(s));
  console.log(
    `${name.padEnd(9)} bankrupt ${((100 * bankrupt) / SEEDS).toFixed(0).padStart(3)}%` +
      `  median cash £${Math.round(median(cash)).toLocaleString('en-GB').padStart(9)}` +
      `  median worth £${Math.round(median(worth) / 1000).toLocaleString('en-GB')}k` +
      `  soil ${median(results.map(averageSoil)).toFixed(0)}` +
      `  nature ${median(results.map(biodiversity))}` +
      `  passed on ${results.filter((s) => s.successionDone).length}`,
  );
}

const when = (strategy: Strategy) =>
  Array.from({ length: SEEDS }, (_, i) => play(strategy, i + 1))
    .filter((s) => s.status === 'bankrupt')
    .map((s) => s.turn);
for (const [name, strategy] of Object.entries(strategies)) {
  const turns = when(strategy);
  const counts = new Map<number, number>();
  for (const t of turns) counts.set(t, (counts.get(t) ?? 0) + 1);
  console.log(
    `${name.padEnd(9)} bankrupt by turn: ${[...counts]
      .sort((a, b) => a[0] - b[0])
      .map(([t, n]) => `${t}:${n}`)
      .join(' ')}`,
  );
}
