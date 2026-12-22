// The extension suite: the built dist/extension/, loaded unpacked.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SHOTS, cdp, current, record, evaluate, inStage, waitFor, checker } from './harness.mjs';

export async function extensionSuite(extensionId) {
    const { check, failed } = checker();
    const page = `chrome-extension://${extensionId}/index.html`;

    await check('Chrome gives it the ID its manifest key pins', async () => extensionId === 'hajnldgffgkdnbimdihipffnimjckgcp'
        || record(`loaded as ${extensionId}`));

    await check('the new tab is the player', async () => {
        await cdp.send('Page.navigate', { url: 'chrome://newtab/' });
        await waitFor(() => evaluate('WP.player?.stage?.ready'));
        const tab = await evaluate('({ href: location.href, host: WP.player.host })');
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(join(SHOTS, 'extension-newtab.png'), Buffer.from(data, 'base64'));
        return tab.href === page && tab.host === 'extension';
    });

    await check('Bing comes straight from bing.com, without CORS help', async () => {
        Object.assign(current, { network: true, cors: false });
        await cdp.send('Page.navigate', { url: `${page}?w=bing` });
        await waitFor(() => evaluate('WP.player?.stage?.ready'));
        const shown = await waitFor(() => inStage('getComputedStyle(document.body).backgroundImage.includes("smoke-fixture")'));
        const asked = current.requests.filter(url => !url.startsWith('chrome-extension:'));
        if (asked.some(url => !url.startsWith('https://www.bing.com/'))) record(`asked someone else: ${asked.join(' ')}`);
        if (current.requests.some(url => url.endsWith('/bing.json'))) record('looked for bing.json, which only served pages have');
        return shown;
    });

    await check('the clock overlay runs under the extension\'s CSP', async () => {
        await cdp.send('Page.navigate', { url: `${page}?w=rain&clock=on` });
        await waitFor(() => evaluate('WP.player?.stage?.ready'));
        if (!await waitFor(() => evaluate(`!!document.querySelector('#clock .clock-face') && document.querySelector('.clock-face').innerText.length > 3`), 4000)) return record('no clock');
        await evaluate(`document.getElementById('gear').click()`);
        return !!await waitFor(() => evaluate(`!!document.querySelector('#panel .clock-section .setting')`), 4000);
    });

    return failed();
}
