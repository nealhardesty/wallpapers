import { sleep } from '../../chrome.mjs';
import { WEB, current, record, evaluate, waitFor, fresh, DRAWN, stageReady, shoot } from '../harness.mjs';

// Only against fixtures: these assert made-up seas and an offline run.
export const localOnly = true;

export default [
    ['no network while live swell is off', async () => {
        current.network = true;
        await fresh(`${WEB}/stage.html?w=lighthouse`);
        await stageReady();
        await sleep(1500);
        const asked = current.requests.filter(url => !/^(file|data|blob):/.test(url));
        if (asked.length) record(`asked: ${asked.join(' ')}`);
        return true;
    }],
    ['offline with live swell on: a sea all the same, and a note', async () => {
        current.offline = true;
        await fresh(`${WEB}/stage.html?w=lighthouse`, { 'wp:lighthouse': { configVersion: 1, liveSwell: true } });
        await stageReady();
        if (!await waitFor(() => evaluate(`WP.stage.manager.swellStatus === 'offline'`), 5000)) record('never gave up on the forecast');
        if (await evaluate(DRAWN) < 2) record('nothing drawn offline');
        const note = await evaluate('WP.stage.manager.note.textContent');
        if (!/unavailable/.test(note)) record(`note says: ${note}`);
        await shoot('lighthouse-offline');
        return true;
    }],
    ['a high-swell forecast visibly raises the waves', async () => {
        const sea = {};
        for (const fixture of ['calm', 'swell']) {
            Object.assign(current, { network: true, marine: fixture });
            await fresh(`${WEB}/stage.html?w=lighthouse&seed=7`, { 'wp:lighthouse': { configVersion: 1, liveSwell: true } });
            await stageReady();
            if (!await waitFor(() => evaluate(`WP.stage.manager.swellStatus === 'live'`), 5000)) return record(`${fixture}: forecast never arrived`);
            await sleep(800);
            sea[fixture] = await evaluate('({ px: WP.stage.manager.seaPixels(), saved: !!localStorage.getItem("wp:lighthouse:swell") })');
            if (!sea[fixture].saved) record(`${fixture}: forecast not cached in host.storage`);
            if (await evaluate(DRAWN) < 2) record(`${fixture}: nothing drawn`);
            await shoot(`lighthouse-${fixture}`);
        }
        if (!(sea.swell.px > 4 * sea.calm.px && sea.swell.px > 40)) record(`waves ${sea.calm.px.toFixed(1)} px calm, ${sea.swell.px.toFixed(1)} px in the swell`);
        return true;
    }],
];
