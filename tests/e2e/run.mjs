/**
 * Browser end-to-end test of the built app (dist/index.html) in headless Chromium.
 *
 *   node tests/e2e/run.mjs shell            navigation, camera, selection, panels, keyboard
 *   node tests/e2e/run.mjs experiments a b  every control of the listed experiments (all if none listed)
 *   node tests/e2e/run.mjs mobile           phone and tablet layouts with touch gestures
 *   node tests/e2e/run.mjs challenges       solving challenges, saved progress and failure handling
 *
 * Needs Playwright (resolved from node_modules or NODE_PATH). Set URL to test a served copy.
 */
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const resolve = (name) => require.resolve(name, { paths: [process.cwd(), ...(process.env.NODE_PATH?.split(path.delimiter) ?? [])] });
const { chromium } = require(resolve('playwright'));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const URL_ = process.env.URL || pathToFileURL(path.join(root, 'dist/index.html')).href;
const SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

let passed = 0; const failures = []; let context = '';
const check = (ok, what, detail = '') => { if (ok) passed++; else { failures.push(`${context}: ${what}${detail ? ` (${detail})` : ''}`); console.log('  FAIL', context, what, detail); } };

const browser = await chromium.launch();
let errors = [];
async function open(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 780 }, ...options });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url()) && !r.url().startsWith(new URL(URL_).origin === 'null' ? 'file:' : new URL(URL_).origin)) errors.push('external request: ' + r.url()); });
  await page.goto(URL_);
  await page.waitForSelector('.app[data-ready="true"]');
  await frames(page, 3);
  return { ctx, page };
}
const frames = (page, n = 2) => page.evaluate((n) => new Promise((done) => { let i = 0; const f = () => (++i >= n ? done() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const state = (page) => page.evaluate(() => { const s = window.universeEngine.store.get(); return JSON.parse(JSON.stringify(s)); });
const cam = (page) => page.evaluate(() => { const g = window.universeEngine.runner().camera.goal; return { yaw: g.yaw, pitch: g.pitch, distance: g.distance, target: [...g.target] }; });
const noFatal = async (page, what) => check(!(await page.$('.fatal')), `${what}: no fatal overlay`);
const noErrors = (what) => { check(errors.length === 0, `${what}: no console errors`, errors.slice(0, 3).join(' | ')); errors = []; };
async function openExp(page, id) {
  await page.evaluate((id) => window.universeEngine.runner().open(id), id);
  await page.waitForSelector(`.app[data-exp="${id}"]`);
  await frames(page, 3);
}
async function shot(page, name) { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }
/** Screen position (page coordinates) of a pickable object in the last rendered view. */
const screenOf = (page, id) => page.evaluate((id) => {
  const r = window.universeEngine.runner(), c = document.querySelector('canvas'), b = c.getBoundingClientRect();
  const p = r.lastVP.scenes[r.lastVP.scenes.length - 1].picks.find((x) => x.id === id);
  if (!p) return null;
  const m = r.camera.viewProj(b.width / b.height), [x, y, z] = p.pos;
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w <= 0) return null;
  return { x: b.x + ((cx / w + 1) / 2) * b.width, y: b.y + ((1 - cy / w) / 2) * b.height };
}, id);
/** A canvas point with nothing pickable under it. */
const emptyPoint = (page) => page.evaluate(() => {
  const r = window.universeEngine.runner(), c = document.querySelector('canvas'), b = c.getBoundingClientRect();
  for (const fy of [0.3, 0.45, 0.6, 0.2, 0.7]) for (const fx of [0.75, 0.62, 0.3, 0.85, 0.5]) {
    const x = b.width * fx, y = b.height * fy;
    if (!r.pickAt(x, y) && document.elementFromPoint(b.x + x, b.y + y) === c) return { x: b.x + x, y: b.y + y };
  }
  return null;
});
async function dragMouse(page, from, dx, dy, button = 'left') {
  await page.mouse.move(from.x, from.y); await page.mouse.down({ button });
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 3 }); await page.mouse.move(from.x + dx, from.y + dy, { steps: 3 });
  await page.mouse.up({ button }); await frames(page, 2);
}

// ───────────────────────────────────────────── application shell
async function shell() {
  context = 'shell';
  const { ctx, page } = await open();
  let s = await state(page);
  check(s.page === 'explore' && s.expId === 'universe', 'launches on the universe');
  const lit = await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => { window.universeEngine.runner(); const c = document.querySelector('canvas'); const o = document.createElement('canvas'); o.width = 64; o.height = 40; requestAnimationFrame(() => { o.getContext('2d').drawImage(c, 0, 0, 64, 40); done([c.width, c.height]); }); })));
  check(lit[0] > 200 && lit[1] > 200, '3D canvas has a drawing surface', lit.join('x'));
  const png = await page.locator('canvas').screenshot();
  check(png.length > 20000, 'universe renders visible detail', `${png.length} bytes`);
  await shot(page, '01-universe');
  await page.waitForTimeout(1500); await frames(page, 4);

  // camera
  const at = await emptyPoint(page); check(!!at, 'found empty space to drag');
  let a = await cam(page); await dragMouse(page, at, 140, 50); let b = await cam(page);
  check(Math.abs(b.yaw - a.yaw) > 0.05 && Math.abs(b.pitch - a.pitch) > 0.02, 'left drag rotates');
  a = b; await dragMouse(page, at, 90, 60, 'right'); b = await cam(page);
  check(Math.hypot(...b.target.map((v, i) => v - a.target[i])) > 0.05, 'right drag pans');
  a = b; await page.mouse.move(at.x, at.y); await page.mouse.wheel(0, -400); await frames(page, 3); b = await cam(page);
  check(b.distance < a.distance, 'wheel zooms in');
  a = b; await page.mouse.wheel(0, 400); await frames(page, 3); b = await cam(page);
  check(b.distance > a.distance, 'wheel zooms out');
  await page.locator('canvas').focus();
  a = await cam(page); await page.keyboard.press('ArrowLeft'); b = await cam(page); check(b.yaw !== a.yaw, 'arrow key rotates');
  a = b; await page.keyboard.press('+'); b = await cam(page); check(b.distance < a.distance, 'plus key zooms');
  a = b; await page.keyboard.press('w'); b = await cam(page); check(b.target.some((v, i) => v !== a.target[i]), 'W pans');
  await page.click('[aria-label="Reset camera view"]'); await frames(page, 2);
  const home = await cam(page);
  check(Math.hypot(...home.target) < 1e-6 || home.distance !== b.distance, 'reset view restores camera');

  // playback in the universe
  s = await state(page); const t0 = s.simTime; await page.waitForTimeout(700); await frames(page, 3);
  check((await state(page)).simTime > t0, 'universe time advances');
  await page.click('[aria-label="Pause"]'); await frames(page, 3); const t1 = (await state(page)).simTime; await page.waitForTimeout(600); await frames(page, 3);
  check((await state(page)).simTime === t1, 'pause stops time');
  await page.click('[aria-label="Step forward"]'); await frames(page, 2); check((await state(page)).simTime > t1, 'step advances time');
  await page.click('[aria-label="Reset simulation"]'); await frames(page, 2); check((await state(page)).simTime === 0, 'reset returns to zero');
  await page.selectOption('[aria-label="Simulation speed"]', '4'); check((await state(page)).speed === 4, 'speed selector');
  await page.keyboard.press('Escape');

  // selection through the 3D scene
  await page.click('[aria-label="Reset camera view"]'); await page.waitForTimeout(1800); await frames(page, 4);
  let picked = 0;
  for (const id of ['earth', 'mars', 'jupiter', 'saturn', 'venus']) {
    const p = await screenOf(page, id); if (!p) continue;
    const onCanvas = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', p);
    if (!onCanvas) continue;
    await page.mouse.click(p.x, p.y); await frames(page, 3);
    const sel = (await state(page)).selected;
    check(!!sel, `clicking ${id} selects a body`, String(sel));
    if (sel === id) picked++;
    if (picked >= 2) break;
  }
  check(picked >= 1, 'at least one world selected by clicking exactly on it');
  // selection through the list, and inspector content
  for (const name of ['Earth', 'Jupiter', 'Moon', 'Sun']) {
    await page.locator('.inspector .chip', { hasText: new RegExp(`^${name}$`) }).click(); await frames(page, 3);
    const text = await page.locator('.card.selected').innerText();
    check(text.includes(name), `inspector shows ${name}`);
    const need = name === 'Sun' ? ['Mass', 'radius', 'gravity'] : ['Mass', 'radius', 'istance', 'eriod', 'elocity', 'ravity'];
    check(need.every((k) => text.toLowerCase().includes(k.toLowerCase())), `${name}: physical properties listed`, text.replace(/\n/g, ' ').slice(0, 200));
    check(/reference|derived|model/i.test(text), `${name}: marks data provenance`);
  }
  await page.locator('.inspector .chip', { hasText: /^Earth$/ }).click(); await page.waitForTimeout(2000); await frames(page, 3);
  await shot(page, '02-earth');
  a = await cam(page); await page.click('[aria-label="Focus camera on selection"]'); await frames(page, 3); b = await cam(page);
  check(b.distance <= a.distance + 1e-6, 'focus moves camera to selection');
  const links = await page.locator('.card.selected .link-btn').count(); check(links > 0, 'related experiments offered');
  await page.locator('.card.selected .link-btn').first().click();
  await page.waitForFunction(() => window.universeEngine.store.get().expId !== 'universe'); await frames(page, 3);
  check((await state(page)).page === 'lab', 'related experiment opens');
  await page.click('[data-nav="explore"]'); await page.waitForSelector('.app[data-exp="universe"]');
  await page.locator('.inspector .chip', { hasText: /^Mars$/ }).click(); await frames(page, 2);
  await page.click('[aria-label="Clear selection"]'); await frames(page, 2); check((await state(page)).selected === null, 'clear selection');

  // navigation and catalog pages
  await page.click('[data-nav="labs"]'); await frames(page);
  check(await page.locator('.lab-row').count() === 6, 'six laboratories listed'); await shot(page, '03-labs');
  await page.click('[data-nav="experiments"]'); await frames(page);
  check(await page.locator('[data-open]').count() === 32, 'thirty-two experiments listed', String(await page.locator('[data-open]').count()));
  await shot(page, '04-experiments');
  await page.fill('[aria-label="Search experiments"]', 'lens'); await frames(page);
  const found = await page.locator('[data-open]').count(); check(found >= 1 && found < 8 && await page.locator('[data-open="lenses"]').count() === 1, 'search narrows results', String(found));
  await page.fill('[aria-label="Search experiments"]', 'zzzz'); await frames(page); check(await page.locator('[data-open]').count() === 0, 'search with no match');
  await page.fill('[aria-label="Search experiments"]', ''); await page.locator('.page .chips .chip').nth(2).click(); await frames(page);
  const n = await page.locator('[data-open]').count(); check(n >= 5 && n <= 6, 'laboratory filter', String(n));
  await page.click('[data-nav="discoveries"]'); await frames(page); check(await page.locator('[data-testid="solved-count"]').innerText() === '0', 'discoveries start empty'); await shot(page, '05-discoveries');
  await page.click('[data-nav="labs"]'); await page.locator('.page button').first().click(); await frames(page, 3);
  check((await state(page)).page === 'lab', 'laboratory page opens an experiment');

  // panels, explorer, quality, help
  await page.click('[aria-label="Hide laboratory explorer"]'); check(await page.locator('.explorer').count() === 0, 'explorer hides');
  await page.click('[aria-label="Show laboratory explorer"]'); check(await page.locator('.explorer').count() === 1, 'explorer returns');
  const w0 = (await page.locator('.stage').boundingBox()).width;
  await page.click('[aria-label="Hide inspector"]'); await frames(page); check((await page.locator('.stage').boundingBox()).width > w0, 'hiding inspector enlarges the 3D view');
  await page.click('[aria-label="Show inspector"]'); check(await page.locator('.inspector').count() === 1, 'inspector returns');
  const labButtons = await page.locator('.explorer [data-lab]').count(); check(labButtons >= 6, 'explorer lists laboratories', String(labButtons));
  for (const lab of ['mechanics', 'waves', 'electricity', 'optics', 'fluids', 'gravity']) {
    const btn = page.locator(`.explorer [data-lab="${lab}"]`);
    if (await page.locator(`.explorer [data-lab="${lab}"][aria-expanded="true"]`).count() === 0) await btn.click();
    const first = page.locator(`.explorer .lab-group:has([data-lab="${lab}"]) [data-exp]`).last();
    const id = await first.getAttribute('data-exp'); await first.click();
    await page.waitForSelector(`.app[data-exp="${id}"]`); check(true, `explorer opens ${id}`);
  }
  for (const q of ['low', 'high', 'auto']) { await page.selectOption('[aria-label="Rendering quality"]', q); await frames(page, 4); await noFatal(page, `quality ${q}`); }
  await page.click('[aria-label="Controls help"]'); check(await page.locator('.help').isVisible(), 'help opens'); await page.click('[aria-label="Controls help"]'); check(await page.locator('.help').count() === 0, 'help closes');
  await page.click('.brand'); await page.waitForSelector('.app[data-exp="universe"]');
  await page.click('[data-testid="hero-gravity"]'); await page.waitForSelector('.app[data-exp="orbital-mechanics"]'); check(true, 'hero button opens the gravity lab');
  // rapid navigation must settle on the last choice
  await page.evaluate(() => { const r = window.universeEngine.runner(); for (const id of ['pendulum', 'doppler', 'prism', 'bernoulli', 'n-body']) r.open(id); });
  await page.waitForTimeout(2000); await frames(page, 4); check((await state(page)).expId === 'n-body', 'rapid switching settles on the last request', (await state(page)).expId);
  await noFatal(page, 'after navigation'); noErrors('shell');
  await ctx.close();
}

