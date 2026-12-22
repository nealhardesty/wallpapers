// Ice Lanterns on the Lake: an evening lit on frame one, its light warm
// and never pink; taps put out and relight a lantern and send a skater;
// by day the lanterns stand dark; New Year's Eve's hush dims them, and
// a wallpaper that comes up just after midnight sees the whole wave
// relight the lake from the bank out, then the year in candles.
import { sleep } from '../../chrome.mjs';
import { cdp, record, evaluate, waitFor, mouse, stageWith, shoot } from '../harness.mjs';

export default (() => {
    // Of the bright, coloured pixels: how many are rose or magenta, and how many candlelight.
    const HUES = `(m => { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m.canvas, 0, 0, 320, 180);
            const d = g.getImageData(0, 0, 320, 180).data; let n = 0, pink = 0, warm = 0;
            for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), dl = mx - Math.min(r, gg, b);
                if (mx < 0.45 || dl / mx < 0.25) continue; n++; let h = mx === r ? ((gg - b) / dl) % 6 : mx === gg ? (b - r) / dl + 2 : (r - gg) / dl + 4; h *= 60; if (h < 0) h += 360;
                if (h > 265 && h < 345) pink++; else if (h >= 15 && h <= 55) warm++; }
            return { n, pink: n ? pink / n : 0, warm: n ? warm / n : 0 }; })(WP.stage.manager)`;
    const LIT = `(m => { const g = m.scene.groups.filter(g => g.kind === 'lantern'); return { n: g.length, on: g.filter(g => g.level > 0.5).length, mean: g.reduce((s, g) => s + g.level, 0) / Math.max(1, g.length) }; })(WP.stage.manager)`;
    // A point on the picture (the painting's own pixels) to where to click on the page.
    const CSS = (x, y) => `(m => { const [kx, ky, tx, ty] = m.fit(), dx = m.canvas.width / m.view.W, dy = m.canvas.height / m.view.H; return { x: (${x} * kx + tx) / dx, y: (${y} * ky + ty) / dy }; })(WP.stage.manager)`;
    const click = async p => { await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y); await sleep(250); };
    // One size and High, as Lone Tree's and Aurora Cabin's colour checks are: the candlelight counted on
    // the downscaled picture depends on the layout, and Linux's headless window is shorter than a Mac's;
    // on a slow runner Auto also drops to Low (half the pixels, no reflections).
    const pinned = check => async () => {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
        try { return await check(); } finally { await cdp.send('Emulation.clearDeviceMetricsOverride'); }
    };
    return [
        ['an evening on frame one: the lanterns lit, skaters out, the painting finished once; the light warm and never pink; blades scratch the ice; a tap puts a lantern out and lights it again, a tap on the ice sends someone out to it; nothing saved', pinned(async () => {
            if (!await stageWith('ice-lanterns', { configVersion: 1 }, '&seed=7&tier=high&date=2026-12-20T20:30')) return record('not ready');
            const first = await evaluate(`(m => { const T = m.scene, d = T.lit.getContext('2d', { willReadFrequently: true }).getImageData(T.pw >> 1, T.ph - 20, 4, 4).data;
                    return { frames: WP.host.frames.count, lit: d[0] + d[1] + d[2], alpha: d[3], skaters: m.cast.skaters.length, flakes: m.flakes.length, lanterns: m.L.lanterns.length, dark: m.light.dark }; })(WP.stage.manager)`);
            const lit = await evaluate(LIT);
            if (first.frames > 12 || !(first.lit > 30) || first.alpha !== 255) record(`no picture on the first frames: ${JSON.stringify(first)}`);
            if (first.skaters < 4 || first.flakes < 50 || first.lanterns < 40 || first.dark < 0.9) record(`not alive on frame one: ${JSON.stringify(first)}`);
            if (lit.n !== first.lanterns || lit.on < lit.n * 0.9) record(`a dark lake of an evening: ${lit.on} of ${lit.n} lanterns lit`);
            if (!await waitFor(() => evaluate('WP.stage.manager.scene.done'), 30000)) return record('the painting never finished');
            await sleep(2500);
            // The moonlit snow is blue; what is warm is candlelight, and none of it may lean to rose. Six looks
            // over two seconds, pooled: a skater or a flurry crossing the near flames, and their flicker, swing
            // one look's count by a third, and a single look's few rose pixels sit right at the bar. Pooled, CI's
            // Linux has measured 51 to 72 warm pixels a look (gliding skaters linger in front of the near flames),
            // so the floor only asks that there is candlelight at all.
            const looks = [];
            for (let i = 0; i < 6; i++) { if (i) await sleep(400); looks.push(await evaluate(HUES)); }
            const pool = k => looks.reduce((s, h) => s + h[k] * h.n, 0) / looks.length, hues = { warm: pool('warm'), pink: pool('pink') };
            if (!(hues.warm > 40) || hues.pink > hues.warm * 0.1) record(`the light is not candlelight: ${hues.warm.toFixed(1)} candlelit pixels a look, ${hues.pink.toFixed(1)} rose`);
            const scratched = await evaluate(`(m => { const c = m.cast.scratch, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 10) n++; return n; })(WP.stage.manager)`);
            if (!(scratched > 50)) record(`no scratches in the ice: ${scratched}`);
            // A lantern on the near ice: out, and lit again.
            const hit = await evaluate(`(m => { const h = m.scene.hits.filter(h => h.kind === 'lantern' && h.group).sort((a, b) => b.y1 - a.y1)[0]; return h && { x: (h.x0 + h.x1) / 2, y: (h.y0 + h.y1) / 2, i: m.scene.groups.indexOf(h.group) }; })(WP.stage.manager)`);
            if (!hit) return record('no lantern to tap');
            await click(await evaluate(CSS(hit.x, hit.y)));
            await sleep(2500);
            const out = await evaluate(`WP.stage.manager.scene.groups[${hit.i}].level`);
            await click(await evaluate(CSS(hit.x, hit.y)));
            await sleep(1200);
            const back = await evaluate(`WP.stage.manager.scene.groups[${hit.i}].level`);
            if (!(out < 0.2) || !(back > 0.8)) record(`a tap on a lantern: out ${out}, back ${back}`);
            // Open ice, away from every lantern: somebody comes out to it.
            const ice = await evaluate(`(m => { const c = m.cam; for (let fy = 0.5; fy < 0.95; fy += 0.03) for (let fx = 0.3; fx < 0.75; fx += 0.04) { const x = c.W * fx, y = c.hor + (c.Hu - c.hor) * fy, z = c.zAt(y), d = z * c.zm, xm = c.xAt(x, z);
                    if (!m.L.onLand(xm, d) && !m.scene.hits.some(h => x > h.x0 - 20 && x < h.x1 + 20 && y > h.y0 - 20 && y < h.y1 + 20) && m.cast.skaters.every(s => Math.hypot(s.x - xm, s.d - d) > 4)) return { x, y }; } return null; })(WP.stage.manager)`);
            if (!ice) return record('no open ice to tap');
            const sentBefore = await evaluate(`WP.stage.manager.cast.skaters.filter(s => s.goto).length`);
            await click(await evaluate(CSS(ice.x, ice.y)));
            const sent = await evaluate(`WP.stage.manager.cast.skaters.filter(s => s.goto).length`);
            if (!(sent > sentBefore)) record(`a tap on the ice sent nobody out: ${sentBefore} then ${sent}`);
            const saved = await evaluate(`localStorage.getItem('wp:ice-lanterns')`);
            if (saved && saved !== '{"configVersion":1}') record(`storage changed: ${saved}`);
            console.log(`    ice-lanterns: ${first.lanterns} lanterns, ${first.skaters} skaters; ${Math.round(hues.warm)} candlelit pixels to ${Math.round(hues.pink)} rose; ${scratched} scratched pixels`);
            await shoot('ice-lanterns-evening');
            return true;
        })],
        ['by day the lanterns stand dark and people skate; at dusk the lamplighter goes round with a taper and lights them one by one', async () => {
            if (!await stageWith('ice-lanterns', { configVersion: 1 }, '&seed=7&date=2026-12-20T12:30')) return record('not ready by day');
            await sleep(800);
            const day = await evaluate(`(m => ({ lit: m.scene.groups.filter(g => g.kind === 'lantern' && g.level > 0.5).length, dark: m.light.dark, skaters: m.cast.skaters.length, lighter: !!m.lighterNow }))(WP.stage.manager)`);
            if (day.lit > 0 || day.dark > 0.05 || day.skaters < 1 || day.lighter) record(`by day: ${JSON.stringify(day)}`);
            if (!await stageWith('ice-lanterns', { configVersion: 1, sky: 'dusk' }, '&seed=7&date=2026-12-20T17:00')) return record('not ready at dusk');
            await sleep(1500);
            const a = await evaluate(`(m => ({ state: m.lighterNow && m.lighterNow.state, lit: m.scene.groups.filter(g => g.kind === 'lantern' && g.level > 0.5).length, n: m.L.lanterns.length }))(WP.stage.manager)`);
            if (!a.state || a.state === 'done' || a.lit >= a.n / 2) record(`at dusk, no lamplighter going round: ${JSON.stringify(a)}`);
            await sleep(9000);
            const b = await evaluate(`(m => ({ lit: m.scene.groups.filter(g => g.kind === 'lantern' && g.level > 0.5).length }))(WP.stage.manager)`);
            if (!(b.lit > a.lit)) record(`the lamplighter lit nothing in nine seconds: ${a.lit} then ${b.lit}`);
            await shoot('ice-lanterns-dusk');
            return true;
        }],
        ['New Year’s Eve: a hush dims the lanterns before midnight; just after it, the wave relights the lake from the bank out, the far lanterns last, and the year is traced in candles', async () => {
            if (!await stageWith('ice-lanterns', { configVersion: 1 }, '&seed=7&date=2026-12-31T23:59:25')) return record('not ready before midnight');
            await sleep(3000);
            const hush = await evaluate(`(m => ({ tm: m.mid && m.mid.tm, ...${LIT.replace('(WP.stage.manager)', '(m)')} }))(WP.stage.manager)`);
            if (!(hush.tm < 0) || !(hush.mean < 0.45)) record(`no hush before midnight: ${JSON.stringify(hush)}`);
            // Seasonal hands over on the minute: just after midnight, the whole wave still plays.
            if (!await stageWith('ice-lanterns', { configVersion: 1 }, '&seed=7&date=2027-01-01T00:00:04')) return record('not ready after midnight');
            if (!await waitFor(() => evaluate('(m => m.mid && m.mid.tm > 2.5)(WP.stage.manager)'), 8000)) return record('no wave for a wallpaper come up just after midnight');
            const wave = await evaluate(`(m => { const f = m.mid.front, ls = m.L.lanterns, g = m.scene.groups; const lv = l => g[l.group] ? g[l.group].level : g.find(q => q.lantern === l.i).level;
                    const behind = ls.filter(l => l.wave < f - 12), ahead = ls.filter(l => l.wave > f + 40);
                    return { front: Math.round(f), reach: Math.round(m.reach), behind: behind.length, ahead: ahead.length, behindLit: behind.filter(l => lv(l) > 0.6).length, aheadLit: ahead.filter(l => lv(l) > 0.6).length }; })(WP.stage.manager)`);
            if (wave.behind < 3 || wave.ahead < 3 || wave.behindLit < wave.behind * 0.8 || wave.aheadLit > wave.ahead * 0.3) record(`the wave: ${JSON.stringify(wave)}`);
            await shoot('ice-lanterns-wave');
            if (!await waitFor(() => evaluate('(m => m.mid && m.mid.numerals > 0.6)(WP.stage.manager)'), 40000)) return record('no year traced in candles');
            await sleep(800);
            const after = await evaluate(`(m => ({ year: m.candleYear, candles: m.candles ? m.candles.length : 0, ...${LIT.replace('(WP.stage.manager)', '(m)')} }))(WP.stage.manager)`);
            if (after.year !== 2027 || after.candles < 40 || after.on < after.n * 0.95) record(`after the wave: ${JSON.stringify(after)}`);
            console.log(`    ice-lanterns: the wave at ${wave.front} of ${wave.reach} m, ${wave.behindLit}/${wave.behind} behind it lit, ${wave.aheadLit}/${wave.ahead} ahead; ${after.candles} candles for ${after.year}`);
            await shoot('ice-lanterns-year');
            return true;
        }],
        ['a phone held upright: the bank above the gesture bar, lanterns and skaters, the year fits the ice', async () => {
            await cdp.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2, mobile: true });
            try {
                if (!await stageWith('ice-lanterns', { configVersion: 1, midnight: 'year', midnightWhen: 'nightly' }, '&seed=7&date=2026-12-20T20:30&host=android')) return record('not ready on a phone');
                const phone = await evaluate(`(m => ({ kind: m.cam.kind, inset: m.bottom, bank: m.cam.pd(0, 0, m.L.bankD)[1], H: m.H, lanterns: m.L.lanterns.length, skaters: m.cast.skaters.length, box: m.L.numBox, W: m.W }))(WP.stage.manager)`);
                if (phone.kind !== 'upright' || !(phone.inset > 0) || phone.bank > phone.H - phone.inset || phone.lanterns < 30 || phone.skaters < 2) record(`upright: ${JSON.stringify(phone)}`);
                if (phone.box.cx - phone.box.w / 2 < 0 || phone.box.cx + phone.box.w / 2 > phone.W) record(`the year would run off the phone: ${JSON.stringify(phone.box)}`);
                await shoot('ice-lanterns-phone');
            } finally { await cdp.send('Emulation.clearDeviceMetricsOverride'); }
            return true;
        }],
    ];
})();
