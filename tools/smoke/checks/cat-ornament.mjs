// The Cat vs. the Ornament: alive on frame one, the tree grand; B swings the ornament; T
// sends a cat up and the tree comes down, the lights go out, ornaments
// everywhere, then the fade and it's up again for the next cat; with
// Topple off it stays up; a tap shines a dot that a cat chases.
// The Christmas trees, every way (2026-11-11): a Charlie Brown tree in
// the cat room (one ball, hooks at its branch tips, and it still falls),
// a big wide fir with three times the lights; the pixel tree huge and
// as a Charlie Brown tree; the frosted window's tree as a sapling.
import { sleep } from '../../chrome.mjs';
import { record, evaluate, waitFor, mouse, stageWith, press, shoot } from '../harness.mjs';

export default [['a Charlie Brown tree that falls, a big full fir, the pixel tree huge and spindly, the window\'s sapling', async () => {
    const at = '&seed=7&date=2026-12-10T20:00';
    if (!await stageWith('cat-ornament', { configVersion: 2, cats: ['ras', 'turkey'], tree: 'charlie', presents: 2 }, at)) return record('no boot with the Charlie Brown tree');
    let s = await evaluate('(m => ({ charlie: !!m.treeArt.charlie, ornaments: m.treeArt.ornaments.length, lights: m.treeArt.lights.length, hooks: m.treeArt.hooks.length, presents: m.presents.boxes.length, star: m.treeArt.topper }))(WP.stage.manager)');
    if (!s.charlie || s.ornaments !== 1 || s.lights > 3 || s.hooks !== 2 || s.presents !== 2 || s.star !== 'none') record(`the Charlie Brown tree: ${JSON.stringify(s)}`);
    await press('t');
    if (!await waitFor(() => evaluate("WP.stage.manager.tree.state !== 'still'"), 12000)) record('T sent no cat up the Charlie Brown tree');
    else if (!await waitFor(() => evaluate("WP.stage.manager.tree.state === 'down' || WP.stage.manager.tree.state === 'reset' || Math.abs(WP.stage.manager.tree.phi) > 1"), 15000)) record('the Charlie Brown tree never came down');
    await shoot('christmas-trees-charlie');
    if (!await stageWith('cat-ornament', { configVersion: 2, cats: ['ibbie'], tree: 'majestic', treeHeight: 1.3, treeWidth: 1.5, lightCount: 3, ornamentCount: 3, garland: 'tinsel', topper: 'bow', flocked: true, presents: 12 }, at)) return record('no boot with the big tree');
    s = await evaluate('(m => ({ lights: m.treeArt.lights.length, ornaments: m.treeArt.ornaments.length, presents: m.presents.boxes.length, w: m.treeArt.w, h: m.treeArt.h, W: m.W, star: m.treeArt.topper }))(WP.stage.manager)');
    if (s.lights < 300 || s.ornaments < 60 || s.presents !== 12 || s.w > s.W * 0.75 || s.star !== 'bow') record(`the big tree: ${JSON.stringify(s)}`);
    await shoot('christmas-trees-big');
    if (!await stageWith('small-christmas', { configVersion: 2, treeSize: 'huge', treeWidth: 1.4, lightCount: 2, moveMinutes: 0 }, at)) return record('no boot with the huge pixel tree');
    s = await evaluate('(m => ({ h: m.tree.h, lights: m.tree.lights.length, star: !!m.tree.star }))(WP.stage.manager)');
    if (s.h < 80 || s.lights < 60 || !s.star) record(`the huge pixel tree: ${JSON.stringify(s)}`);
    if (!await stageWith('small-christmas', { configVersion: 2, treeStyle: 'charlie', moveMinutes: 0 }, at)) return record('no boot with the pixel Charlie Brown tree');
    s = await evaluate('(m => ({ charlie: !!m.tree.charlie, lights: m.tree.lights.length, star: !!m.tree.star }))(WP.stage.manager)');
    if (!s.charlie || s.lights > 3 || s.star) record(`the pixel Charlie Brown tree: ${JSON.stringify(s)}`);
    await sleep(1200);
    await shoot('christmas-trees-pixel-charlie');
    if (!await stageWith('frost', { configVersion: 2, snow: 0, doodles: false, treeStyle: 'charlie' }, at)) return record('no boot with the window\'s sapling');
    s = await evaluate('(m => ({ style: m.room.tree.style, discs: m.room.discs.length }))(WP.stage.manager)');
    if (s.style !== 'charlie' || s.discs > 12) record(`the window's sapling: ${JSON.stringify(s)}`);
    if (!await stageWith('frost', { configVersion: 2, snow: 0, doodles: false, lightCount: 200, treeSize: 1.4 }, at)) return record('no boot with the big window tree');
    s = await evaluate('(m => ({ discs: m.room.discs.length }))(WP.stage.manager)');
    if (s.discs < 150) record(`the big window tree has ${s.discs} discs`);
    // A change from the panel takes effect live, without a reload.
    s = await evaluate('(m => { m.applySettings({ ...m.config, treeStyle: "charlie" }); return { style: m.room.tree.style, discs: m.room.discs.length }; })(WP.stage.manager)');
    if (s.style !== 'charlie' || s.discs > 12) record(`the panel's Charlie Brown tree didn't take live: ${JSON.stringify(s)}`);
    return true;
}], ['the ornament swings, the tree falls and is put back, a cat chases the dot', async () => {
    const at = '&seed=7&date=2026-12-10T20:00';
    if (!await stageWith('cat-ornament', { configVersion: 2, cats: ['ras', 'butters', 'ibbie'], mischief: 0 }, at)) return record('no boot');
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    let s = await st();
    if (s.cats.length !== 3) record(`${s.cats.length} cats in the room, not 3`);
    if (!['stare', 'lurk'].includes(s.cats.find(c => c.lead)?.task)) record(`the lead isn't at the ornament on frame one: ${JSON.stringify(s.cats)}`);
    if (s.tree.state !== 'still' || !s.pendulum.hung) record(`the tree on frame one: ${JSON.stringify(s.tree)}`);
    if (!s.cats.some(c => c.name === 'Ras The Destroyer')) record(`names: ${s.cats.map(c => c.name)}`);
    // The default tree is the grand one: as wide as it's tall, and full of lights.
    const tree = await evaluate('(a => ({ w: a.w, h: a.h, lights: a.lights.length, ornaments: a.ornaments.length }))(WP.stage.manager.treeArt)');
    if (tree.w < tree.h * 0.9 || tree.lights < 100 || tree.ornaments < 20) record(`the tree is anemic: ${JSON.stringify(tree)}`);
    // B: a swat.
    await evaluate('WP.stage.manager.pendulum.omega = 0; WP.stage.manager.pendulum.theta = 0');
    await press('b');
    const swung = await waitFor(async () => Math.abs((await st()).pendulum.theta) > 0.05, 4000);
    if (!swung) record(`B didn't swing the ornament: ${JSON.stringify((await st()).pendulum)}`);
    await shoot('cat-ornament-bap');
    // T: up the tree, and down it comes.
    await press('t');
    if (!await waitFor(async () => (await st()).tree.state === 'fall', 9000)) return record(`the tree never fell: ${JSON.stringify(await st())}`);
    if (!await waitFor(async () => (await st()).tree.state === 'down', 5000)) return record('the tree never landed');
    await sleep(800);
    s = await st();
    if (s.loose < 6) record(`only ${s.loose} things came off the tree`);
    if (s.tree.lights !== 0) record('the lights stayed on');
    if (s.cats.find(c => c.lead)?.task !== 'innocent') record(`after the fall the culprit is ${s.cats.find(c => c.lead)?.task}, not innocent`);
    await shoot('cat-ornament-fallen');
    const lead = s.lead;
    if (!await waitFor(async () => (await st()).tree.state === 'still' && !(await st()).fade, 20000)) return record(`never put back: ${JSON.stringify((await st()).tree)}`);
    s = await st();
    if (s.loose || !s.pendulum.hung) record(`after the reset: ${s.loose} loose, hung ${s.pendulum.hung}`);
    if (s.lead === lead) record('the same cat kept the ornament after the reset');
    // Topple off: a climb, and the tree stays up.
    if (!await stageWith('cat-ornament', { configVersion: 2, cats: ['turkey', 'ibbie'], topple: false }, at)) return record('no boot with topple off');
    await press('t');
    await sleep(8000);
    s = await st();
    if (s.tree.state === 'fall' || s.tree.state === 'down') record('the tree fell with Topple off');
    // A tap: the dot, and a cat after it.
    await mouse('mousePressed', 300, 700);
    await mouse('mouseReleased', 300, 700);
    if (!await waitFor(async () => (await st()).cats.some(c => c.task === 'chase'), 2000)) record(`nobody chased the dot: ${JSON.stringify((await st()).cats)}`);
    return true;
}]];
