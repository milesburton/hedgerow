import {
  CROPS,
  DAIRY,
  DELINKED_PAYMENTS,
  FARM_SHOP,
  GRAZING,
  LIVESTOCK,
  LIVESTOCK_EFFECT,
  LIVESTOCK_EVENTS,
  MARKET,
  MONEY,
  SCHEMES,
  SHOCK_EFFECT,
  SHOCKS,
  SLURRY_EVENT,
  START,
  STOCK_BUYING_SEASON,
  SUCCESSION,
  TIMELINE,
  WEATHER,
  WEATHER_EFFECT,
  YIELD,
} from './config.ts';
import { startingFields } from './farm.ts';
import { draws, nextRandom } from './rng.ts';
import type {
  Commodity,
  Crop,
  DairyBuild,
  Decision,
  DecisionResult,
  FarmState,
  Field,
  Ledger,
  Livestock,
  MilkContract,
  NewsItem,
  Prices,
  Season,
} from './types.ts';

const SEASONS: readonly Season[] = ['autumn', 'winter', 'spring', 'summer'];
const STOCK: readonly Livestock[] = ['ewes', 'cows', 'dairy'];

export function newGame(seed: number): FarmState {
  const base: FarmState = {
    seed,
    rng: seed | 0,
    turn: 0,
    year: START.year,
    season: START.season,
    cash: START.cash,
    loan: 0,
    fields: startingFields(),
    stock: { ewes: 0, cows: 0, dairy: 0 },
    bred: { ewes: 0, cows: 0, dairy: 0 },
    tbUntil: 0,
    dairyUnit: null,
    milkContract: 'standard',
    prices: { ...MARKET.base, ...MARKET.stockBase, milk: MARKET.milkBase, fertiliserIndex: 1, fuelIndex: 1 },
    forwardShare: 0,
    forwardPrices: null,
    sfiOpen: true,
    farmShop: false,
    successionPlanned: false,
    successionDone: false,
    taxInstalment: 0,
    taxYearsLeft: 0,
    news: [],
    history: [],
    status: 'playing',
  };
  return { ...base, news: timelineNews(0), history: [record(base, [])] };
}

// ---------------------------------------------------------------- measures

export const totalHectares = (state: FarmState): number =>
  state.fields.filter((f) => f.owned).reduce((sum, f) => sum + f.hectares, 0);

export const landValue = (state: FarmState): number => totalHectares(state) * MONEY.landValuePerHa;

/** What the breeding stock would fetch if sold today. */
export const stockValue = (state: FarmState): number =>
  STOCK.reduce((sum, kind) => sum + state.stock[kind] * LIVESTOCK[kind].sellPrice, 0);

export const netWorth = (state: FarmState): number =>
  state.cash - state.loan + landValue(state) + stockValue(state);

/** Hectares of established grass ley the stock can graze. */
export const grazingHa = (state: FarmState): number =>
  state.fields
    .filter((f) => f.owned && f.crop === 'grassLey' && f.drilled)
    .reduce((sum, f) => sum + f.hectares, 0);

/** Hectares of grass the current stock need. */
export const grazingNeedHa = (state: FarmState): number =>
  STOCK.reduce((sum, kind) => sum + state.stock[kind] / LIVESTOCK[kind].perHa, 0);

/** How many more head of a kind the spare grass will carry. */
export const stockRoom = (state: FarmState, kind: Livestock): number =>
  Math.max(0, Math.floor((grazingHa(state) - grazingNeedHa(state)) * LIVESTOCK[kind].perHa + 1e-9));

export function averageSoil(state: FarmState): number {
  const owned = state.fields.filter((f) => f.owned);
  const ha = owned.reduce((sum, f) => sum + f.hectares, 0);
  return ha === 0 ? 0 : owned.reduce((sum, f) => sum + f.soil * f.hectares, 0) / ha;
}

/** 0 to 100: a hedgerow baseline plus the land given over to nature. */
export function biodiversity(state: FarmState): number {
  const owned = state.fields.filter((f) => f.owned);
  const ha = owned.reduce((sum, f) => sum + f.hectares, 0);
  if (ha === 0) return 0;
  const weighted = owned.reduce(
    (sum, f) => sum + CROPS[f.crop ?? f.history[0] ?? 'fallow'].nature * f.hectares,
    0,
  );
  return Math.min(100, Math.round(20 + (100 * weighted) / ha / 1.5));
}

/** Pounds per hectare to grow a crop. `fertiliserShare` below 1 when slurry replaces some fertiliser. */
export function variableCostPerHa(crop: Crop, prices: Prices, fertiliserShare = 1): number {
  const spec = CROPS[crop];
  return (
    spec.seed +
    spec.sprays +
    spec.fertiliser * prices.fertiliserIndex * fertiliserShare +
    spec.operations * prices.fuelIndex
  );
}

