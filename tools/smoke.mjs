#!/usr/bin/env node
// Smoke test, in headless Chrome over the DevTools protocol (Node's built-in
// WebSocket, no deps), against the real pages on file://.
//
//   node tools/smoke.mjs                 everything
//   node tools/smoke.mjs fishtank quest  just these stages (skips the player suite)
//   node tools/smoke.mjs clock            just the clock overlay's checks (SPEC §4.9)
//
// Stage suite, every wallpaper on stage.html?w=<id> with fresh storage: it
// boots, draws, logs no errors, makes no unexpected network request, saves
// nothing on a fresh run (defaults.js is exact) and writes no storage
// outside its own namespace.
//
// Player suite, index.html: Seasonal on first run, ?w= without persisting,
// keys switch and persist, a full cycle leaks nothing, ?tier=low really
// scales and caps, pause really stops frames, and the panel: it opens and
// closes, every wallpaper's settings render and round-trip into the running
// wallpaper, Reset, key help, declared wallpaper keys, and the corner gear.
//
// Extension suite, the built dist/extension/ (`make extension`) loaded
// unpacked: it takes over the new tab, runs under the extension's CSP, and
// Bing works straight from bing.com through host_permissions alone.
//
// This file runs the suites; what they share is in tools/smoke/harness.mjs,
// and a wallpaper's own checks are in tools/smoke/checks/<id>.mjs.
//
// All network is intercepted: local files load, Bing gets fixtures, anything
// else fails the run. Screenshots land in dist/smoke/. CHROME_PATH picks the
// browser.
//
// SMOKE_URL=https://… runs the stage and player suites against a deployed
// copy instead (make smoke-live: GitHub Pages after each deploy), with real
// network: the site's own files and Bing pass, anything else still fails.

import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, sleep } from './chrome.mjs';
import { clockSuite } from './smoke/clock.mjs';
import { playerSuite } from './smoke/player.mjs';
import { extensionSuite } from './smoke/extension.mjs';
import {
    LIVE, WEB, SHOTS, READY_MS, cdp, current, begin, setNetworkHosts, record, listen, evaluate, waitFor,
    fresh, DRAWN, checker,
} from './smoke/harness.mjs';

// The Bing photo the stage should end up showing.
const BING_PHOTO = LIVE ? 'bing.com/th' : 'smoke-fixture';
const EXTENSION = resolve(import.meta.dirname, '../dist/extension');
const RUN_MS = 2500;

const CANVASES = `(() => {
    const lost = c => { try { const g = c.getContext('2d'); return g && g.isContextLost && g.isContextLost() ? ' lost' : ''; } catch { return ''; } };
    const list = [...document.querySelectorAll('canvas')].map(c => (c.id || 'canvas') + ' ' + c.width + 'x' + c.height + lost(c));
    return (list.join(', ') || 'no canvas') + '; ' + (WP.host?.frames?.count ?? '?') + ' frames';
})()`;

// Defaults are exact if a fresh run's config saves as nothing, and the only
// storage written is the wallpaper's own namespaced state.
const STORAGE = `(() => {
    const id = WP.host.id;
    const diff = WP.diffSettings(WP.settings.defaults(), WP.stage.manager.config || {});
    // The stage's own record of where Auto settled is allowed too.
    const foreign = Object.keys(localStorage).filter(key => !key.startsWith('wp:' + id + ':') && key !== 'wp:perf:' + id);
    return { diff: diff && Object.keys(diff).filter(k => k !== 'configVersion'), foreign };
})()`;

async function stage(id, entry) {
    begin(!!entry.network);
    const started = Date.now();
    await fresh(`${WEB}/stage.html?w=${id}`);
    const state = await waitFor(() => evaluate('WP.stage && (WP.stage.ready || WP.stage.error) && { ready: !!WP.stage.ready, error: WP.stage.error || null }'));
    const readyMs = Date.now() - started;
    if (!state) record(`not ready after ${READY_MS} ms`);
    else if (state.error) record(`boot: ${state.error}`);
    await sleep(RUN_MS);

    const ready = state?.ready;
    const photo = entry.network && !entry.offline;
    const drawn = photo
        ? (await evaluate(`getComputedStyle(document.body).backgroundImage.includes("${BING_PHOTO}") ? 99 : 0`))
        : await evaluate(DRAWN);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(SHOTS, `${id}.png`), Buffer.from(data, 'base64'));
    const storage = ready ? await evaluate(STORAGE) : null;

    let notes = [];
    if (drawn < 2 && id !== 'blank' && !photo) {
        // What was there: each canvas's size and whether its context was lost, and how many frames had run.
        const seen = await evaluate(CANVASES);
        if (LIVE) {
            // The live run shares a busy runner with real network: look once more before calling it blank.
            await sleep(RUN_MS);
            const again = await evaluate(DRAWN);
            if (again >= 2) notes.push(`blank at first, drawn ${RUN_MS} ms later (${seen})`);
            else record(`nothing drawn (${seen})`);
        } else record(`nothing drawn (${seen})`);
    } else if (drawn < 2 && id !== 'blank') record('background photo not shown');
    if (storage?.diff?.length) record(`fresh run would save: ${storage.diff.join(', ')} (defaults.js out of step)`);
    if (storage?.foreign?.length) record(`wrote storage outside its namespace: ${storage.foreign.join(', ')}`);
    return { readyMs, drawn, problems: current.problems, notes };
}

