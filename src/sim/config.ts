import type { Commodity, Crop, DairyBuild, Livestock, Season, StockProduct } from './types.ts';

/**
 * Every number the simulation uses lives here, so the game can be retuned without touching the engine.
 * Figures are rounded game values chosen to sit inside published UK ranges for 2024-25; they are not
 * quotes or forecasts. Sources and reasoning: docs/src/content/docs/reference/numbers.md.
 */

export interface CropSpec {
  readonly label: string;
  readonly short: string;
  readonly sown: 'autumn' | 'spring' | 'none';
  readonly commodity: Commodity | null;
  /** Tonnes per hectare on average soil in a normal year. */
  readonly yield: number;
  /** Pounds per hectare. Fertiliser scales with the fertiliser index, operations with the fuel index. */
  readonly seed: number;
  readonly fertiliser: number;
  readonly sprays: number;
  readonly operations: number;
  /** Change in soil health over one crop year. */
  readonly soil: number;
  /** Weight in the biodiversity score per hectare. */
  readonly nature: number;
  readonly cereal: boolean;
  readonly breakCrop: boolean;
  /** Stays in the ground from year to year until replaced. */
  readonly perennial: boolean;
}

export const CROPS: Readonly<Record<Crop, CropSpec>> = {
  winterWheat: {
    label: 'Winter wheat',
    short: 'Wheat',
    sown: 'autumn',
    commodity: 'wheat',
    yield: 8.0,
    seed: 85,
    fertiliser: 205,
    sprays: 190,
    operations: 145,
    soil: -2,
    nature: 0,
    cereal: true,
    breakCrop: false,
    perennial: false,
  },
  winterBarley: {
    label: 'Winter barley',
    short: 'W. barley',
    sown: 'autumn',
    commodity: 'barley',
    yield: 7.2,
    seed: 75,
    fertiliser: 160,
    sprays: 150,
    operations: 135,
    soil: -2,
    nature: 0,
    cereal: true,
    breakCrop: false,
    perennial: false,
  },
  oilseedRape: {
    label: 'Oilseed rape',
    short: 'OSR',
    sown: 'autumn',
    commodity: 'rape',
    yield: 3.3,
    seed: 65,
    fertiliser: 180,
    sprays: 175,
    operations: 130,
    soil: -1,
    nature: 0.3,
    cereal: false,
    breakCrop: true,
    perennial: false,
  },
  springBarley: {
    label: 'Spring barley',
    short: 'S. barley',
    sown: 'spring',
    commodity: 'barley',
    yield: 5.8,
    seed: 80,
    fertiliser: 110,
    sprays: 105,
    operations: 115,
    soil: -1,
    nature: 0.2,
    cereal: true,
    breakCrop: false,
    perennial: false,
  },
  fieldBeans: {
    label: 'Field beans',
    short: 'Beans',
    sown: 'spring',
    commodity: 'beans',
    yield: 3.9,
    seed: 115,
    fertiliser: 15,
    sprays: 125,
    operations: 115,
    soil: 4,
    nature: 0.5,
    cereal: false,
    breakCrop: true,
    perennial: false,
  },
  wildflowerMargin: {
    label: 'Wildflower margin (SFI)',
    short: 'Margin',
    sown: 'spring',
    commodity: null,
    yield: 0,
    seed: 120,
    fertiliser: 0,
    sprays: 0,
    operations: 20,
    soil: 4,
    nature: 3,
    cereal: false,
    breakCrop: true,
    perennial: true,
  },
  grassLey: {
    label: 'Grass ley (grazing)',
    short: 'Ley',
    sown: 'spring',
    commodity: null,
    yield: 0,
    seed: 150,
    fertiliser: 70,
    sprays: 20,
    operations: 70,
    soil: 4,
    nature: 1.2,
    cereal: false,
    breakCrop: true,
    perennial: true,
  },
  fallow: {
    label: 'Fallow',
    short: 'Fallow',
    sown: 'none',
    commodity: null,
    yield: 0,
    seed: 0,
    fertiliser: 0,
    sprays: 0,
    operations: 15,
    soil: 2,
    nature: 1,
    cereal: false,
    breakCrop: true,
    perennial: false,
  },
  solar: {
    label: 'Solar farm (leased)',
    short: 'Solar',
    sown: 'none',
    commodity: null,
    yield: 0,
    seed: 0,
    fertiliser: 0,
    sprays: 0,
    operations: 0,
    soil: 1,
    nature: 0.5,
    cereal: false,
    breakCrop: true,
    perennial: true,
  },
};

