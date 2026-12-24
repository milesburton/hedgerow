export type Season = 'autumn' | 'winter' | 'spring' | 'summer';

export type Crop =
  | 'winterWheat'
  | 'winterBarley'
  | 'oilseedRape'
  | 'springBarley'
  | 'fieldBeans'
  | 'wildflowerMargin'
  | 'grassLey'
  | 'fallow'
  | 'solar';

export type Commodity = 'wheat' | 'barley' | 'rape' | 'beans';

export type Livestock = 'ewes' | 'cows' | 'dairy';

export type DairyBuild = 'full' | 'basic';

export type MilkContract = 'standard' | 'aligned';

/** What the stock produce for sale, priced per head. */
export type StockProduct = 'lamb' | 'calf';

export interface Field {
  readonly id: string;
  readonly name: string;
  readonly hectares: number;
  readonly floodProne: boolean;
  /** Soil health, 0 (exhausted) to 100 (excellent). */
  readonly soil: number;
  /** The crop planned or growing for the current crop year, or null before the autumn choice. */
  readonly crop: Crop | null;
  /** True once the crop is in the ground. Winter crops are drilled in autumn, spring crops in spring. */
  readonly drilled: boolean;
  /** Multiplier on this year's yield from weather and pests, starting at 1. */
  readonly yieldFactor: number;
  /** Crops of past years, most recent first. */
  readonly history: readonly Crop[];
  readonly owned: boolean;
  /** Turn on which solar rent starts, once a lease is signed. */
  readonly solarFrom?: number;
}

export interface Prices {
  /** Pounds per tonne. */
  readonly wheat: number;
  readonly barley: number;
  readonly rape: number;
  readonly beans: number;
  /** Pounds per head. */
  readonly lamb: number;
  readonly calf: number;
  /** Pounds per litre of milk on a standard contract. */
  readonly milk: number;
  /** 1 = normal cost of fertiliser. */
  readonly fertiliserIndex: number;
  /** 1 = normal cost of fuel and energy. */
  readonly fuelIndex: number;
}

export type Tone = 'good' | 'bad' | 'neutral' | 'policy';

export interface NewsItem {
  readonly turn: number;
  readonly title: string;
  readonly body: string;
  readonly tone: Tone;
  /** Short note linking the event to the real UK situation. */
  readonly context?: string;
}

export interface Ledger {
  readonly label: string;
  readonly amount: number;
}

export interface TurnRecord {
  readonly turn: number;
  readonly year: number;
  readonly season: Season;
  readonly cash: number;
  readonly netWorth: number;
  readonly soil: number;
  readonly biodiversity: number;
  readonly ledger: readonly Ledger[];
}

export type Status = 'playing' | 'bankrupt' | 'finished';

export interface FarmState {
  readonly seed: number;
  readonly rng: number;
  readonly turn: number;
  readonly year: number;
  readonly season: Season;
  readonly cash: number;
  readonly loan: number;
  readonly fields: readonly Field[];
  /** Breeding stock, in head. */
  readonly stock: Readonly<Record<Livestock, number>>;
  /** Head that were on the farm at the last autumn tupping or bulling: this year's young come from them. */
  readonly bred: Readonly<Record<Livestock, number>>;
  /** Turn until which a TB breakdown stops the farm buying cattle. */
  readonly tbUntil: number;
  /** The converted dairy buildings, once committed to; cows can come in from `readyFrom`. */
  readonly dairyUnit: { readonly build: DairyBuild; readonly readyFrom: number } | null;
  readonly milkContract: MilkContract;
  readonly prices: Prices;
  /** Share of the coming harvest sold ahead at a fixed price, 0 to 1. */
  readonly forwardShare: number;
  readonly forwardPrices: Prices | null;
  readonly sfiOpen: boolean;
  readonly farmShop: boolean;
  readonly successionPlanned: boolean;
  readonly successionDone: boolean;
  /** Remaining yearly inheritance-tax instalments, in pounds per year. */
  readonly taxInstalment: number;
  readonly taxYearsLeft: number;
  readonly news: readonly NewsItem[];
  readonly history: readonly TurnRecord[];
  readonly status: Status;
}

export type Decision =
  | { readonly kind: 'plant'; readonly fieldId: string; readonly crop: Crop }
  | { readonly kind: 'forwardSell'; readonly share: number }
  | { readonly kind: 'borrow'; readonly amount: number }
  | { readonly kind: 'repay'; readonly amount: number }
  | { readonly kind: 'solarLease'; readonly fieldId: string }
  | { readonly kind: 'sellField'; readonly fieldId: string }
  | { readonly kind: 'buyStock'; readonly stock: Livestock; readonly head: number }
  | { readonly kind: 'sellStock'; readonly stock: Livestock; readonly head: number }
  | { readonly kind: 'buildDairy'; readonly build: DairyBuild }
  | { readonly kind: 'milkContract'; readonly contract: MilkContract }
  | { readonly kind: 'openFarmShop' }
  | { readonly kind: 'planSuccession' };

export type DecisionResult =
  { readonly ok: true; readonly state: FarmState } | { readonly ok: false; readonly reason: string };