/** What the bank will lend: working capital, plus capital lending for a dairy conversion. */
export const loanLimit = (state: FarmState): number =>
  MONEY.loanLimit + (state.dairyUnit === null ? 0 : DAIRY.capitalLoan);

export const dairyReady = (state: FarmState): boolean =>
  state.dairyUnit !== null && state.turn >= state.dairyUnit.readyFrom;

/** Share of arable fertiliser that the dairy herd's slurry replaces. */
export const slurrySaving = (state: FarmState): number =>
  dairyReady(state) ? DAIRY.fertiliserSaving * Math.min(1, state.stock.dairy / DAIRY.capacity) : 0;

/** Pounds per litre the farm is paid under its contract. */
export function milkPrice(state: FarmState): number {
  if (state.milkContract === 'standard') return state.prices.milk;
  const feedChange =
    (DAIRY.concentrateTonnes * (state.prices.barley - MARKET.base.barley)) / DAIRY.litresPerYear;
  return DAIRY.aligned.base + feedChange;
}

/** Dairy cost per cow per year at today's barley price and the current contract. */
export const dairyCostPerCow = (state: FarmState): number =>
  DAIRY.costPerCowYear +
  DAIRY.concentrateTonnes * state.prices.barley +
  (state.milkContract === 'aligned' ? DAIRY.aligned.extraCostPerCow : 0);

export function rotationFactor(crop: Crop, previous: Crop | undefined): number {
  if (!CROPS[crop].cereal || previous === undefined) return 1;
  if (previous === 'grassLey') return YIELD.afterLey;
  if (CROPS[previous].cereal) return crop === 'winterWheat' ? YIELD.secondCereal : 1;
  return YIELD.afterBreak;
}

export function soilFactor(soil: number): number {
  return YIELD.soilMin + ((YIELD.soilMax - YIELD.soilMin) * Math.max(0, Math.min(100, soil))) / 100;
}

/** Expected tonnes per hectare for a field, before this year's weather. */
export function expectedYield(field: Field, crop: Crop): number {
  return CROPS[crop].yield * soilFactor(field.soil) * rotationFactor(crop, field.history[0]);
}

export function seasonLabel(state: Pick<FarmState, 'season' | 'year'>): string {
  return `${state.season[0]?.toUpperCase()}${state.season.slice(1)} ${state.year}`;
}

// ---------------------------------------------------------------- decisions

export function canPlant(state: FarmState, field: Field, crop: Crop): string | null {
  if (!field.owned) return 'The field has been sold.';
  if (field.crop === 'solar') return 'The field is leased for solar.';
  if (field.drilled && field.crop !== null && !CROPS[field.crop].perennial)
    return 'This year’s crop is already in the ground.';
  const spec = CROPS[crop];
  if (state.season === 'summer') return 'Harvest is under way: plan next year’s crops in autumn.';
  if (state.season !== 'autumn' && spec.sown === 'autumn') return 'Too late to sow a winter crop.';
  const continuing = field.history[0] === 'wildflowerMargin';
  if (crop === 'wildflowerMargin' && !state.sfiOpen && !continuing) {
    return 'SFI is closed to new applications, so no new margins can start.';
  }
  return null;
}

export function decide(state: FarmState, decision: Decision): DecisionResult {
  if (state.status !== 'playing') return fail('The game is over.');
  switch (decision.kind) {
    case 'plant':
      return plant(state, decision.fieldId, decision.crop);
    case 'forwardSell':
      return forwardSell(state, decision.share);
    case 'borrow':
      return borrow(state, decision.amount);
    case 'repay':
      return repay(state, decision.amount);
    case 'solarLease':
      return solarLease(state, decision.fieldId);
    case 'sellField':
      return sellField(state, decision.fieldId);
    case 'buyStock':
      return buyStock(state, decision.stock, decision.head);
    case 'sellStock':
      return sellStock(state, decision.stock, decision.head);
    case 'buildDairy':
      return buildDairy(state, decision.build);
    case 'milkContract':
      return chooseContract(state, decision.contract);
    case 'openFarmShop':
      return openFarmShop(state);
    case 'planSuccession':
      return planSuccession(state);
  }
}

const fail = (reason: string): DecisionResult => ({ ok: false, reason });
const ok = (state: FarmState): DecisionResult => ({ ok: true, state });

function updateField(state: FarmState, id: string, change: (f: Field) => Field): FarmState {
  return { ...state, fields: state.fields.map((f) => (f.id === id ? change(f) : f)) };
}

