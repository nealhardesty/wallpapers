// 8.12: New Year counts down from 23:59:50 and fires the finale at
// midnight; tap mode is silent until tapped. (Auto's lull is a unit test.)
import { sleep } from '../../chrome.mjs';
import { WEB, record, evaluate, waitFor, bootWith, dragLine } from '../harness.mjs';

export default [['New Year counts down and fires at midnight; tap mode waits for a tap', async () => {
    const show = 'WP.stage.manager';
    await bootWith(`${WEB}/stage.html?w=fireworks&date=2026-12-31T23:59:50`, { 'wp:fireworks': { configVersion: 1, mode: 'newyear' } });
    await sleep(2500);
    const before = await evaluate(`({ count: ${show}.countdown, launched: ${show}.launched, parts: ${show}.parts.length })`);
    if (before.count < 6 || before.count > 9) record(`countdown shows ${before.count} at 23:59:52`);
    if (before.launched || before.parts) record(`${before.launched} shells and ${before.parts} stars before midnight`);
    const finale = await waitFor(() => evaluate(`${show}.launched >= 10 && ${show}.parts.length > 300 && { launched: ${show}.launched, year: ${show}.yearFired }`), 14000);
    if (!finale) record('no finale after midnight');
    else if (finale.year !== 2027) record(`the year in stars was ${finale.year}`);
    await bootWith(`${WEB}/stage.html?w=fireworks`, { 'wp:fireworks': { configVersion: 1, mode: 'tap' } });
    await sleep(2000);
    const frames = await evaluate('WP.host.frames.count');
    await sleep(600);
    const quiet = await evaluate(`({ launched: ${show}.launched, parts: ${show}.parts.length, shells: ${show}.shells.length, frames: WP.host.frames.count })`);
    if (quiet.launched || quiet.parts || quiet.shells) record(`tap mode launched ${quiet.launched} shells by itself`);
    if (quiet.frames !== frames) record(`tap mode drew ${quiet.frames - frames} frames with nothing in the sky`);
    await dragLine([[640, 300]]);
    const tapped = await waitFor(() => evaluate(`${show}.tapped && ${show}.parts.length > 20`), 4000);
    if (!tapped) record('a tap launched nothing');
    return true;
}]];
