// Bokeh Christmas: lights on frame one, out of focus, from a hidden
// scene of real strands; Almost creeps the focus in, the discs shrink,
// and none ever goes under the floor, and it backs off; a tap pulls the
// focus toward a light; a drag sways the camera with parallax (near
// lights move more than far ones); steady, still and on a tripod it
// sends no frames; N, P, L, A; density thins it gradually; Christmas
// Eve's midnight is Silent Night in stars, and New Year counts down to
// champagne.
import { sleep } from '../../chrome.mjs';
import { cdp, record, evaluate, waitFor, framesIn, stageWith, press, shoot } from '../harness.mjs';

export default [['lights out of focus from a hidden scene, Almost and its floor, a tap, a drag, still when steady, keys, density', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    const quiet = { configVersion: 1, foreground: 'none', sceneMinutes: 0 };
    if (!await stageWith('bokeh-christmas', { ...quiet, scene: 'porch', drift: 0 }, '&seed=7&date=2026-12-10T20:00')) return record('no boot');
    let s = await st();
    if (s.kind !== 'porch' || s.lights < 100 || s.drawn < 60 || Object.keys(s.strands).length < 3) record(`frame one: ${JSON.stringify(s)}`);
    if (!(s.minR >= s.floor)) record(`a disc under the floor at rest: ${s.minR} < ${s.floor}`);
    const rest = s.minR;
    // Almost, at its closest (14 s into a pull): focus far out, discs smaller, still not under the floor.
    await evaluate('(m => { m.rack = m.clock - 14; })(WP.stage.manager)');
    await sleep(300);
    s = await st();
    if (!(s.almostK > 0.9 && s.focus > 1.5)) record(`Almost never crept in: ${JSON.stringify({ k: s.almostK, focus: s.focus })}`);
    if (!(s.minR < rest * 0.9)) record(`Almost didn't shrink the discs: ${rest} → ${s.minR}`);
    if (!(s.minR >= s.floor - 1e-6 && s.everMinR >= s.floor - 1e-6)) record(`a disc went under the floor: ${s.minR} (ever ${s.everMinR}) < ${s.floor}`);
    await shoot('bokeh-christmas-almost');
    // …and it backs off.
    await evaluate(`(m => { m.rack = m.clock - ${await evaluate('BokehLogic.PULL')} + 0.2; })(WP.stage.manager)`);
    if (!await waitFor(async () => (await st()).almostK === 0, 3000)) record(`Almost never backed off: ${JSON.stringify(await st())}`);
    // R starts one now.
    await press('r');
    if (!await waitFor(async () => (await st()).almostK > 0.01, 3000)) record('R: no Almost');
    await evaluate('WP.stage.manager.rack = null');
    await sleep(200);
    // A tap on a light pulls the focus toward it, for a while.
    const target = await evaluate('(m => { const l = m.lights.filter(l => l.vis && l.sx > 50 && l.sx < innerWidth - 50 && l.sy > 50 && l.sy < innerHeight - 50).sort((a, b) => b.z - a.z)[0]; return { x: Math.round(l.sx), y: Math.round(l.sy), z: l.z }; })(WP.stage.manager)');
    const before = (await st()).focus;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: target.x, y: target.y, button: 'left', buttons: 1, clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: target.x, y: target.y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(1800);
    s = await st();
    if (!s.tap || !(s.focus > before * 1.5)) record(`a tap didn't pull the focus: ${before} → ${s.focus} (tap ${s.tap})`);
    await evaluate('WP.stage.manager.tap = null');
    // A drag sways the camera: the nearest light moves more than the farthest.
    const pick = `(m => { const v = m.lights.filter(l => l.vis && l.sx !== undefined); const near = v.reduce((a, b) => b.z < a.z ? b : a), far = v.reduce((a, b) => b.z > a.z ? b : a); return { near: [near.sx, near.sy], far: [far.sx, far.sy] }; })(WP.stage.manager)`;
    const a = await evaluate(pick);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 600, y: 400, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 600 + i * 15, y: 400, button: 'left', buttons: 1 });
    await sleep(150);
    const b = await evaluate(pick);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 720, y: 400, button: 'left', buttons: 0, clickCount: 1 });
    const moved = p => Math.hypot(b[p][0] - a[p][0], b[p][1] - a[p][1]);
    if (!(moved('near') > 20 && moved('near') > moved('far') * 1.5)) record(`a drag: near moved ${moved('near').toFixed(1)} px, far ${moved('far').toFixed(1)}`);
    if (!await waitFor(async () => await evaluate('WP.stage.manager.drag.x === 0'), 6000)) record('the camera never settled back after the drag');
    // Keys: the next pattern, colours and aperture, saved; somewhere else.
    const was = await st();
    await press('p'); await press('l'); await press('a');
    s = await st();
    if (s.pattern === was.pattern || s.palette === was.palette || s.aperture === was.aperture) record(`P, L, A: ${JSON.stringify([was.pattern, s.pattern, was.palette, s.palette, was.aperture, s.aperture])}`);
    const saved = await evaluate("JSON.parse(localStorage.getItem('wp:bokeh-christmas') || '{}')");
    if (saved.pattern !== s.pattern || saved.palette !== s.palette || saved.aperture !== s.aperture) record(`P, L, A weren't saved: ${JSON.stringify(saved)}`);
    await press('n');
    if (!(await st()).trans) record('N: no change of scene');
    if (!await waitFor(async () => { const n = await st(); return !n.trans && n.seed !== was.seed && n.scenes > was.scenes; }, 8000)) record(`N never arrived somewhere else: ${JSON.stringify(await st())}`);
    await shoot('bokeh-christmas-keys');
    // Density: thinned gradually, never all at once.
    const full = (await st()).visible;
    await evaluate('WP.stage.manager.onQuality({ ...WP.host.quality, density: 0.35 })');
    await sleep(250);
    const soon = (await st()).visible;
    if (soon < full * 0.9) record(`density dropped at once: ${full} → ${soon}`);
    await sleep(2000);
    const thin = (await st()).visible;
    if (!(thin < full * 0.55)) record(`density 0.35 left ${thin} of ${full} lit`);
    return true;
}], ['still and steady sends no frames; twinkling does', async () => {
    if (!await stageWith('bokeh-christmas', { configVersion: 1, pattern: 'steady', drift: 0, foreground: 'none', almost: false, sceneMinutes: 0, scene: 'street' }, '&seed=7&date=2026-12-10T20:00')) return record('no boot');
    await sleep(1500);
    const still = await framesIn(2000);
    if (still > 3) record(`${still} frames in 2 s, steady on a tripod`);
    await evaluate('(m => m.applySettings({ ...m.config, pattern: "twinkle" }))(WP.stage.manager)');
    await sleep(300);
    const busy = await framesIn(2000);
    if (busy < 15) record(`only ${busy} frames in 2 s twinkling`);
    return true;
}], ['Christmas Eve at midnight: Silent Night, in stars; New Year counts down to champagne', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    if (!await stageWith('bokeh-christmas', { configVersion: 1, scene: 'mantel' }, '&seed=7&date=2026-12-24T23:30')) return record('no boot');
    let s = await st();
    if (s.occasion !== 'silent-night' || s.aperture !== 'star' || s.pattern !== 'slow-fade') record(`Christmas Eve, 23:30: ${JSON.stringify(s)}`);
    await shoot('bokeh-christmas-silent-night');
    if (!await stageWith('bokeh-christmas', { configVersion: 1, festive: false }, '&seed=7&date=2026-12-24T23:30')) return record('no boot');
    s = await st();
    if (s.occasion || s.aperture !== 'round') record(`holiday nights off, but: ${JSON.stringify(s)}`);
    if (!await stageWith('bokeh-christmas', { configVersion: 1 }, '&seed=7&date=2026-12-31T23:59:57')) return record('no boot');
    if ((await st()).occasion !== 'countdown') record(`23:59:57 on New Year's Eve: ${(await st()).occasion}`);
    if (!await waitFor(async () => (await st()).occasion === 'new-year', 6000)) return record(`midnight never came: ${JSON.stringify(await st())}`);
    s = await st();
    if (s.foreKind !== 'bubbles' || s.fore < 5) record(`no champagne at midnight: ${JSON.stringify(s)}`);
    await shoot('bokeh-christmas-new-year');
    return true;
}]];
