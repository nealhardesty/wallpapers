// Matrix: the film's code. Frame one is full of it (intro off); the
// symbols sit in fixed cells and only the light moves (a lit cell's
// glyph index stays until the symbol clock changes it); it paces itself
// at the fps setting; L changes the look, C the colour; a tap splashes
// bright-headed strings round it; Low runs one layer.
import { sleep } from '../../chrome.mjs';
import { record, evaluate, mouse, stageWith, press, shoot } from '../harness.mjs';

// The true mean colour over every pixel, for scenes of thin strokes (code
// rain), where AVERAGE's 16x16 shrink samples too few pixels to be steady.
const MEAN = `(() => {
    const src = document.querySelector('canvas'), probe = document.createElement('canvas');
    probe.width = src.width; probe.height = src.height;
    const g = probe.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, 0);
    const d = g.getImageData(0, 0, probe.width, probe.height).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += d[i + c];
    return sum.map(v => Math.round(v / (d.length / 4)));
})()`;

export default [['code on frame one in fixed cells, paced at 30 fps, L and H, a tap splashes, one layer on Low', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    if (!await stageWith('matrix', { configVersion: 2, intro: false, cycle: 0, stutter: false }, '&seed=7')) return record('no boot');
    let s = await st();
    if (s.look !== 'operator' || s.layers !== 2 || s.drops < 30 || s.bright < 3 || s.cols < 40) record(`frame one: ${JSON.stringify(s)}`);
    const avg = await evaluate(MEAN);
    if (!(avg[1] > avg[0] + 10 && avg[1] > avg[2] + 10) || avg[1] < 8) record(`not green code on frame one: ${avg}`);
    // The symbols stay put: with the symbol clock off, a cell's glyph is the same a second later.
    const cellsBefore = await evaluate('(m => Array.from(m.layers[1].glyphs.slice(0, 400)))(WP.stage.manager)');
    const before = await evaluate('WP.host.frames.count');
    await sleep(2000);
    const frames = await evaluate('WP.host.frames.count') - before;
    if (frames < 45 || frames > 75) record(`${frames} frames in two seconds (want about 60 at 30 fps)`);
    const cellsAfter = await evaluate('(m => Array.from(m.layers[1].glyphs.slice(0, 400)))(WP.stage.manager)');
    if (cellsBefore.join() !== cellsAfter.join()) record('symbols changed in place with the symbol clock off');
    s = await st();
    if (!(s.time > 13)) record(`the rain hasn't been running: ${JSON.stringify(s)}`);
    await shoot('matrix-operator');
    // L: the next look; C: the next colour.
    await press('l');
    if ((await st()).look !== 'classic') record(`L: ${JSON.stringify(await st())}`);
    await press('h');
    if ((await st()).colour !== 'amber') record(`H: ${JSON.stringify(await st())}`);
    await sleep(300);
    const amber = await evaluate(MEAN);
    if (!(amber[0] > amber[2] + 8)) record(`amber isn't warm: ${amber}`);
    await shoot('matrix-classic-amber');
    // A tap: bright-headed strings from that row in the seven columns
    // round it (counted as they start: strings leaving the bottom
    // meanwhile would make a net count flaky on a slow runner).
    await mouse('mousePressed', 400, 300);
    await mouse('mouseReleased', 400, 300);
    await sleep(200);
    s = await st();
    if (s.splashed !== 7) record(`a tap started ${s.splashed} bright strings (want seven)`);
    // Low: one layer, no bloom.
    if (!await stageWith('matrix', { configVersion: 2, intro: false }, '&seed=7&tier=low')) return record('no boot on Low');
    s = await st();
    if (s.layers !== 1) record(`Low runs ${s.layers} layers`);
    return true;
}]];