// A wallpaper's own checks, tools/smoke/checks/<id>.mjs if it has any: the
// default export is a list of [name, async () => true if it passed]. One that
// also exports `localOnly` needs the fixtures, so the live run skips it (it
// still boots the wallpaper, with real network).
async function stageChecks(id) {
    const file = join(import.meta.dirname, 'smoke/checks', `${id}.mjs`);
    if (!existsSync(file)) return 0;
    const { default: checks, localOnly } = await import(pathToFileURL(file));
    if (LIVE && localOnly) return 0;
    const { check, failed } = checker();
    for (const [name, fn] of checks) await check(`${id}: ${name}`, fn);
    // Leave while the last check's fixtures still answer, so a request
    // already in flight (a video's next range) isn't blamed on the next stage.
    await cdp.send('Page.navigate', { url: 'about:blank' });
    await sleep(300);
    return failed();
}

async function main(only) {
    mkdirSync(SHOTS, { recursive: true });
    const withExtension = !only.length && !LIVE;
    if (withExtension && !existsSync(EXTENSION)) throw new Error('no dist/extension/: run `make extension` first (make smoke does)');
    const launched = await launch({ extension: withExtension ? EXTENSION : null });
    try {
        listen(launched.cdp);
        for (const domain of ['Page', 'Runtime', 'Log']) await cdp.send(`${domain}.enable`);
        await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
        await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=blank` });
        await waitFor(() => evaluate('WP.stage?.ready'));
        const catalog = await evaluate('WP.catalog.map(e => ({ id: e.id, pseudo: !!e.pseudo, disabled: e.disabled || null, network: !!e.network, offline: !!e.offline }))');
        setNetworkHosts(await evaluate('[...new Set(WP.catalog.flatMap(e => Array.isArray(e.network) ? e.network : []))]'));
        if (only.length === 1 && only[0] === 'clock') {
            console.log('clock');
            const failed = await clockSuite();
            console.log(failed ? `smoke ✗ ${failed} failed` : 'smoke ✓ clock · screenshots in dist/smoke/');
            return failed ? 1 : 0;
        }
        if (only.length === 1 && only[0] === 'player') {
            console.log('player');
            const failed = await playerSuite(catalog);
            console.log(failed ? `smoke ✗ ${failed} failed` : 'smoke ✓ player · screenshots in dist/smoke/');
            return failed ? 1 : 0;
        }
        const ids = only.length ? only : catalog.filter(e => !e.pseudo).map(e => e.id);

        let failed = 0;
        console.log('stage              ready   drawn  result');
        for (const id of ids) {
            const entry = catalog.find(e => e.id === id);
            if (!entry) throw new Error(`unknown wallpaper ${id}`);
            const r = await stage(id, entry);
            const verdict = !r.problems.length ? '✓' : entry.disabled ? `– disabled: ${entry.disabled}` : '✗';
            if (verdict === '✗') failed++;
            console.log(`${id.padEnd(18)} ${String(r.readyMs).padStart(5)}ms ${String(r.drawn).padStart(6)}  ${verdict}`);
            if (verdict === '✗') for (const p of [...new Set(r.problems)]) console.log(`    ${p}`);
            for (const n of r.notes) console.log(`    note: ${n}`);
            failed += await stageChecks(id);
        }
        if (!only.length) {
            console.log('player');
            failed += await playerSuite(catalog);
            if (withExtension) {
                console.log('extension');
                failed += await extensionSuite(launched.extensionId);
            }
        }
        const suites = only.length ? '' : withExtension ? ' + player + extension' : ' + player';
        console.log(failed ? `smoke ✗ ${failed} failed` : `smoke ✓ ${ids.length} stages${suites}${LIVE ? ` on ${LIVE}` : ''} · screenshots in dist/smoke/`);
        return failed ? 1 : 0;
    } finally {
        launched.cdp.close();
        launched.chrome.kill();
        await sleep(200);
        rmSync(launched.profile, { recursive: true, force: true });
    }
}

process.exitCode = await main(process.argv.slice(2));
