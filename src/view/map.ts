import { CROPS, LIVESTOCK } from '../sim/config.ts';
import { FARM_PLAN, type Point } from '../sim/farm.ts';
import type { Crop, FarmState, Field, Season } from '../sim/types.ts';

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 700;

export const PALETTE = {
  paper: '#f2ead3',
  ink: '#2c2a24',
  hedge: '#4e7a3a',
  hedgeDark: '#3a5c2b',
  water: '#6d9cc4',
  soil: '#9a7a55',
  stubble: '#c9b07a',
  shoots: '#9bbf6a',
  green: '#6f9e4f',
  wheat: '#d8b04a',
  barley: '#e3c878',
  rapeFlower: '#e9d43a',
  beans: '#5f8a45',
  margin: '#c7a6c9',
  ley: '#79a956',
  leyWinter: '#8ea768',
  fleece: '#f4f1e8',
  hide: '#5a3b2a',
  holstein: '#f7f5ef',
  slurry: '#5b4a32',
  parlour: '#c9c4b2',
  solar: '#3b4a6b',
  sold: '#d9d2bd',
  select: '#b8462e',
  flood: '#8fb3d6',
} as const;

/** The colour of a field for its crop and the season, as the crop grows from bare soil to harvest. */
export function fieldColour(field: Field, season: Season): string {
  if (!field.owned) return PALETTE.sold;
  const crop = field.crop;
  if (crop === null || crop === 'fallow') return PALETTE.stubble;
  if (crop === 'solar') return PALETTE.solar;
  if (crop === 'wildflowerMargin') return field.drilled ? PALETTE.margin : PALETTE.stubble;
  if (crop === 'grassLey' && field.drilled) return season === 'winter' ? PALETTE.leyWinter : PALETTE.ley;
  if (!field.drilled) return season === 'autumn' ? PALETTE.stubble : PALETTE.soil;
  const ripe: Record<string, string> = {
    winterWheat: PALETTE.wheat,
    winterBarley: PALETTE.barley,
    springBarley: PALETTE.barley,
    oilseedRape: PALETTE.green,
    fieldBeans: PALETTE.beans,
  };
  switch (season) {
    case 'autumn':
      return PALETTE.soil;
    case 'winter':
      return PALETTE.shoots;
    case 'spring':
      return crop === 'oilseedRape' ? PALETTE.rapeFlower : PALETTE.green;
    case 'summer':
      return ripe[crop] ?? PALETTE.green;
  }
}

export function pointInPolygon([x, y]: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i] as Point;
    const [xj, yj] = polygon[j] as Point;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function fieldAt(point: Point): string | null {
  return FARM_PLAN.find((plan) => pointInPolygon(point, plan.outline))?.id ?? null;
}

const centroid = (outline: readonly Point[]): Point => {
  const sum = outline.reduce<[number, number]>((acc, [x, y]) => [acc[0] + x, acc[1] + y], [0, 0]);
  return [sum[0] / outline.length, sum[1] / outline.length];
};