function plant(state: FarmState, fieldId: string, crop: Crop): DecisionResult {
  const field = state.fields.find((f) => f.id === fieldId);
  if (!field) return fail('No such field.');
  const problem = canPlant(state, field, crop);
  const keeps = CROPS[crop].perennial && field.crop === crop;
  return problem
    ? fail(problem)
    : ok(updateField(state, fieldId, (f) => ({ ...f, crop, drilled: keeps ? f.drilled : false })));
}

function forwardSell(state: FarmState, share: number): DecisionResult {
  if (state.season === 'summer') return fail('Harvest is under way: sell forward before summer.');
  if (share < 0 || share > 0.5) return fail('You can sell forward up to half the expected harvest.');
  return ok({ ...state, forwardShare: share, forwardPrices: share > 0 ? state.prices : null });
}

function borrow(state: FarmState, amount: number): DecisionResult {
  if (amount <= 0) return fail('Borrow a positive amount.');
  if (state.loan + amount > loanLimit(state))
    return fail(`The bank will lend up to £${loanLimit(state).toLocaleString('en-GB')}.`);
  return ok({ ...state, loan: state.loan + amount, cash: state.cash + amount });
}

function repay(state: FarmState, amount: number): DecisionResult {
  const payment = Math.min(amount, state.loan);
  if (payment <= 0) return fail('There is no loan to repay.');
  if (state.cash - payment < -MONEY.overdraftLimit)
    return fail('That would take you past your overdraft limit.');
  return ok({ ...state, loan: state.loan - payment, cash: state.cash - payment });
}

function solarLease(state: FarmState, fieldId: string): DecisionResult {
  const field = state.fields.find((f) => f.id === fieldId);
  if (!field?.owned) return fail('No such field.');
  if (field.crop === 'solar') return fail('Already leased for solar.');
  if (field.drilled) return fail('Wait until the crop is harvested.');
  const solarHa = state.fields.filter((f) => f.crop === 'solar').reduce((sum, f) => sum + f.hectares, 0);
  if (solarHa + field.hectares > SCHEMES.solarMaxHa) {
    return fail(`The grid connection only allows ${SCHEMES.solarMaxHa} ha of solar.`);
  }
  return ok(
    updateField(state, fieldId, (f) => ({
      ...f,
      crop: 'solar',
      solarFrom: state.turn + SCHEMES.solarLeadSeasons,
    })),
  );
}

function sellField(state: FarmState, fieldId: string): DecisionResult {
  const field = state.fields.find((f) => f.id === fieldId);
  if (!field?.owned) return fail('No such field.');
  if (field.drilled) return fail('Sell after harvest, not with a crop in the ground.');
  if (field.crop === 'solar') return fail('The field is under a solar lease.');
  const proceeds = field.hectares * MONEY.landValuePerHa * (1 - MONEY.landSaleFees);
  const sold = updateField(state, fieldId, (f) => ({ ...f, owned: false, crop: null }));
  return ok({ ...sold, cash: sold.cash + proceeds });
}

function buyStock(state: FarmState, kind: Livestock, head: number): DecisionResult {
  const spec = LIVESTOCK[kind];
  if (!Number.isInteger(head) || head <= 0) return fail('Buy a whole number of animals.');
  if (!spec.buyAnySeason && state.season !== STOCK_BUYING_SEASON)
    return fail('Breeding stock are bought at the autumn sales.');
  if (kind !== 'ewes' && state.turn < state.tbUntil)
    return fail('TB restrictions: no cattle can come onto the farm.');
  if (kind === 'dairy') {
    if (state.dairyUnit === null) return fail('Convert the buildings to a dairy unit first.');
    if (!dairyReady(state)) return fail('The dairy unit is still being built.');
    const space = DAIRY.capacity - state.stock.dairy;
    if (head > space) return fail(`The dairy unit has room for ${space} more cows.`);
  }
  const room = stockRoom(state, kind);
  if (head > room) {
    return fail(
      room === 0
        ? 'No spare grass. Sow a grass ley first: it carries stock once established.'
        : `The grass will only carry ${room} more ${room === 1 ? spec.unit : `${spec.unit}s`}.`,
    );
  }
  return ok({
    ...state,
    stock: { ...state.stock, [kind]: state.stock[kind] + head },
    cash: state.cash - head * spec.buyPrice,
  });
}

function sellStock(state: FarmState, kind: Livestock, head: number): DecisionResult {
  const sold = Math.min(head, state.stock[kind]);
  if (sold <= 0) return fail(`There are no ${LIVESTOCK[kind].unit}s to sell.`);
  return ok({
    ...state,
    stock: { ...state.stock, [kind]: state.stock[kind] - sold },
    cash: state.cash + sold * LIVESTOCK[kind].sellPrice,
  });
}

