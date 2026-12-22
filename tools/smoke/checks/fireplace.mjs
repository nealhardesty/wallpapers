// Fireplace: the wood is baked before the first frame, with char that
// glows in zones, a coal bed and the grate; a pop flashes the zone it
// bursts from and then lets it go; and the glow breathes on its own.
import { sleep } from '../../chrome.mjs';
import { WEB, cdp, record, evaluate, waitFor, stageWith, press, shoot } from '../harness.mjs';

export default [['the stacks and the pieces; L drops a log and lands a fresh one that steams; W lays the wood again', async () => {
    if (!await stageWith('fireplace', { configVersion: 2, stack: 'cabin', pieces: ['rounds', 'splits', 'sticks', 'snapped', 'punky'], logCount: 6, burn: 'cycle', burnMinutes: 5 }, '&seed=7')) return record('no boot with a cabin');
    let s = await evaluate('(m => ({ logs: m.logs.length, endOn: m.logs.filter(l => l.endOn).length, sticks: m.logs.filter(l => l.kind === "stick" || l.kind === "twig").length, level: m.level }))(WP.stage.manager)');
    if (s.logs < 10 || !s.endOn || !s.sticks || !(s.level > 0.95)) record(`the cabin: ${JSON.stringify(s)}`);
    await shoot('fireplace-cabin');
    await press('l');
    await sleep(900);
    s = await evaluate('(m => ({ logs: m.logs.length, stats: m.stats, fresh: !!m.fresh, dropping: m.logs.filter(l => l.drop).length, steam: m.smoke.filter(p => p.steam).length, phase: m.burn.phase }))(WP.stage.manager)');
    if (s.stats.freshLogs !== 1 || s.stats.collapses !== 1 || !s.fresh || s.phase !== 'catching' || s.steam < 1) record(`L: ${JSON.stringify(s)}`);
    await press('w');
    s = await evaluate('(m => ({ stack: m.config.stack, logs: m.logs.length }))(WP.stage.manager)');
    if (s.stack !== 'teepee') record(`W: ${JSON.stringify(s)}`);
    return true;
}], ['wood, coals and iron baked by frame one; a pop flashes its zone; the glow breathes', async () => {
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=fireplace&seed=7` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    const first = await evaluate(`(m => ({ frames: WP.host.frames.count, logs: m.logs.length,
            baked: m.logs.filter(l => l.art && l.art.zones.length >= 2).length,
            hot: m.logs.filter(l => l.hotPoints.length > 0).length,
            species: [...new Set(m.logs.map(l => l.species))], cuts: [...new Set(m.logs.map(l => l.cut))],
            tiles: m.bedArt ? m.bedArt.tiles.length : 0, chunks: m.bed ? m.bed.chunks.length : 0, iron: !!m.iron }))(WP.stage.manager)`);
    if (first.frames > 10) record(`the first frame came at ${first.frames}`);
    if (first.baked !== first.logs || first.logs < 4) record(`not every log baked: ${JSON.stringify(first)}`);
    if (first.hot < first.logs / 2) record(`hardly any log glows: ${first.hot} of ${first.logs}`);
    if (first.tiles < 6 || first.chunks < 100 || !first.iron) record(`no coal bed or grate: ${JSON.stringify(first)}`);
    const popped = await evaluate(`(m => { m.triggerPop(); const b = m.popBursts[m.popBursts.length - 1]; return b ? b.zone.index : -1; })(WP.stage.manager)`);
    await sleep(120);
    const flash = await evaluate('Math.max(...WP.stage.manager.logs.flatMap(l => l.zones.map(z => z.pop)))');
    await sleep(900);
    const after = await evaluate('Math.max(...WP.stage.manager.logs.flatMap(l => l.zones.map(z => z.pop)))');
    if (popped < 0 || flash < 0.2) record(`a pop didn't flash its zone: zone ${popped}, pop ${flash}`);
    if (after !== 0) record(`a pop's flash never settled: ${after}`);
    // The glow breathes: a zone's warmth over two seconds isn't constant
    const pulse = 'WP.stage.manager.sampleNoise(1.1 - WP.stage.manager.elapsed * 0.12, WP.stage.manager.elapsed * 0.35 + WP.stage.manager.logs[0].zones[1].seed)';
    const samples = [];
    for (let i = 0; i < 8; i++) {
        samples.push(await evaluate(pulse));
        await sleep(250);
    }
    if (Math.max(...samples) - Math.min(...samples) < 0.02) record(`the glow didn't breathe: ${samples.map(s => s.toFixed(2))}`);
    console.log(`    fireplace: ${first.logs} logs (${first.species.join(', ')}; ${first.cuts.join(', ')}), ${first.chunks} coals in ${first.tiles} tiles; a pop flashed zone ${popped} to ${flash.toFixed(2)}`);
    return true;
}]];
