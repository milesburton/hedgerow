---
title: Numbers and sources
description: Where the game's figures come from.
---

All figures are rounded game values. They sit inside published UK ranges for 2024-25, but they are not
quotes or forecasts. They all live in `src/sim/config.ts`.

| Figure | Game value | Basis |
|---|---|---|
| Wheat yield | 8.0 t/ha on average soil | UK five-year average is about 8 t/ha (Defra cereal and oilseed production statistics) |
| Barley, rape, beans | 7.2 / 5.8, 3.3, 3.9 t/ha | Defra and AHDB averages |
| Base prices | Wheat £185/t, barley £165/t, rape £400/t, beans £230/t | AHDB market prices, 2024-25 |
| Variable costs | Wheat about £625/ha | Within the range in the John Nix *Farm Management Pocketbook* and AHDB cost surveys |
| Fixed costs | £450/ha a year | Machinery, labour and overheads for a 200 ha arable farm (Farm Business Survey) |
| Delinked payments | £22k → £3k, 2024-27 | Defra's published reductions applied to a farm of this size |
| SFI margin | £700/ha a year | Close to the SFI 2023 flower-rich margin rate |
| Solar rent | £2,000/ha a year | Typical published solar lease rents in England |
| Land value | £24,000/ha | Around the English arable average (Savills, Knight Frank farmland indices) |
| Inheritance tax | £2.5m allowance, 20% above it, 10 years | GOV.UK: agricultural and business property relief reform |
| Interest | 7.5% loan, 9.5% overdraft | Bank base rate plus typical agricultural margins |
| Fertiliser spike | +60% index | Ammonium nitrate roughly tripled in 2022; the game's shock is milder and decays |
| Stocking | 8 ewes or 1.6 suckler cows per ha of ley | Typical lowland grazing rates |
| Lamb price | £135 a head | Finished lamb prices, 2024-25, which were close to records (AHDB) |
| Weaned calf | £1,250 a head | Store cattle prices, 2025 (AHDB, auction reports) |
| Ewe and cow costs | £90 and £600 a head a year | Within AHDB and Farm Business Survey ranges once replacements and labour are included |
| Breeding stock | Ewes £210 / £150, cows £2,100 / £1,600 (buy / sell) | Breeding sale reports, 2025 |
| Lambs and calves reared | 1.5 per ewe, 0.9 per cow | Typical lowland figures |
| Milk price | 40p a litre (standard) | UK farmgate milk prices, 2024-25 (AHDB) |
| Milk yield | 8,500 litres a cow a year | Around the UK average |
| Dairy cow costs | £2,600 a year plus 2.2 t of concentrates | AHDB cost of production surveys, before overheads and finance |
| Dairy cows | £2,000 to buy, £1,300 to sell | Dairy sale reports, 2025 |
| Dairy conversion | £150k full, £100k basic, for 120 cows | A conversion of existing buildings; a new-build unit costs many times more |

## Event chances

Each season the weather for that season is rolled:

| Event | Chance |
|---|---|
| Wet autumn | 22% |
| Flea beetle | 30% |
| Flood | 18% |
| Dry spring | 20% |
| Drought | 15% |
| Wet harvest | 15% |
| Bluetongue (with stock, summer) | 18% |
| TB breakdown (with cattle, autumn) | 12% |
| Slurry enforcement (basic conversion, winter) | 25% |

Market shocks are rolled separately:

| Shock | Chance |
|---|---|
| Fertiliser spike | 8% |
| Fuel spike | 6% |
| Grain slump | 10% |
| Grain rally | 10% |
| Lamb slump | 6% |
| Beef rally | 8% |
| Milk price cut | 8% |
| Milk price rise | 5% |

These are tuned for play, not measured.