function buildDairy(state: FarmState, build: DairyBuild): DecisionResult {
  if (state.dairyUnit !== null) return fail('The buildings are already converted for dairy.');
  return ok({
    ...state,
    dairyUnit: { build, readyFrom: state.turn + DAIRY.leadSeasons },
    cash: state.cash - DAIRY.builds[build].cost,
  });
}

function chooseContract(state: FarmState, contract: MilkContract): DecisionResult {
  if (state.dairyUnit === null) return fail('There is no dairy to sell milk from.');
  if (state.season !== 'autumn') return fail('Milk contracts change at the autumn review.');
  return ok({ ...state, milkContract: contract });
}

function openFarmShop(state: FarmState): DecisionResult {
  if (state.farmShop) return fail('The farm shop is already open.');
  return ok({ ...state, farmShop: true, cash: state.cash - FARM_SHOP.setupCost });
}

function planSuccession(state: FarmState): DecisionResult {
  if (state.successionPlanned) return fail('Succession is already planned.');
  if (state.successionDone) return fail('The farm has already passed on.');
  return ok({ ...state, successionPlanned: true, cash: state.cash - SUCCESSION.planningCost });
}

// ---------------------------------------------------------------- the season

interface Step {
  readonly state: FarmState;
  readonly ledger: readonly Ledger[];
  readonly news: readonly NewsItem[];
}

type Phase = (step: Step) => Step;

const pay = (step: Step, label: string, amount: number): Step =>
  amount === 0
    ? step
    : {
        ...step,
        state: { ...step.state, cash: step.state.cash + amount },
        ledger: [...step.ledger, { label, amount }],
      };

const tell = (step: Step, item: Omit<NewsItem, 'turn'>): Step => ({
  ...step,
  news: [...step.news, { ...item, turn: step.state.turn + 1 }],
});

function roll(step: Step): { value: number; step: Step } {
  const r = nextRandom(step.state.rng);
  return { value: r.value, step: { ...step, state: { ...step.state, rng: r.state } } };
}

/** Ends the current season: runs the farm year, the money, the world, then moves the calendar on. */
export function endSeason(state: FarmState): FarmState {
  if (state.status !== 'playing') return state;
  const phases: readonly Phase[] = [
    fillEmptyFields,
    sow,
    weather,
    harvest,
    livestock,
    dairy,
    payments,
    costs,
    succession,
    markets,
  ];
  const done = phases.reduce((step, phase) => phase(step), { state, ledger: [], news: [] } as Step);
  return advance(done);
}

function fillEmptyFields(step: Step): Step {
  if (step.state.season !== 'autumn') return step;
  const fields = step.state.fields.map((f) =>
    f.owned && f.crop === null ? { ...f, crop: 'fallow' as Crop } : f,
  );
  return { ...step, state: { ...step.state, fields } };
}

function sow(step: Step): Step {
  const { season } = step.state;
  if (season !== 'autumn' && season !== 'spring') return step;
  const due = step.state.fields.filter(
    (f) => f.owned && !f.drilled && f.crop !== null && CROPS[f.crop].sown === season,
  );
  const cost = due.reduce(
    (sum, f) =>
      sum + variableCostPerHa(f.crop as Crop, step.state.prices, 1 - slurrySaving(step.state)) * f.hectares,
    0,
  );
  const dueIds = new Set(due.map((f) => f.id));
  const fields = step.state.fields.map((f) => (dueIds.has(f.id) ? { ...f, drilled: true } : f));
  const label = season === 'autumn' ? 'Autumn drilling: seed, fertiliser, sprays, fuel' : 'Spring drilling';
  return pay({ ...step, state: { ...step.state, fields } }, label, -Math.round(cost));
}

function weather(step: Step): Step {
  return WEATHER.filter((w) => w.season === step.state.season).reduce((current, event) => {
    const r = roll(current);
    if (r.value >= event.chance) return r.step;
    const hit = applyWeather(r.step, event.id);
    return tell(hit, { title: event.title, body: event.body, context: event.context, tone: 'bad' });
  }, step);
}

