// A Very Small Christmas: a small canvas scaled up pixelated, at its
// retro frame rate; T sends the train round and it parks again; M moves
// house (the track packs away, everyone hops, the track lays itself
// down); a tap on the floor moves the tree there; S sends the sleigh;
// on Christmas Day there are more presents.
import { sleep } from '../../chrome.mjs';
import { record, evaluate, waitFor, mouse, stageWith, press, shoot } from '../harness.mjs';

export default [['pixelated, twelve frames a second, the train goes round, moving house, the sleigh', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    const settings = { configVersion: 2, laps: 1, trainSpeed: 2.5, moveMinutes: 0, train: false, sleigh: 'never' };
    if (!await stageWith('small-christmas', settings, '&seed=7&date=2026-12-10T20:00')) return record('no boot');
    let s = await st();
    const canvas = await evaluate('(m => ({ w: m.canvas.width, h: m.canvas.height, css: m.canvas.style.width, look: m.canvas.style.imageRendering }))(WP.stage.manager)');
    if (canvas.w !== s.bw || canvas.w > 700 || canvas.look !== 'pixelated') record(`the canvas: ${JSON.stringify(canvas)}`);
    if (s.lights < 6 || s.presents !== 3 || s.track !== 1) record(`frame one: ${JSON.stringify(s)}`);
    await sleep(500);
    // Timed by the page's clock: a slow runner's round trips stretch our two seconds, not its frame rate.
    // Its own frames: the stage may tick for other reasons (a wake, a quality step) it lets pass.
    const before = await evaluate('[WP.stage.manager.stats.frames, performance.now()]');
    await sleep(2000);
    const after = await evaluate('[WP.stage.manager.stats.frames, performance.now()]');
    const fps = (after[0] - before[0]) / ((after[1] - before[1]) / 1000);
    if (fps > 15 || fps < 6) record(`${fps.toFixed(1)} frames a second (want about 12)`);
    // Still twelve while the stage is woken every 10 ms (input, resizes, Auto stepping quality).
    const woken = await evaluate('[WP.stage.manager.stats.frames, performance.now(), window.__wakes = setInterval(() => WP.host.idleUntil(0), 10)]');
    await sleep(2000);
    const settled = await evaluate('(clearInterval(window.__wakes), [WP.stage.manager.stats.frames, performance.now()])');
    const busy = (settled[0] - woken[0]) / ((settled[1] - woken[1]) / 1000);
    if (busy > 15 || busy < 6) record(`${busy.toFixed(1)} frames a second while woken every 10 ms (want about 12)`);
    // T: once round, and parked where it started.
    const parked = s.trainS;
    await press('t');
    if (!(await st()).train) return record('T: the train stayed put');
    if (!await waitFor(async () => !(s = await st()).train, 12000)) return record(`the train never stopped: ${JSON.stringify(s)}`);
    if (s.stats.laps !== 1 || Math.abs(s.trainS - parked) > 0.01) record(`after its lap: ${s.stats.laps} laps, parked at ${s.trainS} (was ${parked})`);
    // M: moving house.
    const x0 = s.setX;
    await press('m');
    if (!await waitFor(async () => (await st()).moving === 'hop', 3000)) return record(`M: ${JSON.stringify(await st())}`);
    if ((await st()).track !== 0) record('the track wasn’t packed away for the move');
    await shoot('small-christmas-hop');
    if (!await waitFor(async () => !(s = await st()).moving, 20000)) return record(`never settled in: ${JSON.stringify(s)}`);
    if (s.setX === x0 || s.track !== 1) record(`moved from ${x0} to ${s.setX}, track ${s.track}`);
    // A tap on the floor: the tree moves there.
    const px = s.px, target = Math.max(s.setX < s.bw / 2 ? s.bw * 0.8 : s.bw * 0.2, 40);
    await mouse('mousePressed', target * px, (s.bh - 6) * px);
    await mouse('mouseReleased', target * px, (s.bh - 6) * px);
    if (!await waitFor(async () => (await st()).moving !== null, 2000)) record('a tap on the floor didn’t move the tree');
    else if (!await waitFor(async () => !(s = await st()).moving, 20000) || Math.abs(s.setX - Math.round(target)) > 1) record(`the tap moved it to ${s.setX}, not ${Math.round(target)}`);
    // S: the sleigh, even with it set to never.
    await press('s');
    if (!(await st()).sleigh) record('S: no sleigh');
    // Christmas Day: three more presents.
    if (!await stageWith('small-christmas', { ...settings, sleigh: 'sometimes' }, '&seed=7&date=2026-12-25T09:00')) return record('no boot on Christmas Day');
    if ((await st()).presents !== 6) record(`Christmas Day: ${(await st()).presents} presents (want 6)`);
    return true;
}]];
