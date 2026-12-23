import { START } from './config.ts';
import type { Crop, Field } from './types.ts';

export type Point = readonly [number, number];

export interface FieldPlan {
  readonly id: string;
  readonly name: string;
  readonly hectares: number;
  readonly floodProne: boolean;
  /** Last year's crop, which decides this year's rotation effect. */
  readonly lastCrop: Crop;
  /** Outline on the 1000 x 700 farm map. */
  readonly outline: readonly Point[];
}

/** Home Farm: 200 ha of arable land in East Anglia, with two low fields by the river. */
export const FARM_PLAN: readonly FieldPlan[] = [
  {
    id: 'top',
    name: 'Top Field',
    hectares: 35,
    floodProne: false,
    lastCrop: 'winterWheat',
    outline: [
      [40, 46],
      [372, 38],
      [384, 292],
      [46, 300],
    ],
  },
  {
    id: 'windmill',
    name: 'Windmill',
    hectares: 26,
    floodProne: false,
    lastCrop: 'oilseedRape',
    outline: [
      [384, 38],
      [648, 44],
      [652, 284],
      [384, 292],
    ],
  },
  {
    id: 'church',
    name: 'Church Field',
    hectares: 32,
    floodProne: false,
    lastCrop: 'winterWheat',
    outline: [
      [660, 44],
      [958, 54],
      [952, 300],
      [664, 290],
    ],
  },
  {
    id: 'longacre',
    name: 'Long Acre',
    hectares: 28,
    floodProne: false,
    lastCrop: 'winterBarley',
    outline: [
      [46, 310],
      [410, 302],
      [416, 466],
      [42, 474],
    ],
  },
  {
    id: 'mill',
    name: 'Mill Piece',
    hectares: 24,
    floodProne: false,
    lastCrop: 'fieldBeans',
    outline: [
      [570, 298],
      [952, 310],
      [956, 480],
      [566, 470],
    ],
  },
  {
    id: 'brook',
    name: 'Brook Meadow',
    hectares: 18,
    floodProne: true,
    lastCrop: 'springBarley',
    outline: [
      [42, 484],
      [326, 478],
      [332, 610],
      [44, 636],
    ],
  },
  {
    id: 'hollow',
    name: 'The Hollow',
    hectares: 15,
    floodProne: true,
    lastCrop: 'winterWheat',
    outline: [
      [336, 478],
      [556, 480],
      [560, 598],
      [342, 606],
    ],
  },
  {
    id: 'backlane',
    name: 'Back Lane',
    hectares: 22,
    floodProne: false,
    lastCrop: 'winterWheat',
    outline: [
      [566, 482],
      [956, 492],
      [950, 640],
      [570, 622],
    ],
  },
];

export function startingFields(): Field[] {
  return FARM_PLAN.map((plan) => ({
    id: plan.id,
    name: plan.name,
    hectares: plan.hectares,
    floodProne: plan.floodProne,
    soil: START.soil,
    crop: null,
    drilled: false,
    yieldFactor: 1,
    history: [plan.lastCrop],
    owned: true,
  }));
}

export function planFor(fieldId: string): FieldPlan | undefined {
  return FARM_PLAN.find((plan) => plan.id === fieldId);
}