function applyWeather(step: Step, id: string): Step {
  const fields = step.state.fields;
  const scale = (pick: (f: Field) => boolean, factor: number): Field[] =>
    fields.map((f) => (pick(f) ? { ...f, yieldFactor: f.yieldFactor * factor } : f));
  const growing = (f: Field) => f.owned && f.drilled && CROPS[f.crop ?? 'fallow'].commodity !== null;
  switch (id) {
    case 'wetAutumn': {
      const r = draws(step.state.rng, fields.length);
      const failed = fields.map((f, i) =>
        growing(f) &&
        CROPS[f.crop as Crop].sown === 'autumn' &&
        (r.values[i] ?? 1) < WEATHER_EFFECT.wetAutumnFailShare
          ? { ...f, crop: 'springBarley' as Crop, drilled: false }
          : f,
      );
      return { ...step, state: { ...step.state, fields: failed, rng: r.state } };
    }
    case 'fleaBeetle':
      return withFields(
        step,
        scale((f) => growing(f) && f.crop === 'oilseedRape', WEATHER_EFFECT.fleaBeetleYield),
      );
    case 'flood':
      return withFields(
        step,
        fields.map((f) =>
          f.floodProne && f.owned
            ? {
                ...f,
                yieldFactor: growing(f) ? f.yieldFactor * WEATHER_EFFECT.floodYield : f.yieldFactor,
                soil: clampSoil(f.soil + WEATHER_EFFECT.floodSoil),
              }
            : f,
        ),
      );
    case 'drySpring':
      return withFields(
        step,
        fields.map((f) =>
          growing(f)
            ? {
                ...f,
                yieldFactor:
                  f.yieldFactor *
                  (CROPS[f.crop as Crop].sown === 'spring'
                    ? WEATHER_EFFECT.drySpringYield.spring
                    : WEATHER_EFFECT.drySpringYield.autumn),
              }
            : f,
        ),
      );
    case 'drought': {
      const forage = STOCK.reduce(
        (sum, kind) => sum + step.state.stock[kind] * LIVESTOCK[kind].droughtFeed,
        0,
      );
      return pay(
        withFields(step, scale(growing, WEATHER_EFFECT.droughtYield)),
        'Drought: bought-in forage',
        -forage,
      );
    }
    case 'wetHarvest':
      return { ...step, state: { ...step.state, prices: wetHarvestPrices(step.state.prices) } };
    default:
      return step;
  }
}

const withFields = (step: Step, fields: readonly Field[]): Step => ({
  ...step,
  state: { ...step.state, fields },
});

const clampSoil = (soil: number): number => Math.max(0, Math.min(100, soil));

function wetHarvestPrices(prices: Prices): Prices {
  const f = WEATHER_EFFECT.wetHarvestPrice;
  return {
    ...prices,
    wheat: prices.wheat * f,
    barley: prices.barley * f,
    rape: prices.rape * f,
    beans: prices.beans * f,
  };
}

function priceFor(state: FarmState, commodity: Commodity): number {
  const spot = state.prices[commodity];
  const forward = state.forwardPrices?.[commodity] ?? spot;
  return state.forwardShare * forward + (1 - state.forwardShare) * spot;
}

function harvest(step: Step): Step {
  if (step.state.season !== 'summer') return step;
  const s = step.state;
  const sales = s.fields
    .filter((f) => f.owned && f.drilled && f.crop !== null && CROPS[f.crop].commodity !== null)
    .map((f) => {
      const crop = f.crop as Crop;
      const tonnes = expectedYield(f, crop) * f.yieldFactor * f.hectares;
      return { field: f, tonnes, value: tonnes * priceFor(s, CROPS[crop].commodity as Commodity) };
    });
  const fields = s.fields.map((f) => (f.owned && f.crop !== null ? closeCropYear(f) : f));
  const harvested = sales.reduce(
    (current, sale) =>
      pay(current, `Harvest: ${sale.field.name} (${Math.round(sale.tonnes)} t)`, Math.round(sale.value)),
    { ...step, state: { ...s, fields, forwardShare: 0, forwardPrices: null } } as Step,
  );
  return harvested;
}

function closeCropYear(field: Field): Field {
  const crop = field.crop as Crop;
  const spec = CROPS[crop];
  const previous = field.history[0];
  const continuous =
    spec.cereal && previous !== undefined && CROPS[previous].cereal ? YIELD.continuousCerealSoil : 0;
  return {
    ...field,
    soil: clampSoil(field.soil + spec.soil + continuous),
    history: [crop, ...field.history].slice(0, 6),
    crop: spec.perennial ? crop : null,
    drilled: spec.perennial ? field.drilled : false,
    yieldFactor: 1,
  };
}

