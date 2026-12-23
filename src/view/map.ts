import { CROPS } from '../sim/config.ts';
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

function farmyard(ctx: CanvasRenderingContext2D): void {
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
  farmyard(ctx);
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