/** Crops the player can choose; solar is reached through the lease action instead. */
export const PLANTABLE: readonly Crop[] = [
  'winterWheat',
  'winterBarley',
  'oilseedRape',
  'springBarley',
  'fieldBeans',
  'wildflowerMargin',
  'grassLey',
  'fallow',
];

export const START = {
  year: 2024,
  season: 'autumn' as Season,
  cash: 60_000,
  soil: 52,
  turns: 20,
} as const;

export const MONEY = {
  /** Labour, machinery depreciation and repairs, insurance, admin: pounds per hectare per year. */
  fixedCostPerHa: 450,
  /** What the family takes out to live on, pounds per year. */
  drawings: 28_000,
  overdraftLimit: 300_000,
  overdraftRate: 0.095,
  loanLimit: 250_000,
  loanRate: 0.075,
  /** Pounds per hectare of owned land. */
  landValuePerHa: 24_000,
  landSaleFees: 0.02,
} as const;

/** Delinked payments replacing the Basic Payment Scheme in England, pounds paid each autumn. */
export const DELINKED_PAYMENTS: Readonly<Record<number, number>> = {
  2024: 22_000,
  2025: 7_200,
  2026: 5_000,
  2027: 3_000,
};

export const SCHEMES = {
  /** Sustainable Farming Incentive wildflower margin, pounds per hectare per year. */
  marginPaymentPerHa: 700,
  solarRentPerHa: 2_000,
  /** A grid connection caps how much land a solar developer will lease. */
  solarMaxHa: 40,
  /** Seasons of planning and grid work before the developer pays rent. */
  solarLeadSeasons: 4,
} as const;

export const FARM_SHOP = {
  setupCost: 45_000,
  /** Net takings per season before random variation. */
  takings: { autumn: 4_000, winter: 6_500, spring: 2_500, summer: 5_500 } as Readonly<Record<Season, number>>,
  variation: 0.35,
} as const;

export const SUCCESSION = {
  /** Full agricultural and business property relief allowance per person: £1m in the October 2024 Budget, raised to £2.5m in December 2025. */
  reliefCap: 2_500_000,
  /** Effective rate on the value above the cap (half relief on the 40% rate). */
  rateAboveCap: 0.2,
  instalmentYears: 10,
  /** First turn on which the farm can pass on under the new rules (spring 2026). */
  firstTurn: 6,
  /** Chance each season that the farm passes to the next generation. */
  chancePerSeason: 0.035,
  planningCost: 12_000,
  /** Share of the bill removed by planning (partnership, lifetime gifts). Simplified. */
  planningReduction: 0.5,
} as const;

export const MARKET = {
  base: { wheat: 185, barley: 165, rape: 400, beans: 230 } as Readonly<Record<Commodity, number>>,
  /** Pounds per head: a finished lamb, a weaned suckled calf. */
  stockBase: { lamb: 135, calf: 1_250 } as Readonly<Record<StockProduct, number>>,
  stockVolatility: 0.07,
  /** Pounds per litre, standard contract. */
  milkBase: 0.4,
  milkVolatility: 0.05,
  /** Standard deviation of the seasonal price move. */
  volatility: 0.06,
  /** Pull back towards the base price each season, 0 to 1. */
  reversion: 0.25,
  /** Cost indices drift back towards 1 by this share each season. */
  indexDecay: 0.2,
} as const;

export const YIELD = {
  /** Yield multiplier at soil 0 and soil 100; linear between. */
  soilMin: 0.75,
  soilMax: 1.25,
  /** Wheat straight after a cereal: blackgrass and take-all. */
  secondCereal: 0.85,
  /** Any cereal after a break crop. */
  afterBreak: 1.06,
  /** A cereal after a grass ley: fertility built up under grazing. */
  afterLey: 1.12,
  /** Extra soil loss when a cereal follows a cereal. */
  continuousCerealSoil: -2,
} as const;

export interface WeatherEvent {
  readonly id: string;
  readonly season: Season;
  readonly chance: number;
  readonly title: string;
  readonly body: string;
  readonly context: string;
}

