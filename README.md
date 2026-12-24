# Hedgerow

An original farm management sim about the pressures on British farming. Keep a 200 hectare arable
family farm in lowland England going from autumn 2024 to summer 2029, through:

- the end of farm payments;
- the Sustainable Farming Incentive closing;
- inheritance tax on farms;
- fertiliser shocks, floods and drought.

**Play:** https://milesburton.com/hedgerow/ · **Docs:** https://milesburton.com/hedgerow/docs/

Choose crops field by field, manage rotation and soil, graze sheep and suckler cattle on grass leys, convert to dairy,
sell forward, borrow, join environmental
schemes, lease land for solar, open a farm shop and plan for succession. Each event names the real
event it is based on. Figures are rounded and sourced; anything after 2026 is marked as an assumption.

## Quick start

```sh
npm install
npm run dev        # the game
npm run check      # lint, type check, tests
npm run balance    # 500 seeded games with three scripted strategies
npm --prefix docs install && npm --prefix docs run dev   # the docs
```

`#seed=1234` in the URL replays the same five years of weather and prices.

## Docs

The Starlight site in `docs/` covers how to play, the model (crops, soil, money, inheritance tax), the
real-world pressures behind each event, every number and its source, the architecture and the
roadmap.

## Licence

[MIT](LICENSE).
