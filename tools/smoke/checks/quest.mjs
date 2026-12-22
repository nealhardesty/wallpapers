import { sleep } from '../../chrome.mjs';
import { cdp, record, evaluate, stageWith } from '../harness.mjs';

export default [['the on-screen controller (quest-touch.js, shared with the tower): the pad holds arrows, attack and pause, gone when off', async () => {
    if (!await stageWith('quest', { configVersion: 1, touchControls: true }, '&seed=7')) return record('not ready');
    const at = sel => evaluate(`(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })(document.querySelector('${sel}'))`);
    const parts = await evaluate(`[...document.querySelectorAll('#quest-touch .qt-cell, #quest-touch .qt-btn')].map(e => e.getAttribute('aria-label') || e.className)`);
    if (parts.length !== 9) record(`the controller's parts: ${parts.join(', ')}`);
    const right = await at('#quest-touch .qt-right');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [right] });
    await sleep(200);
    const held = await evaluate(`(m => ({ manual: m.manual.active, right: m.manual.keys.right, left: m.manual.keys.left, lit: document.querySelector('#quest-touch .qt-right').classList.contains('on') }))(WP.stage.manager)`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(100);
    if (!held.manual || held.right !== true || held.left !== false || !held.lit) record(`the pad: ${JSON.stringify(held)}`);
    if (Object.keys(await evaluate('WP.stage.manager.manual.keys')).length) record('lifting the thumb kept the arrows held');
    await evaluate('WP.stage.manager.manual.active = false');
    const tap = async sel => { const p = await at(sel); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(100); };
    await tap('#quest-touch .qt-attack');
    if (!await evaluate('WP.stage.manager.manual.active')) record('attack did not take over');
    await tap('#quest-touch [aria-label="Pause"]');
    const paused = await evaluate(`(m => ({ paused: m.paused, label: m.touch.pause.getAttribute('aria-label') }))(WP.stage.manager)`);
    if (!paused.paused || paused.label !== 'Resume') record(`pause: ${JSON.stringify(paused)}`);
    await tap('#quest-touch [aria-label="Resume"]');
    if (await evaluate('WP.stage.manager.paused')) record('resume did not resume');
    await evaluate(`(m => m.applySettings({ touchControls: false }))(WP.stage.manager)`);
    if (await evaluate(`!!document.getElementById('quest-touch')`)) record('touchControls off left the controller up');
    return true;
}]];