function path(ctx: CanvasRenderingContext2D, outline: readonly Point[]): void {
  ctx.beginPath();
  for (const [i, [x, y]] of outline.entries()) {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** A small deterministic hash so textures stay still between frames. */
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

function texture(
  ctx: CanvasRenderingContext2D,
  field: Field,
  season: Season,
  outline: readonly Point[],
  seed: number,
): void {
  ctx.save();
  path(ctx, outline);
  ctx.clip();
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const crop: Crop | null = field.owned ? field.crop : null;
  if (crop === 'solar') {
    ctx.fillStyle = '#5d6f96';
    for (let y = minY + 12; y < maxY; y += 22) {
      for (let x = minX + 10; x < maxX - 30; x += 46) ctx.fillRect(x, y, 38, 12);
    }
  } else if (crop === 'wildflowerMargin' && field.drilled) {
    const flowers = ['#f4f0e6', '#e8c547', '#9b5fa8', '#d9534f'];
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = flowers[i % flowers.length] as string;
      const x = minX + hash(seed + i) * (maxX - minX);
      const y = minY + hash(seed + i + 999) * (maxY - minY);
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (crop === 'grassLey' && field.drilled) {
    ctx.strokeStyle = 'rgba(44, 70, 30, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 420; i++) {
      const x = minX + hash(seed + i) * (maxX - minX);
      const y = minY + hash(seed + i + 555) * (maxY - minY);
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2, y - 5);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2, y - 5);
    }
    ctx.stroke();
  } else if (field.owned) {
    const drilled = field.drilled && crop !== null && CROPS[crop].commodity !== null;
    ctx.strokeStyle = drilled ? 'rgba(44, 42, 36, 0.16)' : 'rgba(44, 42, 36, 0.1)';
    ctx.lineWidth = drilled && season === 'summer' ? 2 : 1;
    const gap = drilled ? 9 : 14;
    ctx.beginPath();
    for (let d = minX - (maxY - minY); d < maxX; d += gap) {
      ctx.moveTo(d, maxY);
      ctx.lineTo(d + (maxY - minY) * 0.35, minY);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function river(ctx: CanvasRenderingContext2D, flooded: boolean): void {
  ctx.save();
  ctx.strokeStyle = PALETTE.water;
  ctx.lineCap = 'round';
  ctx.lineWidth = flooded ? 30 : 16;
  ctx.globalAlpha = flooded ? 0.75 : 1;
  ctx.beginPath();
  ctx.moveTo(0, 668);
  ctx.bezierCurveTo(220, 640, 380, 700, 560, 650);
  ctx.bezierCurveTo(720, 610, 860, 690, 1000, 662);
  ctx.stroke();
  ctx.restore();
}

function farmyard(ctx: CanvasRenderingContext2D, state: FarmState): void {
  ctx.save();
  ctx.fillStyle = '#d6c7a3';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.fillRect(424, 306, 134, 158);
  ctx.strokeRect(424, 306, 134, 158);
  const building = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  };
  building(440, 322, 44, 34, '#b4563c');
  building(498, 322, 46, 60, '#8a8a80');
  building(440, 370, 44, 58, '#8a8a80');
  const unit = state.dairyUnit;
  if (unit !== null) {
    const building = state.turn < unit.readyFrom;
    if (building) ctx.setLineDash([4, 3]);
    ctx.fillStyle = building ? 'rgba(201, 196, 178, 0.45)' : PALETTE.parlour;
    ctx.fillRect(496, 392, 50, 20);
    ctx.strokeRect(496, 392, 50, 20);
    ctx.fillStyle = building ? 'rgba(91, 74, 50, 0.35)' : PALETTE.slurry;
    ctx.beginPath();
    ctx.ellipse(521, 427, unit.build === 'full' ? 22 : 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'italic 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Home Farm', 491, 452);
  ctx.restore();
}

function lane(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = '#cdbd95';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(491, 464);
  ctx.lineTo(562, 475);
  ctx.lineTo(1000, 486);
  ctx.stroke();
  ctx.restore();
}

/** Spots for animals inside a field, clear of its hedge and its label, the same every frame. */
function spots(outline: readonly Point[], count: number, seed: number): Point[] {
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [cx, cy] = centroid(outline);
  const found: Point[] = [];
  for (let i = 0; i < count * 30 && found.length < count; i++) {
    const p: Point = [
      minX + hash(seed + i * 3) * (maxX - minX),
      minY + hash(seed + i * 3 + 1) * (maxY - minY),
    ];
    const clear = [-14, 14].every(
      (d) => pointInPolygon([p[0] + d, p[1]], outline) && pointInPolygon([p[0], p[1] + d], outline),
    );
    const offLabel = Math.abs(p[0] - cx) > 80 || Math.abs(p[1] - cy) > 30;
    if (clear && offLabel) found.push(p);
  }
  return found;
}

function sheep(ctx: CanvasRenderingContext2D, [x, y]: Point): void {
  ctx.fillStyle = PALETTE.fleece;
  ctx.beginPath();
  ctx.ellipse(x, y, 6, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.arc(x + 6.5, y - 1, 2.3, 0, Math.PI * 2);
  ctx.fill();
}

function holstein(ctx: CanvasRenderingContext2D, [x, y]: Point): void {
  ctx.fillStyle = PALETTE.holstein;
  ctx.beginPath();
  ctx.ellipse(x, y, 9.5, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.ellipse(x - 3, y - 1, 3.5, 2.5, 0.4, 0, Math.PI * 2);
  ctx.ellipse(x + 4, y + 1.5, 2.5, 2, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 10, y - 2, 3.2, 0, Math.PI * 2);
  ctx.fill();
}

function cow(ctx: CanvasRenderingContext2D, [x, y]: Point, i: number): void {
  ctx.fillStyle = i % 3 === 0 ? PALETTE.ink : PALETTE.hide;
  ctx.beginPath();
  ctx.ellipse(x, y, 9.5, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + 10, y - 2, 3.2, 0, Math.PI * 2);
  ctx.fill();
}

/** Stock spread over the established leys in proportion to area: a sheep per 8 ewes, a suckler cow per 2, a dairy cow per 3. */
function animals(ctx: CanvasRenderingContext2D, state: FarmState): void {
  const leys = FARM_PLAN.flatMap((plan) => {
    const field = state.fields.find((f) => f.id === plan.id);
    return field?.owned && field.crop === 'grassLey' && field.drilled ? [{ plan, field }] : [];
  });
  const grass = leys.reduce((sum, l) => sum + l.field.hectares, 0);
  if (grass === 0) return;
  const out = (kind: 'cows' | 'dairy') =>
    LIVESTOCK[kind].housedInWinter && state.season === 'winter' ? 0 : state.stock[kind];
  const cowsOut = out('cows');
  const dairyOut = out('dairy');
  ctx.save();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.8;
  leys.forEach(({ plan, field }, n) => {
    const share = field.hectares / grass;
    const ewes = Math.min(36, Math.ceil((state.stock.ewes * share) / 8));
    const cows = Math.min(24, Math.ceil((cowsOut * share) / 2));
    const milkers = Math.min(24, Math.ceil((dairyOut * share) / 3));
    const places = spots(plan.outline, ewes + cows + milkers, 7000 + n * 97);
    for (const [i, p] of places.slice(0, cows).entries()) cow(ctx, p, i);
    for (const p of places.slice(cows, cows + milkers)) holstein(ctx, p);
    for (const p of places.slice(cows + milkers)) sheep(ctx, p);
  });
  ctx.restore();
}

export interface DrawOptions {
  readonly selected: string | null;
  readonly hover: string | null;
  readonly flooded: boolean;
}

export function drawFarm(ctx: CanvasRenderingContext2D, state: FarmState, options: DrawOptions): void {
  ctx.save();
  ctx.fillStyle = PALETTE.hedge;
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  river(ctx, options.flooded);
  lane(ctx);
  FARM_PLAN.forEach((plan, i) => {
    const field = state.fields.find((f) => f.id === plan.id);
    if (!field) return;
    path(ctx, plan.outline);
    ctx.fillStyle = fieldColour(field, state.season);
    ctx.fill();
    texture(ctx, field, state.season, plan.outline, i * 1000);
    if (options.flooded && field.floodProne) {
      path(ctx, plan.outline);
      ctx.fillStyle = 'rgba(143, 179, 214, 0.55)';
      ctx.fill();
    }
    path(ctx, plan.outline);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.hedgeDark;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  farmyard(ctx, state);
  animals(ctx, state);
  for (const plan of FARM_PLAN) {
    const field = state.fields.find((f) => f.id === plan.id);
    if (!field) continue;
    const [cx, cy] = centroid(plan.outline);
    const highlighted = plan.id === options.selected || plan.id === options.hover;
    if (highlighted) {
      path(ctx, plan.outline);
      ctx.strokeStyle = plan.id === options.selected ? PALETTE.select : 'rgba(184, 70, 46, 0.55)';
      ctx.lineWidth = plan.id === options.selected ? 5 : 3;
      ctx.stroke();
    }
    label(ctx, cx, cy, plan.name, field.owned ? cropLabel(field) : 'Sold');
  }
  ctx.restore();
}

function cropLabel(field: Field): string {
  if (field.crop === null) return `${field.hectares} ha · no plan`;
  const sowing = !field.drilled && CROPS[field.crop].sown === 'spring' ? ' (spring)' : '';
  return `${field.hectares} ha · ${CROPS[field.crop].short}${sowing}`;
}

function label(ctx: CanvasRenderingContext2D, x: number, y: number, name: string, detail: string): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 17px Georgia, serif';
  const width = Math.max(ctx.measureText(name).width, 110) + 22;
  ctx.fillStyle = 'rgba(242, 234, 211, 0.9)';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - 22, width, 44, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText(name, x, y - 3);
  ctx.font = '13px Georgia, serif';
  ctx.fillText(detail, x, y + 14);
  ctx.restore();
}