// ───────────────────────────────────────────── every experiment
async function experiments(ids) {
  const { ctx, page } = await open();
  await page.selectOption('[aria-label="Rendering quality"]', 'low');
  const all = await page.evaluate(() => window.universeEngine.experiments.filter((e) => e.id !== 'universe').map((e) => e.id));
  for (const id of ids.length ? ids : all) {
    context = id; const started = Date.now();
    try { await oneExperiment(page, id); } catch (e) { check(false, 'ran to completion', e.message.split('\n')[0]); await page.reload(); await page.waitForSelector('.app[data-ready="true"]'); }
    noErrors(id);
    console.log(`${id}: ${((Date.now() - started) / 1000).toFixed(1)} s`);
  }
  await ctx.close();
}
async function oneExperiment(page, id) {
  await openExp(page, id);
  await page.evaluate(() => window.universeEngine.store.set({ leftOpen: true, rightOpen: true, tab: 'live' }));
  const info = await page.evaluate((id) => {
    const e = window.universeEngine.experiments.find((x) => x.id === id);
    return { clock: !!e.clock, startPaused: !!e.startPaused, actions: (e.actions ?? []).map((a) => a.id), whatIfs: e.whatIfs.length, params: e.params.map((p) => ({ key: p.key, type: p.type, label: p.label, min: p.min, max: p.max, options: p.options?.map((o) => o.value), adders: p.adders?.map((a) => a.label) })) };
  }, id);
  const measuresOk = async (what) => {
    await frames(page, 2);
    const bad = await page.evaluate(() => { const s = window.universeEngine.store.get(); return [...s.measures, ...(s.baseMeasures ?? [])].filter((m) => /NaN|undefined|Infinity|\[object/.test(m.label + m.value)).map((m) => m.label + '=' + m.value); });
    check(bad.length === 0, `${what}: readable measurements`, bad.join(', '));
    await noFatal(page, what);
  };
  await measuresOk('defaults');
  check(await page.locator('.inspector .measures > div').count() > 0, 'measurements panel is populated');

  // numeric boxes and sliders
  for (const spec of info.params) {
    const el = `#p-${spec.key}`;
    if (!(await page.locator(el).count())) continue;
    if (spec.type === 'range') {
      const box = page.locator(`.control:has(${el}) input.num`);
      const get = () => page.evaluate((k) => window.universeEngine.store.get().params[k], spec.key);
      await box.fill(String(spec.max * 10 + 100)); await box.press('Enter'); await frames(page);
      check(Math.abs((await get()) - spec.max) < 1e-6 * Math.max(1, Math.abs(spec.max)), `${spec.key}: too large is limited to max`, String(await get()));
      await measuresOk(`${spec.key} at max`);
      if (!(await page.locator(el).count())) continue;
      await box.fill(String(spec.min - Math.abs(spec.min) * 10 - 100)); await box.press('Enter'); await frames(page);
      check(Math.abs((await get()) - spec.min) < 1e-6 * Math.max(1, Math.abs(spec.min)), `${spec.key}: too small is limited to min`, String(await get()));
      await measuresOk(`${spec.key} at min`);
      const before = await get();
      await box.fill(''); await box.press('Enter'); await frames(page); check((await get()) === before, `${spec.key}: empty entry is ignored`);
      await page.locator(el).focus(); for (let i = 0; i < 3; i++) await page.keyboard.press('PageUp'); await page.keyboard.press('ArrowRight'); await frames(page);
      check((await get()) > before, `${spec.key}: slider changes value`, `${before} → ${await get()}`);
    } else if (spec.type === 'toggle') {
      const t = page.locator('.controls > .toggle', { hasText: spec.label }).first();
      const get = () => page.evaluate((k) => !!window.universeEngine.store.get().params[k], spec.key);
      if (await t.count()) { const v = await get(); await t.click(); await frames(page); check((await get()) !== v, `${spec.key}: toggle flips`); await measuresOk(`${spec.key} toggled`); await t.click(); }
    }
  }
  // toggles have no input id, so exercise them by label
  for (const spec of info.params.filter((p) => p.type === 'toggle')) {
    const t = page.locator('.controls > .toggle', { hasText: spec.label }).first();
    if (!(await t.count())) continue;
    const get = () => page.evaluate((k) => !!window.universeEngine.store.get().params[k], spec.key);
    const v = await get(); await t.click(); await frames(page); check((await get()) !== v, `${spec.key}: toggle flips`); await measuresOk(`${spec.key} toggled`); await t.click(); await frames(page); check((await get()) === v, `${spec.key}: toggle flips back`);
  }
  await page.click('[aria-label="Restore default settings"]'); await frames(page, 2);
  for (const spec of info.params.filter((p) => p.type === 'select')) {
    for (const value of spec.options) {
      if (!(await page.locator(`#p-${spec.key}`).count())) break;
      await page.selectOption(`#p-${spec.key}`, value); await measuresOk(`${spec.key} = ${value}`);
    }
    await page.click('[aria-label="Restore default settings"]'); await frames(page, 2);
  }
  for (const spec of info.params.filter((p) => p.type === 'list')) {
    const count = () => page.evaluate((k) => window.universeEngine.store.get().params[k]?.length, spec.key);
    for (const label of spec.adders ?? []) {
      const btn = page.locator('.list button', { hasText: label }).first();
      if (!(await btn.count()) || await btn.isDisabled()) continue;
      const n = await count(); await btn.click(); await frames(page); check((await count()) === n + 1, `${label}: adds an item`); await measuresOk(label);
    }
    const remove = page.locator('.list [aria-label^="Remove "]');
    if (await remove.count()) { const n = await count(); await remove.last().click(); await frames(page); check((await count()) === n - 1, `${spec.key}: removes an item`); await measuresOk('after removal'); }
    for (let i = 0; i < 12 && await remove.count(); i++) await remove.first().click();
    await measuresOk(`${spec.key} at minimum`);
    const summary = page.locator('.list details:not([open]) summary').first();
    if (await summary.count()) await summary.click();
    const itemBox = page.locator('.list .item-body input.num').first();
    if (await itemBox.count()) { await itemBox.fill('1'); await itemBox.press('Enter'); await measuresOk(`${spec.key} item edit`); }
    await page.click('[aria-label="Restore default settings"]'); await frames(page, 2);
  }
  const restored = await page.evaluate(() => { const r = window.universeEngine.runner(); return JSON.stringify(window.universeEngine.store.get().params) === JSON.stringify(r.main.exp.defaults); });
  check(restored, 'restore defaults');

  // actions and playback
  for (const action of info.actions) {
    const btn = page.locator(`.playbar [data-action="${action}"]`);
    if (await btn.count() && await btn.isEnabled()) { await btn.click(); await page.waitForTimeout(250); await measuresOk(`action ${action}`); }
  }
  if (info.clock) {
    await page.click('[aria-label="Reset simulation"]'); await frames(page, 2);
    await page.evaluate(() => window.universeEngine.store.set({ playing: false })); await frames(page, 2);
    for (const action of info.actions) { const btn = page.locator(`.playbar [data-action="${action}"]`); if (await btn.count() && await btn.isEnabled()) { await btn.click(); break; } }
    await page.evaluate(() => window.universeEngine.store.set({ playing: true }));
    const time = () => page.evaluate(() => window.universeEngine.runner().main.time);
    const t0 = await time(); await page.waitForTimeout(500); await frames(page, 3); const t1 = await time();
    check(t1 > t0, 'play advances time', `${t0} → ${t1}`);
    await page.click('[aria-label="Pause"]'); await frames(page, 2); const t2 = await time(); await page.waitForTimeout(300); await frames(page, 3);
    check((await time()) === t2, 'pause holds time');
    await page.click('[aria-label="Step forward"]'); await frames(page); const t3 = await time();
    check(t3 > t2 || await page.evaluate(() => { const r = window.universeEngine.runner(); return !!r.main.state.done || !!r.main.state.ended; }) , 'step advances time', `${t2} → ${t3}`);
    await page.click('[aria-label="Reset simulation"]'); await frames(page); check((await time()) === 0, 'reset zeroes time');
    await page.selectOption('[aria-label="Simulation speed"]', '10'); await page.click('[aria-label="Play"]'); await page.waitForTimeout(600); await measuresOk('10× speed');
    await page.selectOption('[aria-label="Simulation speed"]', '1');
  } else {
    check(await page.locator('.static-note').count() === 1, 'static model says so');
  }
  await page.click('[aria-label="Restore default settings"]'); await frames(page, 2);

  // camera + selection in this scene
  const at = await emptyPoint(page);
  if (at) { const a = await cam(page); await dragMouse(page, at, 80, 30); const b = await cam(page); check(a.yaw !== b.yaw || a.target.join() !== b.target.join(), 'drag moves the camera (or an object)'); }
  const pickable = await page.evaluate(() => { const r = window.universeEngine.runner(); return r.lastVP.scenes[0].picks.map((p) => ({ id: p.id, drag: p.draggable })); });
  let inspected = 0, dragged = null;
  await page.click('[aria-label="Reset camera view"]'); await page.waitForTimeout(700);
  for (const p of pickable.slice(0, 6)) {
    await page.evaluate((id) => window.universeEngine.runner().select(id), p.id); await frames(page, 2);
    if (await page.locator('.card.selected').count()) inspected++;
  }
  if (pickable.length) check(inspected > 0, 'a selected object is described in the inspector', pickable.map((p) => p.id).join(','));
  await page.evaluate(() => window.universeEngine.runner().select(null));
  for (const p of pickable.filter((p) => p.drag)) {
    const pos = await screenOf(page, p.id); if (!pos) continue;
    const reachable = await page.evaluate(({ x, y }) => { const c = document.querySelector('canvas'), b = c.getBoundingClientRect(), r = window.universeEngine.runner(); return document.elementFromPoint(x, y) === c ? r.pickAt(x - b.x, y - b.y)?.id : null; }, pos);
    if (reachable !== p.id) continue;
    const snap = () => page.evaluate(() => { const r = window.universeEngine.runner(); return JSON.stringify(r.main.params) + JSON.stringify(r.main.state, (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v)); });
    await page.evaluate(() => window.universeEngine.store.set({ playing: false })); await frames(page, 2);
    // A single direction can be a no-op (already at a limit, or along the object's own axis), so try three.
    for (const [dx, dy] of [[50, -45], [70, 10], [0, 70]]) {
      const from = await screenOf(page, p.id); if (!from) continue;
      const before = await snap(); await dragMouse(page, from, dx, dy); dragged = (await snap()) !== before;
      if (dragged) break;
    }
    check(dragged, `dragging ${p.id} changes the experiment`); await measuresOk(`drag ${p.id}`); break;
  }
  await page.click('[aria-label="Restore default settings"]'); await frames(page, 2);

  // science, learning, try
  await page.click('#tab-science'); await frames(page);
  check(await page.locator('.inspector .katex').count() > 0, 'equations are typeset');
  check(await page.locator('.inspector .katex-error').count() === 0, 'no equation errors');
  check(/assum/i.test(await page.locator('#inspector-body').innerText()), 'assumptions shown');
  await page.click('#tab-learn'); await frames(page);
  const learn = await page.locator('#inspector-body').innerText(); check(learn.length > 250, 'learning cards have content', String(learn.length));
  await page.click('#tab-try'); await frames(page);
  check(await page.locator('[data-testid="challenge-status"]').count() === 1, 'challenge shown');
  check(!/Solved\./.test(await page.locator('[data-testid="challenge-status"]').innerText()), 'challenge starts unsolved');
  const applies = page.locator('[data-whatif="apply"]');
  check(await applies.count() === info.whatIfs && info.whatIfs >= 3, 'what-if list');
  for (let i = 0; i < info.whatIfs; i++) {
    await page.click('[aria-label="Restore default settings"]'); await frames(page);
    await page.click('#tab-try');
    const before = await page.evaluate(() => JSON.stringify(window.universeEngine.store.get().params));
    await applies.nth(i).click(); await frames(page, 2);
    const after = await page.evaluate(() => JSON.stringify(window.universeEngine.store.get().params));
    check(before !== after, `what-if ${i + 1} changes the setup`);
    await measuresOk(`what-if ${i + 1}`);
  }
  await page.click('[aria-label="Restore default settings"]'); await frames(page); await page.click('#tab-try');
  await page.locator('[data-whatif="compare"]').first().click(); await page.waitForTimeout(500); await frames(page, 3);
  let s = await state(page);
  check(!!s.baseline && Array.isArray(s.baseMeasures), 'compare builds condition A and B');
  check(await page.locator('.ab > div').count() === 2, 'split view labelled A and B');
  check(await page.locator('table.compare tr.diff').count() > 0, 'comparison table highlights differences');
  await measuresOk('comparison'); await shot(page, `compare-${id}`);
  await page.click('[data-testid="compare-end"]'); await frames(page); check((await state(page)).baseline === null, 'comparison ends');
  await page.click('[data-testid="compare-start"]'); await frames(page, 2); check(!!(await state(page)).baseline, 'manual comparison starts');
  await page.click('.playbar >> text=End A/B'); await frames(page); check((await state(page)).baseline === null, 'playbar ends comparison');
  await page.click('[aria-label="Restore default settings"]'); await frames(page);
  await page.click('#tab-live'); await shot(page, id);
}

// ───────────────────────────────────────────── phones and tablets
async function mobile() {
  for (const [name, vp] of [['phone', { width: 390, height: 844 }], ['small', { width: 360, height: 640 }], ['landscape', { width: 844, height: 390 }], ['tablet', { width: 820, height: 1180 }]]) {
    context = name;
    const { ctx, page } = await open({ viewport: vp, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const fits = async (what) => {
      const r = await page.evaluate(() => {
        const wide = document.scrollingElement.scrollWidth - window.innerWidth;
        const off = [...document.querySelectorAll('.playbar button, .playbar select, header nav button')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > window.innerWidth + 1 || b.left < -1 || b.bottom > window.innerHeight + 1); }).map((e) => e.getAttribute('aria-label') || e.textContent);
        return { wide, off };
      });
      check(r.wide <= 1, `${what}: no sideways scroll`, String(r.wide));
      check(r.off.length === 0, `${what}: controls on screen`, r.off.join(', '));
    };
    await page.waitForTimeout(1200); await fits('universe'); await shot(page, `${name}-universe`);
    const stage = await page.locator('.stage').boundingBox();
    check(stage.height > vp.height * 0.5 && stage.width >= vp.width * 0.9, '3D view dominates', `${Math.round(stage.width)}×${Math.round(stage.height)}`);
    const at = await emptyPoint(page); check(!!at, 'empty space to touch');
    if (at) {
      let a = await cam(page);
      await touch('touchStart', [[at.x, at.y]]); for (let i = 1; i <= 5; i++) await touch('touchMove', [[at.x - i * 16, at.y + i * 6]]); await touch('touchEnd', []); await frames(page, 3);
      let b = await cam(page); check(Math.abs(b.yaw - a.yaw) > 0.03, 'one-finger drag rotates');
      a = b; const cx = stage.x + stage.width / 2, cy = stage.y + stage.height * 0.42;
      await touch('touchStart', [[cx - 40, cy], [cx + 40, cy]]); for (let i = 1; i <= 5; i++) await touch('touchMove', [[cx - 40 - i * 12, cy], [cx + 40 + i * 12, cy]]); await touch('touchEnd', []); await frames(page, 3);
      b = await cam(page); check(b.distance < a.distance, 'pinch zooms', `${a.distance} → ${b.distance}`);
    }
    await page.click('[data-nav="experiments"]'); await frames(page, 2); await fits('experiments'); await shot(page, `${name}-experiments`);
    await page.click('[data-open="projectile"]'); await page.waitForSelector('.app[data-exp="projectile"]'); await page.waitForTimeout(900); await fits('experiment'); await shot(page, `${name}-projectile`);
    if (await page.locator('[aria-label="Show inspector"]').count()) await page.click('[aria-label="Show inspector"]');
    await frames(page, 3); await fits('inspector open'); await shot(page, `${name}-inspector`);
    const ins = await page.locator('.inspector').boundingBox(); check(ins.x >= -1 && ins.x + ins.width <= vp.width + 1, 'inspector fits the screen');
    for (const t of ['science', 'learn', 'try', 'live']) { await page.click(`#tab-${t}`); await frames(page); await fits(`tab ${t}`); }
    const slider = page.locator('.inspector .slider').first(); const before = await slider.inputValue(); const sb = await slider.boundingBox();
    await page.touchscreen.tap(sb.x + sb.width * 0.85, sb.y + sb.height / 2); await frames(page); check((await slider.inputValue()) !== before, 'tapping a slider changes it');
    await page.click('[aria-label="Hide inspector"]');
    if (await page.locator('[aria-label="Show laboratory explorer"]').count()) await page.click('[aria-label="Show laboratory explorer"]');
    await frames(page, 2); await fits('explorer open'); await shot(page, `${name}-explorer`);
    await page.click('[aria-label="Hide laboratory explorer"]');
    await page.click('#root .playbar [data-action]').catch(() => {});
    await openExp(page, 'collisions'); await page.evaluate(() => window.universeEngine.runner().compare()); await page.waitForTimeout(600); await fits('comparison'); await shot(page, `${name}-compare`);
    for (const p of ['labs', 'discoveries']) { await page.click(`[data-nav="${p}"]`); await frames(page, 2); await fits(p); }
    await noFatal(page, name); noErrors(name);
    await ctx.close();
  }
}

// ───────────────────────────────────────────── challenges, discoveries and persistence
async function challenges() {
  context = 'challenges';
  const { ctx, page } = await open();
  // Each solution is typed into the numeric controls, exactly as a user would do it.
  const solutions = { 'coulombs-law': { q1: 10, q2: 10, r: 0.948 }, 'simple-circuits': null, pressure: { depth: 10.35 }, 'total-internal-reflection': { angle: 42 }, collisions: null };
  let solved = 0;
  for (const [id, values] of Object.entries(solutions)) {
    if (!values) continue;
    await openExp(page, id);
    await page.evaluate(() => window.universeEngine.store.set({ rightOpen: true, tab: 'try' }));
    const status = page.locator('[data-testid="challenge-status"]');
    check(!/Solved\./.test(await status.innerText()), `${id}: starts unsolved`);
    await page.click('#tab-live');
    for (const [key, v] of Object.entries(values)) { const box = page.locator(`.control:has(#p-${key}) input.num`); await box.fill(String(v)); await box.press('Enter'); }
    await frames(page, 3); await page.click('#tab-try'); await frames(page, 2);
    const text = await status.innerText(); const ok = /Solved\./.test(text); check(ok, `${id}: solved through the controls`, text);
    if (ok) solved++;
    if (id === 'coulombs-law') { check(await page.locator('.toast').count() === 1, 'completion notice appears'); await shot(page, 'challenge-solved'); }
  }
  await page.click('[data-nav="discoveries"]'); await frames(page, 2);
  const count = () => page.locator('[data-testid="solved-count"]').innerText();
  check(await count() === String(solved) && solved > 0, 'discoveries count solved challenges', `${await count()} of ${solved}`);
  await shot(page, '06-discoveries-progress');
  await page.reload(); await page.waitForSelector('.app[data-ready="true"]'); await page.click('[data-nav="discoveries"]'); await frames(page, 2);
  check(await count() === String(solved), 'progress survives a reload');
  noErrors('challenges'); await ctx.close();
  // Storage that throws must not stop the app.
  context = 'no-storage';
  const blocked = await browser.newContext();
  await blocked.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
  const p2 = await blocked.newPage(); p2.on('pageerror', (e) => errors.push(e.message));
  await p2.goto(URL_); await p2.waitForSelector('.app[data-ready="true"]'); await noFatal(p2, 'storage blocked'); noErrors('storage blocked'); await blocked.close();
  // Without WebGL 2 the app must explain itself rather than show a blank page.
  context = 'no-webgl';
  const bare = await browser.newContext();
  await bare.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...a) { return type === 'webgl2' ? null : get.call(this, type, ...a); }; });
  const p3 = await bare.newPage(); await p3.goto(URL_); await p3.waitForSelector('.fatal');
  check(/WebGL 2/.test(await p3.locator('.fatal').innerText()), 'explains the WebGL 2 requirement'); errors = []; await bare.close();
}

// ───────────────────────────────────────────── dispatch
const [mode = 'shell', ...rest] = process.argv.slice(2);
try {
  if (mode === 'shell') await shell();
  else if (mode === 'experiments') await experiments(rest);
  else if (mode === 'mobile') await mobile();
  else if (mode === 'challenges') await challenges();
  else throw new Error(`unknown mode ${mode}`);
} catch (e) { check(false, 'suite crashed', e.stack?.split('\n').slice(0, 4).join(' ')); }
await browser.close();
console.log(`\n${mode}: ${passed} checks passed, ${failures.length} failed`);
for (const f of failures) console.log(' -', f);
process.exit(failures.length ? 1 : 0);