function livestock(step: Step): Step {
  const events = LIVESTOCK_EVENTS.filter((e) => e.season === step.state.season).reduce((current, event) => {
    if (event.affects.every((kind) => current.state.stock[kind] === 0)) return current;
    const r = roll(current);
    if (r.value >= event.chance) return r.step;
    return tell(livestockEvent(r.step, event.id), {
      title: event.title,
      body: event.body,
      context: event.context,
      tone: 'bad',
    });
  }, step);
  const sold = STOCK.reduce((current, kind) => {
    const spec = LIVESTOCK[kind];
    const s = current.state;
    const breeding = Math.min(s.bred[kind], s.stock[kind]);
    if (s.season !== spec.saleSeason || breeding === 0) return current;
    const young = Math.round(breeding * spec.offspring);
    return pay(current, `Sold ${young} ${spec.young}`, Math.round(young * s.prices[spec.product]));
  }, events);
  const s =
    sold.state.season === STOCK_BUYING_SEASON ? { ...sold.state, bred: { ...sold.state.stock } } : sold.state;
  const upkeep = STOCK.reduce((sum, kind) => sum + (s.stock[kind] * LIVESTOCK[kind].costPerYear) / 4, 0);
  const shortfall = Math.max(0, grazingNeedHa(s) - grazingHa(s)) * GRAZING.shortfallPerHa;
  return pay(
    pay({ ...sold, state: s }, 'Livestock: feed, vet, bedding', -Math.round(upkeep)),
    'Bought-in feed: not enough grass',
    -Math.round(shortfall),
  );
}

function livestockEvent(step: Step, id: 'bluetongue' | 'tb'): Step {
  const s = step.state;
  if (id === 'bluetongue') {
    const f = LIVESTOCK_EFFECT.bluetonguePrice;
    const stock = {
      ewes: Math.round(s.stock.ewes * (1 - LIVESTOCK_EFFECT.bluetongueLoss.ewes)),
      cows: Math.round(s.stock.cows * (1 - LIVESTOCK_EFFECT.bluetongueLoss.cows)),
      dairy: Math.round(s.stock.dairy * (1 - LIVESTOCK_EFFECT.bluetongueLoss.dairy)),
    };
    return {
      ...step,
      state: { ...s, stock, prices: { ...s.prices, lamb: s.prices.lamb * f, calf: s.prices.calf * f } },
    };
  }
  const cull = (head: number) =>
    head === 0 ? 0 : Math.min(head, Math.max(1, Math.round(head * LIVESTOCK_EFFECT.tbLoss)));
  const culled = { cows: cull(s.stock.cows), dairy: cull(s.stock.dairy) };
  const restricted: Step = {
    ...step,
    state: {
      ...s,
      stock: { ...s.stock, cows: s.stock.cows - culled.cows, dairy: s.stock.dairy - culled.dairy },
      tbUntil: s.turn + LIVESTOCK_EFFECT.tbSeasons,
      prices: { ...s.prices, calf: s.prices.calf * LIVESTOCK_EFFECT.tbCalfPrice },
    },
  };
  const compensation =
    (culled.cows * LIVESTOCK.cows.sellPrice + culled.dairy * LIVESTOCK.dairy.sellPrice) *
    LIVESTOCK_EFFECT.tbCompensation;
  return pay(restricted, `TB compensation for ${culled.cows + culled.dairy} cows`, Math.round(compensation));
}

function dairy(step: Step): Step {
  const unit = step.state.dairyUnit;
  if (unit === null || !dairyReady(step.state)) return step;
  const inspected = slurryInspection(step);
  const s = inspected.state;
  const kept = pay(inspected, 'Dairy unit upkeep', -Math.round(DAIRY.upkeepPerYear / 4));
  const cows = s.stock.dairy;
  if (cows === 0) return kept;
  const litres = Math.round((cows * DAIRY.litresPerYear) / 4);
  const price = milkPrice(s);
  const milked = pay(
    kept,
    `Milk: ${litres.toLocaleString('en-GB')} litres at ${(price * 100).toFixed(1)}p`,
    Math.round(litres * price),
  );
  const calves = pay(
    milked,
    'Dairy calves and cull cows',
    Math.round((cows * DAIRY.calfAndCullPerCowYear) / 4),
  );
  return pay(calves, 'Dairy: feed, vet, labour, parlour', -Math.round((cows * dairyCostPerCow(s)) / 4));
}

function slurryInspection(step: Step): Step {
  const s = step.state;
  const unit = s.dairyUnit;
  if (unit === null || s.season !== 'winter' || s.stock.dairy === 0) return step;
  const risk = DAIRY.builds[unit.build].slurryRisk;
  if (risk === 0) return step;
  const r = roll(step);
  if (r.value >= risk) return r.step;
  const upgraded: Step = { ...r.step, state: { ...r.step.state, dairyUnit: { ...unit, build: 'full' } } };
  const charged = pay(
    pay(upgraded, 'Environment Agency fine', -DAIRY.slurryFine),
    'Slurry store: building to the full standard',
    -DAIRY.slurryUpgrade,
  );
  return tell(charged, { ...SLURRY_EVENT, tone: 'bad' });
}