export const WEATHER: readonly WeatherEvent[] = [
  {
    id: 'wetAutumn',
    season: 'autumn',
    chance: 0.22,
    title: 'Wet autumn',
    body: 'Fields too wet to drill. About half the autumn-sown fields could not be drilled and wait for spring barley.',
    context: 'The wet autumn and winter of 2023-24 left many English farms unable to plant winter crops.',
  },
  {
    id: 'fleaBeetle',
    season: 'autumn',
    chance: 0.3,
    title: 'Flea beetle in the rape',
    body: 'Cabbage stem flea beetle has thinned the oilseed rape badly.',
    context: 'Since neonicotinoid seed treatments were banned in 2018, flea beetle has made rape a gamble.',
  },
  {
    id: 'flood',
    season: 'winter',
    chance: 0.18,
    title: 'River floods',
    body: 'The river has burst its banks. Crops on the low fields are badly damaged.',
    context: 'Storms in winter 2023-24 flooded tens of thousands of hectares of farmland.',
  },
  {
    id: 'drySpring',
    season: 'spring',
    chance: 0.2,
    title: 'Dry spring',
    body: 'A long dry spell. Spring crops struggle to establish.',
    context: 'Spring 2025 was one of the driest on record in England.',
  },
  {
    id: 'drought',
    season: 'summer',
    chance: 0.15,
    title: 'Summer drought',
    body: 'Heat and drought cut yields across the farm.',
    context: 'The 2022 and 2025 droughts hit yields, especially on lighter land.',
  },
  {
    id: 'wetHarvest',
    season: 'summer',
    chance: 0.15,
    title: 'Wet harvest',
    body: 'Rain at harvest. Grain is wet and some loses milling quality, so it sells at a discount.',
    context: 'Drying costs and lost quality premiums can take most of the margin from a crop.',
  },
];

export const WEATHER_EFFECT = {
  wetAutumnFailShare: 0.5,
  fleaBeetleYield: 0.5,
  floodYield: 0.4,
  floodSoil: -3,
  drySpringYield: { spring: 0.82, autumn: 0.93 },
  droughtYield: 0.8,
  wetHarvestPrice: 0.88,
} as const;

export interface MarketShock {
  readonly id: string;
  readonly chance: number;
  readonly title: string;
  readonly body: string;
  readonly context: string;
}

export const SHOCKS: readonly MarketShock[] = [
  {
    id: 'fertiliserSpike',
    chance: 0.08,
    title: 'Fertiliser prices jump',
    body: 'Gas prices have spiked, and nitrogen fertiliser with them.',
    context: 'Ammonium nitrate roughly tripled in price in 2022 when gas prices soared.',
  },
  {
    id: 'fuelSpike',
    chance: 0.06,
    title: 'Fuel costs rise',
    body: 'Red diesel and energy costs are up sharply.',
    context: 'Energy is one of the biggest costs on an arable farm after fertiliser.',
  },
  {
    id: 'grainSlump',
    chance: 0.1,
    title: 'Grain prices slump',
    body: 'A big world harvest pushes prices down.',
    context: 'UK grain follows world markets; farmers cannot pass rising costs on.',
  },
  {
    id: 'grainRally',
    chance: 0.1,
    title: 'Grain prices rally',
    body: 'Poor harvests abroad lift prices.',
    context: 'Price spikes are rarer and shorter than the cost rises that hit farms.',
  },
  {
    id: 'lambSlump',
    chance: 0.06,
    title: 'Lamb prices fall',
    body: 'A heavy supply of lamb and cheaper imports push the price down.',
    context:
      'The 2023 trade deals with Australia and New Zealand phase out tariffs on their lamb, which worries UK sheep farmers.',
  },
  {
    id: 'beefRally',
    chance: 0.08,
    title: 'Beef prices climb',
    body: 'Fewer cattle across Britain and Europe lift the price of store calves.',
    context: 'Shrinking UK and EU suckler herds pushed beef and store cattle prices to records in 2025.',
  },
  {
    id: 'milkSlump',
    chance: 0.08,
    title: 'Milk price cut',
    body: 'Processors cut what they pay for milk as supply runs ahead of demand.',
    context:
      'Processors cut milk prices sharply in late 2025, as milk supply outran demand at home and abroad.',
  },
  {
    id: 'milkRally',
    chance: 0.05,
    title: 'Milk price rises',
    body: 'Tight supply lifts the milk price.',
    context: 'Milk prices hit records in late 2022, when feed, fertiliser and energy costs soared.',
  },
];

