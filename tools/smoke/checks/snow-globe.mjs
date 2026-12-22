// Snow Globe: snow coming down on frame one, the brushwork arriving over
// the underpainting; a drag shakes it (snow up off the ground, the globe
// rocks); it all settles, and then the stage is asked for few frames; a
// tap on the base winds the music box (it turns, notes play); a tap on
// the cat is a stroke; B, the cat swipes it; Christmas Eve plays a carol
// round the tree, and the cat wears a hat; N through all eleven scenes,
// half a turn puts what was in front behind; the room's lights twinkle
// at rest; on black, the globe alone.
import { sleep } from '../../chrome.mjs';
import { record, evaluate, waitFor, mouse, framesIn, drag, stageWith, press, shoot } from '../harness.mjs';

export default [['snow on frame one, painted as it goes, a drag shakes it, it settles and rests, the music box, the cat, peek behind glass, tap reaction, Christmas Eve, all 12 scenes, sunset mood, lights, on black', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    const at = () => evaluate('WP.stage.manager.centres()');
    if (!await stageWith('snow-globe', { configVersion: 2, cat: 'harry', catPose: 'sit', mischief: 0, autoShake: 'off', candle: false, props: false, snowOutside: 0, scene: 'viaduct', deskTree: 'off', lights: false }, '&seed=7&date=2026-12-10T20:00')) return record('no boot');
    let s = await st();
    if (!(s.loose > 100) || s.scene !== 'viaduct' || s.cat !== 'harry' || s.festive) record(`frame one: ${JSON.stringify(s)}`);
    if (!await waitFor(async () => (await st()).painted >= 1, 20000)) record(`the brushwork never finished: ${(await st()).painted}`);
    s = await st();
    if (!(s.stats.strokes > 20000)) record(`only ${s.stats.strokes} strokes`);
    await shoot('snow-globe-painted');
    // Let it settle quickly, then shake it with a drag across the glass.
    await evaluate('WP.stage.manager.sim.settleSeconds = 3');
    if (!await waitFor(async () => (await st()).loose === 0, 15000)) return record(`it never settled: ${JSON.stringify(await st())}`);
    const settled = await st(), c = await at();
    await drag([[c.globe.x - c.globe.r * 0.6, c.globe.y], [c.globe.x + c.globe.r * 0.5, c.globe.y - 10], [c.globe.x - c.globe.r * 0.5, c.globe.y + 10], [c.globe.x + c.globe.r * 0.6, c.globe.y]], 30);
    s = await st();
    if (!(s.loose > 150) || !(s.ground < settled.ground * 0.8) || s.stats.shakes <= settled.stats.shakes) record(`a drag didn't shake it: ${JSON.stringify({ loose: s.loose, ground: [settled.ground, s.ground], shakes: s.stats.shakes })}`);
    if (s.wobble === 0 && s.stir < 0.05) record('the globe didn’t move and the water didn’t stir');
    await sleep(400);
    await shoot('snow-globe-shaken');
    // It settles, the water stills, and the stage rests: with no cat, no candle and no snow outside, almost no frames.
    if (!await waitFor(async () => (s = await st()).loose === 0 && s.calm, 20000)) return record(`it never came to rest: ${JSON.stringify(s)}`);
    if (!(s.ground > 0.5) || !(s.roofs > 0)) record(`settled, but the snow isn't lying: ground ${s.ground}, ${s.roofs} roofs`);
    const calmFrames = await framesIn(2000);
    if (calmFrames > 34) record(`${calmFrames} frames in 2 s at rest with a cat (want 14 a second at most)`);
    if (calmFrames < 7) record(`${calmFrames} frames in 2 s at rest with a cat awake or asleep (want 4 to 14 a second)`);
    // As if the page had been open twenty minutes: a rest is still a short wait, not as long as the page has been open.
    await evaluate('(n => { performance.now = () => n() + 20 * 60 * 1000; })(performance.now.bind(performance))');
    await sleep(400);
    const later = await framesIn(2000);
    if (later < 7) record(`${later} frames in 2 s at rest twenty minutes on (it froze until the mouse moved)`);
    // A tap on the base winds the music box: it turns and plays.
    const theta = s.music.theta;
    await mouse('mousePressed', c.base.x, c.base.y); await mouse('mouseReleased', c.base.x, c.base.y);
    if (!await waitFor(async () => (s = await st()).music.played >= 3, 5000)) record(`the music box didn't play: ${JSON.stringify(s.music)}`);
    if (!(s.music.wind > 0.8) || !(s.music.omega > 0.1) || !(s.music.theta > theta)) record(`wound, but it isn't turning: ${JSON.stringify(s.music)}`);
    if (!(s.notes > 0)) record('no notes rising from it');
    await shoot('snow-globe-music');
    // A tap inside the glass triggers a scene reaction.
    await mouse('mousePressed', c.globe.x, c.globe.y); await mouse('mouseReleased', c.globe.x, c.globe.y);
    await sleep(250);
    if (!((await st()).stats.reactions >= 1)) record('tap inside glass did not trigger a scene reaction');
    // A tap on the cat: it purrs.
    await mouse('mousePressed', c.cat.x, c.cat.y); await mouse('mouseReleased', c.cat.x, c.cat.y);
    await sleep(300);
    if ((await st()).catState !== 'purr') record(`a stroke, and the cat is ${(await st()).catState}`);
    // P: the cat peeks magnified behind the glass!
    await press('p');
    if (!await waitFor(async () => (s = await st()).catPeek > 0.65, 4000)) record(`P: cat never peeked: ${JSON.stringify({ cat: s.catState, peek: s.catPeek })}`);
    await shoot('snow-globe-peek');
    // B: the cat swipes it, and the snow goes up.
    await evaluate('WP.stage.manager.sim.settleSeconds = 3');
    if (!await waitFor(async () => (await st()).loose === 0, 15000)) record('it never settled before the swipe');
    await press('b');
    if (!await waitFor(async () => (s = await st()).stats.catShakes >= 1 && s.loose > 50, 4000)) record(`B: no swipe: ${JSON.stringify({ cat: s.catState, shakes: s.stats.catShakes, loose: s.loose })}`);
    // No cat, no candle, no props, no snow outside, static scene: at rest, the stage sleeps.
    // A pinned tier: under Auto, a slow runner (CI) is still stepping quality down while
    // this counts, and every render-scale step repaints the globe's brushwork, which is
    // rightly busy (CPU throttled 6x here: 122 frames, three steps; pinned: 2).
    if (!await stageWith('snow-globe', { configVersion: 2, cat: 'none', autoShake: 'off', candle: false, props: false, lights: false, snowOutside: 0, deskTree: 'off', scene: 'village' }, '&seed=7&tier=medium&date=2026-12-10T20:00')) return record('no boot without a cat');
    await evaluate('WP.stage.manager.sim.settleSeconds = 2');
    if (!await waitFor(async () => (s = await st()).loose === 0 && s.calm && s.painted >= 1, 25000)) return record(`no cat: never at rest: ${JSON.stringify(s)}`);
    await sleep(500);
    const asleep = await framesIn(3000);
    if (asleep > 4) record(`${asleep} frames in 3 s with nothing moving (want almost none)`);
    // Christmas Eve: the tree, a carol already playing, and the cat in a hat.
    if (!await stageWith('snow-globe', { configVersion: 2, cat: 'butters', catPose: 'loaf' }, '&seed=7&date=2026-12-24T20:00')) return record('no boot on Christmas Eve');
    s = await st();
    if (!s.festive || s.scene !== 'tree' || !(s.music.wind > 0.5)) record(`Christmas Eve: ${JSON.stringify({ festive: s.festive, scene: s.scene, music: s.music })}`);
    await sleep(1500);
    await shoot('snow-globe-eve');
    // N: all 12 living scenes in turn, each built as solids.
    const seen = new Set();
    for (let i = 0; i < 12; i++) {
        await press('n'); await sleep(350);
        s = await st(); seen.add(s.scene);
        if (!(s.models >= 6)) record(`${s.scene}: only ${s.models} things built`);
    }
    if (seen.size !== 12) record(`N went through ${seen.size} scenes: ${[...seen]}`);
    // Sunset mood with Dragon's Tower + Moofy!
    if (!await stageWith('snow-globe', { configVersion: 2, cat: 'moofy', catPose: 'sit', mood: 'sunset', scene: 'dragon', deskTree: 'off' }, '&seed=7&date=2026-11-10T17:00')) return record('no boot sunset dragon');
    await sleep(1600);
    await shoot('snow-globe-dragon-sunset');
    // The turntable turns them as solids: a house's place and its depth change, and half a turn puts what was in front behind.
    const turn = await evaluate(`(m => { const at = th => SnowGlobeLogic.placed('village', th, 0)[1]; const a = at(0), b = at(Math.PI); return { a: a.depth, b: b.depth, fa: a.face, fb: b.face }; })(WP.stage.manager)`);
    if (!(Math.sign(turn.a) !== Math.sign(turn.b) && Math.abs(turn.fb - turn.fa - Math.PI) < 1e-6)) record(`half a turn: ${JSON.stringify(turn)}`);
    // The room's lights: a string round the window and a little tree, twinkling, so the stage keeps a few frames coming.
    if (!await stageWith('snow-globe', { configVersion: 2, cat: 'harry', mischief: 0, autoShake: 'off', candle: false, props: false, snowOutside: 0, scene: 'observatory', room: 'desk', windowLights: 'multi', deskTree: 'on', deskTreeTopper: 'cat' }, '&seed=7&date=2026-11-10T20:00')) return record('no boot with the lights');
    await evaluate('WP.stage.manager.sim.settleSeconds = 2');
    if (!await waitFor(async () => (s = await st()).painted >= 1 && s.loose === 0, 25000)) record('lights: never painted and settled');
    if (!(s.bulbs > 20) || !(s.treeBulbs > 10)) record(`lights: ${s.bulbs} on the window, ${s.treeBulbs} on the tree`);
    await shoot('snow-globe-lights');
    const twinkling = await framesIn(2000);
    if (twinkling < 14) record(`${twinkling} frames in 2 s with the lights twinkling at rest`);
    // Just the globe, on black: no cat, no candle, no room; its reflection.
    if (!await stageWith('snow-globe', { configVersion: 2, background: 'black', scene: 'onsen' }, '&seed=7&date=2026-11-10T20:00')) return record('no boot on black');
    await sleep(1500);
    s = await st();
    if (!s.black || s.cat || s.bulbs || s.treeBulbs) record(`black: ${JSON.stringify({ black: s.black, cat: s.cat, bulbs: s.bulbs, tree: s.treeBulbs })}`);
    const corner = await evaluate(`(() => { const c = document.querySelectorAll('canvas')[2], g = document.createElement('canvas').getContext('2d'); g.drawImage(c, 0, 0, 1, 1, 0, 0, 1, 1); return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3)); })()`);
    if (corner.some(v => v > 4)) record(`black: the corner is ${corner}`);
    await shoot('snow-globe-black');
    return true;
}]];
