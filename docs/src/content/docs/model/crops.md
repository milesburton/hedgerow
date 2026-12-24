---
title: Crops, soil and yield
description: How the game turns a crop choice into tonnes and soil health.
---

## Crops

| Crop | Sown | Yield (t/ha) | Notes |
|---|---|---|---|
| Winter wheat | Autumn | 8.0 | The money crop, and the hardest on the soil |
| Winter barley | Autumn | 7.2 | Cheaper to grow, lower price |
| Oilseed rape | Autumn | 3.3 | A break crop with a high price; flea beetle risk |
| Spring barley | Spring | 5.8 | The fallback after a wet autumn |
| Field beans | Spring | 3.9 | A break crop that fixes nitrogen and builds soil |
| Wildflower margin | Spring | n/a | Pays the SFI rate per hectare; best for nature |
| Grass ley | Spring | n/a | Grazing for sheep and cattle; stays down until ploughed (see [Livestock](../livestock/)) |
| Fallow | n/a | n/a | Rests the soil and costs almost nothing |
| Solar | n/a | n/a | Leased; rent after a lead time |

## Yield

The expected yield for a field is the crop's base yield multiplied by three factors:

- **Soil**: 0.75 at soil 0, rising in a straight line to 1.25 at soil 100.
- **Rotation**:
  - wheat straight after a cereal is ×0.85 (blackgrass and take-all);
  - any cereal after a break crop is ×1.06;
  - any cereal after a grass ley is ×1.12.
- **The season's weather**: see [Real-world pressures](../pressures/).

## Soil health

Each field starts at about 52 out of 100. After every crop year it changes by the crop's soil value:

- wheat −2;
- beans +4;
- a margin +4;
- a grass ley +4.

A cereal straight after a cereal loses another 2, and a flood takes 3. So soil runs down slowly under
continuous wheat, and the yield falls with it.

## Nature score

The nature score is a weighted area:

- margins count most, then grass leys, then fallow, then beans and rape;
- solar and spring barley count a little;
- winter cereals count nothing.

It doesn't affect money directly. It is there so the end screen shows what the farm did to the land
as well as to the bank balance.
