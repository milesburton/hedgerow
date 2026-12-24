import './style.css';
import {
  CROPS,
  DAIRY,
  FARM_SHOP,
  GRAZING,
  LIVESTOCK,
  MONEY,
  PLANTABLE,
  SCHEMES,
  START,
  SUCCESSION,
} from './sim/config.ts';
import {
  averageSoil,
  biodiversity,
  canPlant,
  dairyCostPerCow,
  dairyReady,
  decide,
  endSeason,
  expectedYield,
  grazingHa,
  grazingNeedHa,
  inheritanceTax,
  loanLimit,
  milkPrice,
  netWorth,
  newGame,
  seasonLabel,
  stockRoom,
  variableCostPerHa,
} from './sim/engine.ts';
import { demoFarm } from './sim/strategies.ts';
import type {
  Crop,
  DairyBuild,
  Decision,
  FarmState,
  Field,
  Livestock,
  MilkContract,
  NewsItem,
} from './sim/types.ts';
import { drawFarm, fieldAt, MAP_HEIGHT, MAP_WIDTH } from './view/map.ts';
import { setMuted, sounds } from './view/sound.ts';

const SAVE_KEY = 'hedgerow-save-v3';
const money = (n: number): string => `${n < 0 ? '−' : ''}£${Math.abs(Math.round(n)).toLocaleString('en-GB')}`;
const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const $ = <T extends HTMLElement>(selector: string): T => document.querySelector(selector) as T;

const randomSeed = (): number => Math.floor(Math.random() * 1_000_000);

interface Ui {
  state: FarmState;
  selected: string | null;
  hover: string | null;
  muted: boolean;
}

const ui: Ui = {
  state: loadGame(),
  selected: null,
  hover: null,
  muted: localStorage.getItem('hedgerow-muted') === '1',
};
setMuted(ui.muted);

function seedFromUrl(): number | null {
  const match = location.hash.match(/seed=(\d+)/);
  return match ? Number(match[1]) : null;
}

function isDemo(): boolean {
  return location.hash === '#demo';
}

function loadGame(): FarmState {
  if (isDemo()) return demoFarm();
  const seed = seedFromUrl();
  if (seed !== null) return newGame(seed);
  try {
    const saved = localStorage.getItem(SAVE_KEY);
    if (saved) return JSON.parse(saved) as FarmState;
  } catch {
    localStorage.removeItem(SAVE_KEY);
  }
  return newGame(randomSeed());
}

function save(): void {
  if (isDemo()) return;
  localStorage.setItem(SAVE_KEY, JSON.stringify(ui.state));
}

// ------------------------------------------------------------------ actions

function act(decision: Decision, sound: () => void = sounds.click): void {
  const result = decide(ui.state, decision);
  if (!result.ok) {
    sounds.error();
    toast(result.reason);
    return;
  }
  ui.state = result.state;
  sound();
  save();
  render();
}

function nextSeason(): void {
  const before = ui.state;
  ui.state = endSeason(before);
  const ledger = ui.state.history.at(-1)?.ledger ?? [];
  const net = ledger.reduce((sum, l) => sum + l.amount, 0);
  if (ui.state.status === 'bankrupt') sounds.loss();
  else if (net > 0) sounds.coin();
  else sounds.season();
  save();
  flash();
  render();
  if (ui.state.status !== 'playing') showEnd();
}

function restart(seed = randomSeed()): void {
  history.replaceState(null, '', location.pathname);
  ui.state = newGame(seed);
  ui.selected = null;
  save();
  $('#end').hidden = true;
  render();
}

// ------------------------------------------------------------------ rendering

const canvas = $<HTMLCanvasElement>('#map');
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

function lastNewsFlooded(state: FarmState): boolean {
  return state.news.some((n) => n.turn === state.turn && n.title === 'River floods');
}