function payments(step: Step): Step {
  const s = step.state;
  const hectaresOf = (crop: Crop) =>
    s.fields.filter((f) => f.owned && f.crop === crop).reduce((sum, f) => sum + f.hectares, 0);
  const delinked = s.season === 'autumn' ? (DELINKED_PAYMENTS[s.year] ?? 0) : 0;
  const margins = (hectaresOf('wildflowerMargin') * SCHEMES.marginPaymentPerHa) / 4;
  const solarHa = s.fields
    .filter((f) => f.owned && f.crop === 'solar' && s.turn >= (f.solarFrom ?? 0))
    .reduce((sum, f) => sum + f.hectares, 0);
  const solar = (solarHa * SCHEMES.solarRentPerHa) / 4;
  const withPayments = pay(
    pay(pay(step, 'Delinked payment (old BPS)', delinked), 'SFI wildflower margins', Math.round(margins)),
    'Solar lease rent',
    Math.round(solar),
  );
  if (!s.farmShop) return withPayments;
  const r = roll(withPayments);
  const takings = FARM_SHOP.takings[s.season] * (1 + FARM_SHOP.variation * (r.value * 2 - 1));
  return pay(r.step, 'Farm shop takings', Math.round(takings));
}

function costs(step: Step): Step {
  const s = step.state;
  const fixed = (totalHectares(s) * MONEY.fixedCostPerHa * (0.7 + 0.3 * s.prices.fuelIndex)) / 4;
  const overdraftInterest = s.cash < 0 ? (-s.cash * MONEY.overdraftRate) / 4 : 0;
  const loanInterest = (s.loan * MONEY.loanRate) / 4;
  const tax = s.season === 'summer' && s.taxYearsLeft > 0 ? s.taxInstalment : 0;
  const paid = [
    ['Labour, machinery, insurance', fixed],
    ['Family drawings', MONEY.drawings / 4],
    ['Loan interest', loanInterest],
    ['Overdraft interest', overdraftInterest],
    ['Inheritance tax instalment', tax],
  ] as const;
  const charged = paid.reduce((current, [label, amount]) => pay(current, label, -Math.round(amount)), step);
  return tax > 0
    ? { ...charged, state: { ...charged.state, taxYearsLeft: charged.state.taxYearsLeft - 1 } }
    : charged;
}

/** The inheritance tax bill if the farm passed on now. */
export function inheritanceTax(state: FarmState): number {
  const taxable = Math.max(0, landValue(state) - SUCCESSION.reliefCap);
  return taxable * SUCCESSION.rateAboveCap * (state.successionPlanned ? 1 - SUCCESSION.planningReduction : 1);
}

function succession(step: Step): Step {
  const s = step.state;
  if (s.successionDone || s.turn < SUCCESSION.firstTurn) return step;
  const r = roll(step);
  if (r.value >= SUCCESSION.chancePerSeason) return r.step;
  const bill = inheritanceTax(s);
  const instalment = Math.round(bill / SUCCESSION.instalmentYears);
  const passed = {
    ...r.step,
    state: {
      ...r.step.state,
      successionDone: true,
      taxInstalment: instalment,
      taxYearsLeft: bill > 0 ? 10 : 0,
    },
  };
  return tell(passed, {
    title: 'The farm passes to the next generation',
    body:
      bill > 0
        ? `Inheritance tax of £${Math.round(bill).toLocaleString('en-GB')} is due on the value above the relief cap: £${instalment.toLocaleString('en-GB')} a year for ten years, from next summer.`
        : 'The farm’s value is within the relief cap, so no inheritance tax is due.',
    context: s.successionPlanned
      ? 'Planning ahead roughly halved the bill.'
      : 'Most of the bill falls on land, which earns little cash. Selling land is often the only way to pay.',
    tone: bill > 0 ? 'bad' : 'good',
  });
}

function gaussian(a: number, b: number): number {
  return Math.sqrt(-2 * Math.log(Math.max(a, 1e-12))) * Math.cos(2 * Math.PI * b);
}