export interface LivestockSpec {
  readonly label: string;
  readonly unit: string;
  readonly young: string;
  readonly product: StockProduct;
  /** Head one hectare of established grass will carry, with their young. */
  readonly perHa: number;
  readonly buyPrice: number;
  /** What breeding stock fetch when sold off the farm. */
  readonly sellPrice: number;
  /** Feed, vet, bedding, shearing, replacements and extra labour, pounds per head per year. */
  readonly costPerYear: number;
  /** Young sold per head each year. */
  readonly offspring: number;
  readonly saleSeason: Season;
  /** Head bought or sold per click. */
  readonly batch: number;
  /** Bought-in forage per head in a drought. */
  readonly droughtFeed: number;
  /** Cattle are housed in winter; sheep stay out. */
  readonly housedInWinter: boolean;
  /** Dairy cows can be bought in any season; breeding stock only at the autumn sales. */
  readonly buyAnySeason: boolean;
}

export const LIVESTOCK: Readonly<Record<Livestock, LivestockSpec>> = {
  ewes: {
    label: 'Breeding ewes',
    unit: 'ewe',
    young: 'lambs',
    product: 'lamb',
    perHa: 8,
    buyPrice: 210,
    sellPrice: 150,
    costPerYear: 90,
    offspring: 1.5,
    saleSeason: 'summer',
    batch: 50,
    droughtFeed: 12,
    housedInWinter: false,
    buyAnySeason: false,
  },
  cows: {
    label: 'Suckler cows',
    unit: 'cow',
    young: 'calves',
    product: 'calf',
    perHa: 1.6,
    buyPrice: 2_100,
    sellPrice: 1_600,
    costPerYear: 600,
    offspring: 0.9,
    saleSeason: 'autumn',
    batch: 10,
    droughtFeed: 90,
    housedInWinter: true,
    buyAnySeason: false,
  },
  dairy: {
    label: 'Dairy cows',
    unit: 'cow',
    young: 'calves',
    product: 'calf',
    perHa: 2,
    buyPrice: 2_000,
    sellPrice: 1_300,
    /** Dairy costs are charged with the milk, in DAIRY. */
    costPerYear: 0,
    offspring: 0,
    saleSeason: 'autumn',
    batch: 20,
    droughtFeed: 150,
    housedInWinter: true,
    buyAnySeason: true,
  },
};

/** Stock are bought at the autumn breeding sales. */
export const STOCK_BUYING_SEASON: Season = 'autumn';

export const GRAZING = {
  /** Bought-in feed per hectare of grass the stock are short of, each season. */
  shortfallPerHa: 250,
} as const;

export interface LivestockEvent {
  readonly id: 'bluetongue' | 'tb';
  readonly season: Season;
  readonly chance: number;
  readonly affects: readonly Livestock[];
  readonly title: string;
  readonly body: string;
  readonly context: string;
}

export const LIVESTOCK_EVENTS: readonly LivestockEvent[] = [
  {
    id: 'bluetongue',
    season: 'summer',
    chance: 0.18,
    affects: ['ewes', 'cows', 'dairy'],
    title: 'Bluetongue on the farm',
    body: 'Midges have spread bluetongue. A few animals died, and movement rules cut what buyers will pay this year.',
    context:
      'Bluetongue serotype 3 reached England in late 2023. From July 2025 the whole of England was one restricted zone.',
  },
  {
    id: 'tb',
    season: 'autumn',
    chance: 0.12,
    affects: ['cows', 'dairy'],
    title: 'TB breakdown in the herd',
    body: 'Reactors at the TB test are taken for slaughter with partial compensation. Calves can only go to approved finishing units, at a discount, and no cattle can be bought for a year.',
    context:
      'Bovine TB costs England around £100 million a year and leads to thousands of cattle being slaughtered every year.',
  },
];

export const LIVESTOCK_EFFECT = {
  bluetongueLoss: { ewes: 0.03, cows: 0.01, dairy: 0.01 } as Readonly<Record<Livestock, number>>,
  bluetonguePrice: 0.85,
  tbLoss: 0.06,
  /** Compensation as a share of what the cow would have sold for. */
  tbCompensation: 0.6,
  tbCalfPrice: 0.7,
  /** Seasons a TB breakdown stops the farm buying cattle: long enough to miss the next autumn sales. */
  tbSeasons: 5,
} as const;