function drawMap(): void {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = (width * MAP_HEIGHT) / MAP_WIDTH;
  if (canvas.width !== Math.round(width * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  ctx.setTransform(canvas.width / MAP_WIDTH, 0, 0, canvas.height / MAP_HEIGHT, 0, 0);
  drawFarm(ctx, ui.state, { selected: ui.selected, hover: ui.hover, flooded: lastNewsFlooded(ui.state) });
}

function render(): void {
  renderHeader();
  renderField();
  renderStock();
  renderFarm();
  renderPrices();
  renderNews();
  renderLedger();
  renderEndButton();
  drawMap();
}

function chip(label: string, value: string, tone = ''): string {
  return `<div class="chip ${tone}"><span>${label}</span><strong>${value}</strong></div>`;
}

function renderHeader(): void {
  const s = ui.state;
  const headroom = MONEY.overdraftLimit + s.cash;
  $('#season').textContent =
    `${seasonLabel(s)} · season ${Math.min(s.turn + 1, START.turns)} of ${START.turns}`;
  $('#stats').innerHTML = [
    chip('Cash', money(s.cash), s.cash < 0 ? 'bad' : ''),
    chip('Overdraft left', money(headroom), headroom < 60_000 ? 'bad' : ''),
    chip('Loan', money(s.loan)),
    chip('Net worth', money(netWorth(s))),
    chip('Soil', `${Math.round(averageSoil(s))}/100`, averageSoil(s) < 40 ? 'bad' : ''),
    chip('Nature', `${biodiversity(s)}/100`),
  ].join('');
  $('#mute').textContent = ui.muted ? 'Sound off' : 'Sound on';
}

function marginPerHa(field: Field, crop: Crop): number {
  const spec = CROPS[crop];
  const commodity = spec.commodity;
  const output = commodity ? expectedYield(field, crop) * ui.state.prices[commodity] : 0;
  const payment = crop === 'wildflowerMargin' ? SCHEMES.marginPaymentPerHa : 0;
  return output + payment - variableCostPerHa(crop, ui.state.prices);
}

function renderField(): void {
  const panel = $('#field');
  const field = ui.state.fields.find((f) => f.id === ui.selected);
  if (!field) {
    panel.innerHTML = `<h2>Fields</h2><p class="hint">Click a field on the map to plan its crop. ${
      ui.state.season === 'autumn'
        ? 'Autumn is when you choose next year’s crops. Winter crops are sown now, spring crops wait for spring.'
        : 'Spring crops on undrilled fields can still be changed until they are sown.'
    }</p>${planSummary()}`;
    return;
  }
  const history = field.history.map((c) => CROPS[c].short).join(' → ') || 'none';
  const options = PLANTABLE.map((crop) => {
    const problem = canPlant(ui.state, field, crop);
    const margin = marginPerHa(field, crop);
    const chosen = field.crop === crop;
    const detail =
      crop === 'grassLey'
        ? `spring sown · ${money(-variableCostPerHa(crop, ui.state.prices))}/ha to sow · grazes ${LIVESTOCK.ewes.perHa} ewes or ${LIVESTOCK.cows.perHa} cows a ha`
        : `${CROPS[crop].sown === 'none' ? '' : `${CROPS[crop].sown} sown · `}est. ${money(margin)}/ha · ${money(margin * field.hectares)}`;
    return `<button class="crop ${chosen ? 'chosen' : ''}" data-plant="${crop}" ${problem ? `disabled title="${esc(problem)}"` : ''}>
      <span>${CROPS[crop].label}</span>
      <small>${detail}</small>
    </button>`;
  }).join('');
  panel.innerHTML = `
    <h2>${esc(field.name)} <small>${field.hectares} ha${field.floodProne ? ' · floods' : ''}</small></h2>
    <div class="bar" title="Soil health"><i style="width:${field.soil}%"></i><span>Soil ${Math.round(field.soil)}/100</span></div>
    <p class="hint">Previous crops: ${esc(history)}. ${
      field.crop
        ? `Planned: <b>${CROPS[field.crop].label}</b>${field.drilled ? ' (in the ground)' : ''}.`
        : 'No plan yet.'
    }</p>
    ${field.owned && field.crop !== 'solar' ? `<div class="crops">${options}</div>` : ''}
    <p class="hint small">Estimates use today’s prices and costs and an average year. Margins exclude fixed costs (${money(MONEY.fixedCostPerHa)}/ha a year).</p>
    <div class="row">
      <button data-solar="${field.id}" ${field.owned && field.crop !== 'solar' ? '' : 'disabled'}>Lease for solar (${money(SCHEMES.solarRentPerHa)}/ha/yr after ${SCHEMES.solarLeadSeasons} seasons)</button>
      <button data-sell="${field.id}" class="danger" ${field.owned ? '' : 'disabled'}>Sell field (${money(field.hectares * MONEY.landValuePerHa)})</button>
    </div>`;
}

function planSummary(): string {
  const rows = ui.state.fields
    .filter((f) => f.owned)
    .map(
      (f) =>
        `<li data-select="${f.id}"><span>${esc(f.name)}</span><span>${f.crop ? CROPS[f.crop].short : '<em>no plan</em>'}</span></li>`,
    )
    .join('');
  return `<ul class="plan">${rows}</ul>`;
}

/** Why the engine would refuse a decision now, or '' if it would allow it. */
function refusal(decision: Decision): string {
  const result = decide(ui.state, decision);
  return result.ok ? '' : result.reason;
}

const disabledWhen = (why: string): string => (why ? `disabled title="${esc(why)}"` : '');

function buyButtons(kind: Livestock): string {
  const s = ui.state;
  const spec = LIVESTOCK[kind];
  const space = kind === 'dairy' ? DAIRY.capacity - s.stock.dairy : Number.POSITIVE_INFINITY;
  const buying = Math.min(spec.batch, stockRoom(s, kind), space) || spec.batch;
  const why = refusal({ kind: 'buyStock', stock: kind, head: buying });
  const selling = Math.min(spec.batch, s.stock[kind]) || spec.batch;
  return `<div class="seg"><button data-buy="${kind}" data-head="${buying}" ${disabledWhen(why)}>+${buying}</button><button data-sellstock="${kind}" data-head="${selling}" ${s.stock[kind] === 0 ? 'disabled' : ''}>−${selling}</button></div>`;
}

function stockRow(kind: Livestock): string {
  const s = ui.state;
  const spec = LIVESTOCK[kind];
  const product = s.prices[spec.product];
  return `<div class="action"><div><b>${spec.label}: ${s.stock[kind]}</b><small>${spec.young[0]?.toUpperCase()}${spec.young.slice(1)} sold in ${spec.saleSeason} at about ${money(product)} each. Buy at ${money(spec.buyPrice)}, sell at ${money(spec.sellPrice)}.</small></div>
    ${buyButtons(kind)}</div>`;
}

function dairyRows(): string {
  const s = ui.state;
  const unit = s.dairyUnit;
  if (unit === null) {
    const build = (b: DairyBuild) =>
      `<button data-dairy="${b}">${DAIRY.builds[b].label} ${money(DAIRY.builds[b].cost)}</button>`;
    return `<div class="action"><div><b>Dairy</b><small>Convert the buildings to a parlour, housing and slurry store for ${DAIRY.capacity} cows, ready in ${DAIRY.leadSeasons} seasons. The bank lends ${money(DAIRY.capitalLoan)} more for it. A basic conversion skimps on slurry storage and risks enforcement.</small></div>
      <div class="seg stack">${build('full')}${build('basic')}</div></div>`;
  }
  if (!dairyReady(s)) {
    const left = unit.readyFrom - s.turn;
    return `<div class="action"><div><b>Dairy unit</b><small>${DAIRY.builds[unit.build].label} under way: ready in ${left} season${left === 1 ? '' : 's'}.</small></div></div>`;
  }
  const contract = (c: MilkContract, label: string) =>
    `<button data-contract="${c}" class="${s.milkContract === c ? 'chosen' : ''}" ${disabledWhen(s.milkContract === c ? '' : refusal({ kind: 'milkContract', contract: c }))}>${label}</button>`;
  const litres = (s.stock.dairy * DAIRY.litresPerYear) / 4;
  return `<div class="action"><div><b>Dairy cows: ${s.stock.dairy} of ${DAIRY.capacity}</b><small>${
    s.stock.dairy > 0
      ? `${Math.round(litres).toLocaleString('en-GB')} litres a season at ${(milkPrice(s) * 100).toFixed(1)}p. `
      : ''
  }Costs about ${money(dairyCostPerCow(s))} a cow a year. Buy at ${money(LIVESTOCK.dairy.buyPrice)}, sell at ${money(LIVESTOCK.dairy.sellPrice)}.${
    unit.build === 'basic' ? ' Basic slurry store.' : ''
  }</small></div>${buyButtons('dairy')}</div>
    <div class="action"><div><b>Milk contract</b><small>Standard follows the market. Aligned pays on feed costs, for higher standards (${money(DAIRY.aligned.extraCostPerCow)} a cow a year). Changes at the autumn review.</small></div>
      <div class="seg">${contract('standard', 'Standard')}${contract('aligned', 'Aligned')}</div></div>`;
}

function renderStock(): void {
  const s = ui.state;
  const grass = grazingHa(s);
  const need = grazingNeedHa(s);
  const short = need - grass > 0.01;
  $('#stock').innerHTML = `
    <h2>Livestock</h2>
    ${stockRow('ewes')}
    ${stockRow('cows')}
    ${dairyRows()}
    <p class="hint small ${short ? 'bad' : ''}">${
      grass === 0 && need === 0
        ? 'Sow a grass ley on a field to graze sheep or cattle. Breeding stock are bought at the autumn sales.'
        : `Grass: ${grass} ha established, ${need.toFixed(1)} ha grazed.${
            short ? ` Short of grass: buying in feed at ${money(GRAZING.shortfallPerHa)}/ha a season.` : ''
          }`
    }</p>`;
}

function renderFarm(): void {
  const s = ui.state;
  const tax = inheritanceTax(s);
  const forward = [0, 0.25, 0.5]
    .map(
      (share) =>
        `<button data-forward="${share}" class="${s.forwardShare === share ? 'chosen' : ''}" ${s.season === 'summer' ? 'disabled' : ''}>${share * 100}%</button>`,
    )
    .join('');
  $('#farm').innerHTML = `
    <h2>The business</h2>
    <div class="action"><div><b>Sell forward</b><small>Fix today’s price for part of the coming harvest.</small></div><div class="seg">${forward}</div></div>
    <div class="action"><div><b>Bank loan</b><small>${money(s.loan)} of ${money(loanLimit(s))} at ${(MONEY.loanRate * 100).toFixed(1)}%. Overdraft costs ${(MONEY.overdraftRate * 100).toFixed(1)}%.</small></div>
      <div class="seg"><button data-borrow="25000">+£25k</button><button data-repay="25000">−£25k</button></div></div>
    <div class="action"><div><b>Farm shop</b><small>${s.farmShop ? 'Open. Busiest at Christmas.' : `Costs ${money(FARM_SHOP.setupCost)} to set up.`}</small></div>
      <button data-shop ${s.farmShop ? 'disabled' : ''}>${s.farmShop ? 'Open' : 'Open shop'}</button></div>
    <div class="action"><div><b>Succession</b><small>${
      s.successionDone
        ? s.taxYearsLeft > 0
          ? `Inheritance tax: ${money(s.taxInstalment)} a year, ${s.taxYearsLeft} years left.`
          : 'The farm has passed on.'
        : `If the farm passed on today: ${money(tax)} inheritance tax.${s.successionPlanned ? ' Planned.' : ''}`
    }</small></div>
      <button data-succession ${s.successionPlanned || s.successionDone ? 'disabled' : ''}>${s.successionPlanned ? 'Planned' : `Plan (${money(SUCCESSION.planningCost)})`}</button></div>
    <p class="hint small">SFI is ${s.sfiOpen ? '<b>open</b> to new wildflower margins' : '<b>closed</b> to new applicants'}.</p>`;
}

function renderPrices(): void {
  const p = ui.state.prices;
  const index = (n: number) => `<b class="${n > 1.15 ? 'bad' : ''}">${Math.round(n * 100)}</b>`;
  $('#prices').innerHTML = `<h2>Markets</h2><div class="prices">
    <span>Wheat <b>${money(p.wheat)}/t</b></span><span>Barley <b>${money(p.barley)}/t</b></span>
    <span>Rape <b>${money(p.rape)}/t</b></span><span>Beans <b>${money(p.beans)}/t</b></span>
    <span>Lambs <b>${money(p.lamb)}/head</b></span><span>Calves <b>${money(p.calf)}/head</b></span>
    <span>Milk <b>${(p.milk * 100).toFixed(1)}p/litre</b></span><span></span>
    <span>Fertiliser ${index(p.fertiliserIndex)}</span><span>Fuel ${index(p.fuelIndex)}</span></div>`;
}

function newsCard(n: NewsItem): string {
  return `<article class="news ${n.tone}"><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p>${
    n.context ? `<p class="context">${esc(n.context)}</p>` : ''
  }</article>`;
}

function renderNews(): void {
  const recent = [...ui.state.news].reverse().slice(0, 12);
  $('#news').innerHTML =
    `<h2>News</h2>${recent.map(newsCard).join('') || '<p class="hint">Quiet so far.</p>'}`;
}

function renderLedger(): void {
  const last = ui.state.history.at(-1);
  if (!last || last.ledger.length === 0) {
    $('#ledger').innerHTML =
      '<h2>Last season</h2><p class="hint">Nothing yet. End the season to see the money move.</p>';
    return;
  }
  const net = last.ledger.reduce((sum, l) => sum + l.amount, 0);
  $('#ledger').innerHTML = `<h2>Last season <small>${money(net)}</small></h2><ul class="ledger">${last.ledger
    .map(
      (l) =>
        `<li class="${l.amount < 0 ? 'out' : 'in'}"><span>${esc(l.label)}</span><span>${money(l.amount)}</span></li>`,
    )
    .join('')}</ul>`;
}

function renderEndButton(): void {
  const s = ui.state;
  const unplanned = s.season === 'autumn' ? s.fields.filter((f) => f.owned && f.crop === null).length : 0;
  const button = $<HTMLButtonElement>('#next');
  button.disabled = s.status !== 'playing';
  button.textContent = s.status === 'playing' ? `End ${s.season}` : 'Game over';
  $('#warning').textContent =
    unplanned > 0
      ? `${unplanned} field${unplanned > 1 ? 's have' : ' has'} no plan and will be left fallow.`
      : '';
}

// ------------------------------------------------------------------ end of game

function showEnd(): void {
  const s = ui.state;
  const start = s.history[0];
  const won = s.status === 'finished';
  $('#end-title').textContent = won ? 'You made it to 2029' : 'The farm is sold';
  $('#end-body').innerHTML = `
    <p>${
      won
        ? `Home Farm is still in the family after five harvests. Cash ${money(s.cash)}, loan ${money(s.loan)}.`
        : `In ${seasonLabel(s)} the bank called in the overdraft. ${esc(bankruptHint(s))}`
    }</p>
    <div class="scores">
      ${chip('Net worth', `${money(netWorth(s))} (${money(netWorth(s) - (start?.netWorth ?? 0))})`)}
      ${chip('Soil', `${Math.round(averageSoil(s))}/100`)}
      ${chip('Nature', `${biodiversity(s)}/100`)}
      ${chip('Land kept', `${s.fields.filter((f) => f.owned).reduce((a, f) => a + f.hectares, 0)} ha`)}
    </div>
    <canvas id="chart" width="560" height="200" aria-label="Cash over the game"></canvas>
    <p class="hint small">Seed ${s.seed}. Share this farm: <a href="#seed=${s.seed}">${location.origin}${location.pathname}#seed=${s.seed}</a></p>`;
  $('#end').hidden = false;
  drawChart($<HTMLCanvasElement>('#chart'), s);
}

function bankruptHint(s: FarmState): string {
  if (s.taxYearsLeft > 0) return 'Inheritance tax instalments on top of thin margins were too much.';
  const diversified =
    s.stock.ewes + s.stock.cows + s.stock.dairy > 0 ||
    s.fields.some((f) => f.owned && (f.crop === 'wildflowerMargin' || f.crop === 'solar'));
  if (!diversified)
    return 'Without the old payments, cropping alone did not cover the bills. Diversifying or schemes might have.';
  return 'A run of bad seasons emptied the bank.';
}

function drawChart(chart: HTMLCanvasElement, s: FarmState): void {
  const c = chart.getContext('2d');
  if (!c) return;
  const values = s.history.map((r) => r.cash);
  const min = Math.min(-MONEY.overdraftLimit, ...values);
  const max = Math.max(...values, 100_000);
  const x = (i: number) => 30 + (i * (chart.width - 40)) / Math.max(1, values.length - 1);
  const y = (v: number) => 10 + ((max - v) * (chart.height - 30)) / (max - min);
  c.fillStyle = '#f7f1df';
  c.fillRect(0, 0, chart.width, chart.height);
  c.strokeStyle = '#b8462e';
  c.setLineDash([4, 4]);
  c.beginPath();
  c.moveTo(30, y(-MONEY.overdraftLimit));
  c.lineTo(chart.width - 10, y(-MONEY.overdraftLimit));
  c.stroke();
  c.setLineDash([]);
  c.strokeStyle = '#8a8170';
  c.beginPath();
  c.moveTo(30, y(0));
  c.lineTo(chart.width - 10, y(0));
  c.stroke();
  c.strokeStyle = '#2c2a24';
  c.lineWidth = 2;
  c.beginPath();
  for (const [i, v] of values.entries()) {
    if (i === 0) c.moveTo(x(i), y(v));
    else c.lineTo(x(i), y(v));
  }
  c.stroke();
  c.fillStyle = '#2c2a24';
  c.font = '12px Georgia, serif';
  c.fillText('Cash', 34, 22);
  c.fillStyle = '#b8462e';
  c.fillText('Overdraft limit', 34, y(-MONEY.overdraftLimit) - 4);
}

// ------------------------------------------------------------------ feedback

function toast(message: string): void {
  const el = $('#toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(Number(el.dataset.timer));
  el.dataset.timer = String(window.setTimeout(() => (el.hidden = true), 3200));
}

function flash(): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  canvas.classList.remove('turn');
  void canvas.offsetWidth;
  canvas.classList.add('turn');
}

// ------------------------------------------------------------------ input

function mapPoint(event: MouseEvent): [number, number] {
  const rect = canvas.getBoundingClientRect();
  return [
    ((event.clientX - rect.left) * MAP_WIDTH) / rect.width,
    ((event.clientY - rect.top) * MAP_HEIGHT) / rect.height,
  ];
}

/** Ploughing up grazed grass leaves the stock short: check first. */
function ploughingOk(fieldId: string, crop: Crop): boolean {
  const field = ui.state.fields.find((f) => f.id === fieldId);
  if (field?.crop !== 'grassLey' || !field.drilled || crop === 'grassLey') return true;
  const spare = grazingHa(ui.state) - field.hectares - grazingNeedHa(ui.state);
  return (
    spare >= 0 ||
    confirm('Ploughing this ley leaves your stock short of grass, so you will buy in feed. Plough it?')
  );
}

canvas.addEventListener('click', (event) => {
  ui.selected = fieldAt(mapPoint(event));
  sounds.click();
  render();
});

canvas.addEventListener('mousemove', (event) => {
  const hover = fieldAt(mapPoint(event));
  if (hover !== ui.hover) {
    ui.hover = hover;
    canvas.style.cursor = hover ? 'pointer' : 'default';
    drawMap();
  }
});

document.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>(
    '[data-plant],[data-forward],[data-borrow],[data-repay],[data-shop],[data-succession],[data-solar],[data-sell],[data-select],[data-buy],[data-sellstock],[data-dairy],[data-contract]',
  );
  if (!target) return;
  const d = target.dataset;
  if (d.plant && ui.selected) {
    if (!ploughingOk(ui.selected, d.plant as Crop)) return;
    act({ kind: 'plant', fieldId: ui.selected, crop: d.plant as Crop }, sounds.plant);
  } else if (d.buy) {
    const kind = d.buy as Livestock;
    act({ kind: 'buyStock', stock: kind, head: Number(d.head) }, kind === 'ewes' ? sounds.sheep : sounds.cow);
  } else if (d.dairy) {
    const build = d.dairy as DairyBuild;
    if (
      confirm(
        `Convert the buildings for dairy (${DAIRY.builds[build].label}, ${money(DAIRY.builds[build].cost)})? It cannot be undone.`,
      )
    )
      act({ kind: 'buildDairy', build });
  } else if (d.contract) {
    act({ kind: 'milkContract', contract: d.contract as MilkContract });
  } else if (d.sellstock)
    act({ kind: 'sellStock', stock: d.sellstock as Livestock, head: Number(d.head) }, sounds.coin);
  else if (d.forward !== undefined) act({ kind: 'forwardSell', share: Number(d.forward) });
  else if (d.borrow) act({ kind: 'borrow', amount: Number(d.borrow) }, sounds.coin);
  else if (d.repay) act({ kind: 'repay', amount: Number(d.repay) });
  else if (d.shop !== undefined) act({ kind: 'openFarmShop' });
  else if (d.succession !== undefined) act({ kind: 'planSuccession' });
  else if (d.solar && confirm('A solar lease takes the field out of farming for decades. Lease it?'))
    act({ kind: 'solarLease', fieldId: d.solar });
  else if (d.sell && confirm('Selling land raises cash now but the farm gets smaller for good. Sell?'))
    act({ kind: 'sellField', fieldId: d.sell }, sounds.coin);
  else if (d.select) {
    ui.selected = d.select;
    render();
  }
});

$('#next').addEventListener('click', nextSeason);
$('#new').addEventListener('click', () => {
  if (ui.state.status !== 'playing' || confirm('Start a new farm? This one will be lost.')) restart();
});
$('#again').addEventListener('click', () => restart());
$('#mute').addEventListener('click', () => {
  ui.muted = !ui.muted;
  setMuted(ui.muted);
  localStorage.setItem('hedgerow-muted', ui.muted ? '1' : '0');
  renderHeader();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    ui.selected = null;
    render();
  }
});
window.addEventListener('hashchange', () => {
  const seed = seedFromUrl();
  if (seed !== null) restart(seed);
  else if (isDemo()) {
    ui.state = demoFarm();
    ui.selected = null;
    $('#end').hidden = true;
    render();
  }
});
new ResizeObserver(() => drawMap()).observe(canvas);

render();
if (ui.state.status !== 'playing') showEnd();
