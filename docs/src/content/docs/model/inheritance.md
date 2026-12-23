---
title: Inheritance tax
description: How the game models succession and the farm relief cap.
---

From spring 2026 (turn 6) the farm can pass to the next generation. The chance is 3.5% each season;
the game doesn't say why.

When the farm passes on:

1. The value of owned land above the relief allowance is taxed at an effective 20% (half relief on the 40% rate).
2. The bill is paid in equal yearly instalments over ten years, so within the game you pay at most a few of them.
3. If you paid for succession planning, the bill is halved.

Planning stands in for partnerships, lifetime gifts and other arrangements. It is a deliberate
simplification; real planning depends on the family's circumstances.

## The allowance

| | Allowance |
|---|---|
| October 2024 Budget | £1m |
| Raised in December 2025, before the April 2026 start | £2.5m per person |

The game uses £2.5m and treats the farm as passing from one person. A couple could pass on more.

The starting farm owns 200 ha at £24,000/ha, about £4.8m. That leaves roughly £2.3m above the
allowance:

| | Tax | Yearly instalment |
|---|---|---|
| Without planning | About £460k | About £46k |
| With planning | About £230k | About £23k |

Policy can change again. The allowance is `SUCCESSION.reliefCap` in `src/sim/config.ts`; check
GOV.UK for the current figure.
