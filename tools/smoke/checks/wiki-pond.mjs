import { sleep } from '../../chrome.mjs';
import { WEB, current, record, evaluate, waitFor, fresh, DRAWN, stageReady, shoot } from '../harness.mjs';

// Only against fixtures: these assert a made-up stream and an offline run.
export const localOnly = true;

export default [
    ['the fixture stream drives ripples (titles stay off)', async () => {
        current.network = true;
        await fresh(`${WEB}/stage.html?w=wiki-pond`);
        await stageReady();
        const shown = await waitFor(() => evaluate('WP.stage.manager.stats.shown >= 12 && WP.stage.manager.stats.shown'), 8000);
        if (!shown) record(`only ${await evaluate('WP.stage.manager.stats.shown')} edits shown`);
        const state = await evaluate(`(m => ({ lotuses: m.lotuses.length, titles: m.titles.length, ripples: m.ripples.filter(r => r.colour !== WikiPondAnimationManager.RAIN).length }))(WP.stage.manager)`);
        if (!state.ripples) record('no edit ripples on the pond');
        if (!state.lotuses) record('no lotus for the new article');
        if (state.titles) record('titles shown while off');
        if (await evaluate(DRAWN) < 2) record('nothing drawn');
        await shoot('wiki-pond-live');
        return true;
    }],
    ['network blocked: the quiet offline pond, not a blank screen', async () => {
        current.offline = true;
        await fresh(`${WEB}/stage.html?w=wiki-pond`);
        await stageReady();
        if (!await waitFor(() => evaluate(`WP.stage.manager.status === 'offline'`), 5000)) record('never went offline');
        await sleep(1500);
        const state = await evaluate(`(m => ({ note: m.note.textContent, opacity: m.note.style.opacity, rain: m.ripples.length }))(WP.stage.manager)`);
        if (!/Waiting for edits/.test(state.note) || state.opacity !== '1') record(`note: ${JSON.stringify(state)}`);
        if (!state.rain) record('no rain on the offline pond');
        if (await evaluate(DRAWN) < 2) record('nothing drawn offline');
        await shoot('wiki-pond-offline');
        return true;
    }],
    ['the stream closes on pause and on stop, and reopens on resume', async () => {
        Object.assign(current, { network: true, hold: true });
        await fresh(`${WEB}/stage.html?w=wiki-pond`);
        await stageReady();
        const held = `!!(window.held = WP.stage.manager.source)`;
        if (!await waitFor(() => evaluate(held), 5000)) return record('no stream to begin with');
        await evaluate('WP.stage.pause()');
        if (await evaluate('window.held.readyState !== 2 || WP.stage.manager.source !== null')) record('stream still open while paused');
        const connects = await evaluate('WP.stage.manager.stats.connects');
        await sleep(2500);
        if (await evaluate(`WP.stage.manager.source !== null || WP.stage.manager.stats.connects !== ${connects}`)) record('reconnected while paused');
        await evaluate('WP.stage.resume()');
        if (!await waitFor(() => evaluate(`WP.stage.manager.stats.connects > ${connects}`), 3000)) record('no stream after resume');
        if (!await waitFor(() => evaluate(held), 5000)) return record('no stream to stop');
        await evaluate('WP.stage.manager.stop()');
        await sleep(2500);
        if (await evaluate('window.held.readyState !== 2 || WP.stage.manager.source !== null')) record('stream still open after stop()');
        return true;
    }],
];