export const SHOCK_EFFECT = {
  fertiliserSpike: 0.6,
  fuelSpike: 0.35,
  grainSlump: 0.85,
  grainRally: 1.12,
  lambSlump: 0.85,
  beefRally: 1.12,
  milkSlump: 0.85,
  milkRally: 1.12,
} as const;

export interface DairyBuildSpec {
  readonly label: string;
  readonly cost: number;
  /** Chance each winter, with cows in, of Environment Agency enforcement over slurry storage. */
  readonly slurryRisk: number;
}

export const DAIRY = {
  builds: {
    full: { label: 'Full conversion', cost: 150_000, slurryRisk: 0 },
    basic: { label: 'Basic conversion', cost: 100_000, slurryRisk: 0.25 },
  } as Readonly<Record<DairyBuild, DairyBuildSpec>>,
  /** Cows the converted buildings hold. */
  capacity: 120,
  /** Seasons of building work before cows can come in. */
  leadSeasons: 2,
  /** Maintenance and depreciation of the parlour and housing, pounds a year. */
  upkeepPerYear: 12_000,
  litresPerYear: 8_500,
  /** Vet, breeding, bedding, silage, parlour power, labour and replacements, pounds per cow per year. */
  costPerCowYear: 2_600,
  /** Concentrate feed per cow per year, priced at the barley price. */
  concentrateTonnes: 2.2,
  /** Beef-cross calves and cull cows sold, pounds per cow per year. */
  calfAndCullPerCowYear: 150,
  /** Aligned contract: a price that tracks feed costs, for higher standards. */
  aligned: { base: 0.405, extraCostPerCow: 60 },
  /** Extra the bank lends, secured on the land, once the farm commits to a dairy conversion. */
  capitalLoan: 300_000,
  /** Fine, plus the cost of finishing the slurry store, when enforcement comes. */
  slurryFine: 10_000,
  slurryUpgrade: 60_000,
  /** Share of arable fertiliser replaced by slurry with a full herd. */
  fertiliserSaving: 0.2,
} as const;

export const SLURRY_EVENT = {
  title: 'Environment Agency inspection',
  body: 'The slurry store is too small for the winter. An enforcement notice means a fine and building the full store now.',
  context:
    'England’s Farming Rules for Water limit when slurry can be spread, so stores must hold the winter’s slurry, and the Environment Agency has stepped up farm inspections.',
} as const;

export interface TimelineEvent {
  readonly turn: number;
  readonly title: string;
  readonly body: string;
  readonly context: string;
  readonly effect?: 'closeSfi' | 'openSfi';
  /** Events after 2026 are game assumptions, not history. */
  readonly assumption?: boolean;
}

export const TIMELINE: readonly TimelineEvent[] = [
  {
    turn: 0,
    title: 'Budget: inheritance tax on farms',
    body: 'From April 2026 farm relief from inheritance tax will be capped at £1m. Land and business value above the cap will be taxed at an effective 20%, payable over ten years.',
    context: 'Announced in the October 2024 Budget. Many family farms are asset-rich and cash-poor.',
  },
  {
    turn: 0,
    title: 'Basic Payment Scheme ends',
    body: 'Direct payments are now "delinked" and shrinking each year until they stop after 2027.',
    context: 'England is phasing out the EU-era area payment in favour of environmental schemes.',
  },
  {
    turn: 2,
    title: 'SFI closes to new applicants',
    body: 'The Sustainable Farming Incentive has stopped taking new applications. Existing margins carry on, but no new ones can start.',
    context: 'Defra closed SFI to new applications in March 2025 when its budget was used up.',
    effect: 'closeSfi',
  },
  {
    turn: 3,
    title: 'Fair dealing rules for milk contracts',
    body: 'Milk buyers must now give written contracts that say how the price is worked out and when it can change.',
    context: 'The Fair Dealing Obligations (Milk) Regulations came into force in July 2025.',
  },
  {
    turn: 6,
    title: 'Inheritance tax changes in force',
    body: 'The cap on farm relief now applies, raised to £2.5m per person after a year of protests.',
    context:
      'The government raised the allowance from £1m to £2.5m in December 2025, before the changes took effect in April 2026. Check GOV.UK for the current figure: it is one number in the game config.',
  },
  {
    turn: 10,
    title: 'A new SFI offer opens',
    body: 'A revised Sustainable Farming Incentive opens for applications.',
    context:
      'Game assumption: Defra said a new SFI offer would follow, but its timing and terms are not known.',
    effect: 'openSfi',
    assumption: true,
  },
];