function markets(step: Step): Step {
  const r = draws(step.state.rng, 14 + SHOCKS.length);
  const v = (i: number) => r.values[i] ?? 0.5;
  const p = step.state.prices;
  const walk = (commodity: Commodity, i: number): number => {
    const base = MARKET.base[commodity];
    const pulled = p[commodity] + (base - p[commodity]) * MARKET.reversion;
    return pulled * (1 + MARKET.volatility * gaussian(v(i), v(i + 4)));
  };
  const walkStock = (product: 'lamb' | 'calf', i: number): number => {
    const base = MARKET.stockBase[product];
    const pulled = p[product] + (base - p[product]) * MARKET.reversion;
    return pulled * (1 + MARKET.stockVolatility * gaussian(v(i), v(i + 2)));
  };
  const walkMilk = (): number => {
    const pulled = p.milk + (MARKET.milkBase - p.milk) * MARKET.reversion;
    return pulled * (1 + MARKET.milkVolatility * gaussian(v(12), v(13)));
  };
  const decay = (index: number) => 1 + (index - 1) * (1 - MARKET.indexDecay);
  const moved: Prices = {
    wheat: walk('wheat', 0),
    barley: walk('barley', 1),
    rape: walk('rape', 2),
    beans: walk('beans', 3),
    lamb: walkStock('lamb', 8),
    calf: walkStock('calf', 9),
    milk: walkMilk(),
    fertiliserIndex: decay(p.fertiliserIndex),
    fuelIndex: decay(p.fuelIndex),
  };
  const shocked = SHOCKS.reduce(
    (current, shock, i) => {
      if (v(14 + i) >= shock.chance) return current;
      const prices = applyShock(current.state.prices, shock.id);
      const tone = ['grainRally', 'beefRally', 'milkRally'].includes(shock.id) ? 'good' : 'bad';
      return tell(
        { ...current, state: { ...current.state, prices } },
        { title: shock.title, body: shock.body, context: shock.context, tone },
      );
    },
    { ...step, state: { ...step.state, prices: moved, rng: r.state } } as Step,
  );
  return shocked;
}

function applyShock(prices: Prices, id: string): Prices {
  switch (id) {
    case 'fertiliserSpike':
      return { ...prices, fertiliserIndex: prices.fertiliserIndex + SHOCK_EFFECT.fertiliserSpike };
    case 'fuelSpike':
      return { ...prices, fuelIndex: prices.fuelIndex + SHOCK_EFFECT.fuelSpike };
    case 'grainSlump':
    case 'grainRally': {
      const f = SHOCK_EFFECT[id];
      return {
        ...prices,
        wheat: prices.wheat * f,
        barley: prices.barley * f,
        rape: prices.rape * f,
        beans: prices.beans * f,
      };
    }
    case 'lambSlump':
      return { ...prices, lamb: prices.lamb * SHOCK_EFFECT.lambSlump };
    case 'beefRally':
      return { ...prices, calf: prices.calf * SHOCK_EFFECT.beefRally };
    case 'milkSlump':
    case 'milkRally':
      return { ...prices, milk: prices.milk * SHOCK_EFFECT[id] };
    default:
      return prices;
  }
}

function timelineNews(turn: number): NewsItem[] {
  return TIMELINE.filter((t) => t.turn === turn).map((t) => ({
    turn,
    title: t.title,
    body: t.body,
    context: t.context,
    tone: 'policy' as const,
  }));
}

function advance(step: Step): FarmState {
  const s = step.state;
  const nextIndex = (SEASONS.indexOf(s.season) + 1) % SEASONS.length;
  const season = SEASONS[nextIndex] as Season;
  const year = season === 'winter' ? s.year + 1 : s.year;
  const turn = s.turn + 1;
  const effects = TIMELINE.filter((t) => t.turn === turn && t.effect);
  const sfiOpen = effects.reduce(
    (open, t) => (t.effect === 'openSfi' ? true : t.effect === 'closeSfi' ? false : open),
    s.sfiOpen,
  );
  const bankrupt = s.cash < -MONEY.overdraftLimit;
  const finished = turn >= START.turns;
  const status = bankrupt ? 'bankrupt' : finished ? 'finished' : 'playing';
  const next: FarmState = { ...s, season, year, turn, sfiOpen, status };
  const closing: NewsItem[] = bankrupt
    ? [
        {
          turn,
          title: 'The bank calls in the overdraft',
          body: 'You are past your overdraft limit and the bank will lend no more. The farm has to be sold.',
          tone: 'bad',
        },
      ]
    : [];
  const news = [...step.news, ...timelineNews(turn), ...closing];
  return { ...next, news: [...s.news, ...news], history: [...s.history, record(next, step.ledger)] };
}

function record(state: FarmState, ledger: readonly Ledger[]) {
  return {
    turn: state.turn,
    year: state.year,
    season: state.season,
    cash: Math.round(state.cash),
    netWorth: Math.round(netWorth(state)),
    soil: Math.round(averageSoil(state)),
    biodiversity: biodiversity(state),
    ledger,
  };
}
