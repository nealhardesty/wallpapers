// Humbug Lane (SPEC §10.45): a street on frame one that passes for ever,
// each layer at its own pace; the painted look brushes itself and
// finishes; four looks of the same lots; every tap; a drag, and Android's
// swipes; a phone, close, wide, night, Low and a bare street; settings live;
// a resize.
import { sleep } from '../../chrome.mjs';
import { cdp, record, evaluate, waitFor, DRAWN, mouse, counts, drag, stageWith, shoot } from '../harness.mjs';

export default [
    ['a street on frame one with everybody about; it passes, each layer at its own pace; the painting finishes; a kilometre on there is still a street, and what is behind is forgotten', async () => {
        if (!await stageWith('humbug-lane', null, '&seed=7')) return record('not ready');
        await sleep(250);
        const size = `({ frames: WP.host.frames.count, lot: m.items.lot.size, back: m.items.back.size, hill: m.items.hill.size, mount: m.items.mount.size, ground: m.items.ground.size, lamp: m.items.lamp.size, fore: m.items.fore.size, flakes: m.flakes.length,
                people: m.cast.ents.filter(e => e.kind === 'person').length, cats: m.cast.ents.filter(e => e.kind === 'cat').length, cars: m.cast.ents.filter(e => e.kind === 'vehicle').length, lots: m.street.lots.length })`;
        const first = await counts(size);
        if (first.frames > 30 || first.lot < 4 || first.back < 5 || first.hill < 2 || first.mount < 2 || first.ground < 3 || first.lamp < 2 || first.fore < 2) record(`not a street on the first frames: ${JSON.stringify(first)}`);
        if (first.flakes < 100 || first.people < 4 || first.cars < 1) record(`nobody about on the first frames: ${JSON.stringify(first)}`);
        if (await evaluate(DRAWN) < 12) record('barely drawn');
        // (Asked in one go with the queue: the street is passing, and the next lot to come up is brushed in its turn.)
        const done = await waitFor(() => counts(`m.queue.length === 0 && ({ all: ['lot', 'back', 'hill', 'mount', 'ground', 'lamp', 'fore'].every(k => [...m.items[k].values()].every(it => it.spr.done && (!it.lit || it.lit.done))), lit: [...m.items.lot.values()].filter(it => it.lit).length })`), 40000);
        if (!done) return record('the brush never finished');
        if (!done.all || done.lit < 3) record(`sprites left unbrushed: ${JSON.stringify(done)}`);
        await shoot('humbug-lane-painted');
        // Two seconds of passing: a metre a second, and the far layers slower.
        const at = `({ cam: m.cam, lot: m.sx('lot', 100), back: m.sx('back', 100), hill: m.sx('hill', 100), mount: m.sx('mount', 100), fore: m.sx('fore', 100), ppm: m.F.ppm, t: performance.now() })`;
        const a = await counts(at); await sleep(2000); const b = await counts(at);
        const secs = (b.t - a.t) / 1000, moved = b.cam - a.cam, d = k => (a[k] - b[k]) / (a.lot - b.lot);
        if (Math.abs(moved / secs - 1) > 0.2) record(`a stroll of ${(moved / secs).toFixed(2)} m/s`);
        if (Math.abs((a.lot - b.lot) - moved * a.ppm) > 2 || Math.abs(d('back') - 0.42) > 0.02 || Math.abs(d('hill') - 0.11) > 0.02 || Math.abs(d('mount') - 0.045) > 0.02 || Math.abs(d('fore') - 1.3) > 0.03) record(`the layers' paces: back ${d('back').toFixed(3)}, hill ${d('hill').toFixed(3)}, mountains ${d('mount').toFixed(3)}, front ${d('fore').toFixed(3)} of the street's`);
        // A kilometre on, at once.
        await counts('(m.cam += 1000, 0)');
        await sleep(900);
        const far = await counts(size), where = await counts(`({ cam: m.cam, min: Math.min(...[...m.items.lot.values()].map(it => it.x)), max: Math.max(...[...m.items.lot.values()].map(it => it.x + it.s.w)), view: m.F.view, first: m.street.lots[0].x, ents: m.cast.ents.length, stale: m.cast.ents.filter(e => Math.abs(e.x - m.cam) > m.F.view + 40).length })`);
        if (far.lot < 4 || far.back < 5 || far.hill < 2 || far.mount < 2 || far.ground < 3 || far.lamp < 2) record(`no street a kilometre on: ${JSON.stringify(far)}`);
        if (where.min > where.cam || where.max < where.cam + where.view || where.first < where.cam - where.view * 2 - 80) record(`the street a kilometre on: ${JSON.stringify(where)}`);
        if (far.lots > 60 || where.stale) record(`it remembers what is behind: ${far.lots} lots, ${where.stale} of the cast left there`);
        if (far.people < 1) record('nobody about a kilometre on');
        if (!await waitFor(() => counts('m.queue.length === 0'), 40000)) return record('the brush never finished a kilometre on');
        await shoot('humbug-lane-far');
        console.log(`    humbug-lane: ${first.lot} lots, ${first.back} behind, ${first.people} people, ${first.cats} cats on frame ${first.frames}; ${(moved / secs).toFixed(2)} m/s`);
        return true;
    }],
    ['four looks of one street: the same lots in each, each its own picture, each with its own pen', async () => {
        // A stretch left of where the street starts has a negative number: its bulbs twinkle without an error.
        if (!await stageWith('humbug-lane', null, '&seed=7')) return record('not ready');
        const tw = await counts(`(() => { const it = [...m.items.fore.values()].find(it => it.s.i < 0); if (!it) return 'no stretch left of the start'; it.rec.bulbs = [[1, 1, '#ffffff', 0.06], [2, 1, '#ffffff', 0.06], [3, 1, '#ffffff', 0.06]]; m.time = 0.01; try { m.draw(); return 'ok'; } catch (e) { return String(e); } })()`);
        if (tw !== 'ok') record(`the twinkle on the first frames: ${tw}`);
        const seen = {};
        const PICTURE = `(() => { const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(document.querySelector('canvas'), 0, 0, 64, 36); return Array.from(g.getImageData(0, 0, 64, 36).data); })()`;
        for (const style of ['painted', 'bricks', 'storybook', 'picturebook']) {
            if (!await stageWith('humbug-lane', { configVersion: 1, style, speed: 0, people: 0, traffic: 0, snowfall: 0, smoke: false, windowsChange: false }, '&seed=7')) return record(`${style}: not ready`);
            await sleep(300);
            if (!await waitFor(() => counts('m.queue.length === 0'), 40000)) return record(`${style}: never finished`);
            await sleep(200);
            seen[style] = await counts(`({ lots: m.street.lots.slice(0, 14).map(l => l.kind + Math.round(l.w * 10)).join(' '), pen: HumbugPens.STYLES[m.config.style].Pen.name, id: HumbugPens.STYLES[m.config.style].id })`);
            seen[style].px = await evaluate(PICTURE);
            if (await evaluate(DRAWN) < 12) record(`${style}: barely drawn`);
            if (seen[style].id !== style) record(`${style} drawn as ${seen[style].id}`);
            await shoot(`humbug-lane-${style}`);
        }
        const styles = Object.keys(seen);
        for (const s of styles) if (seen[s].lots !== seen.painted.lots) record(`${s}: another street: ${seen[s].lots}`);
        for (let i = 0; i < styles.length; i++) for (let j = i + 1; j < styles.length; j++) {
            const p = seen[styles[i]].px, q = seen[styles[j]].px; let sum = 0;
            for (let k = 0; k < p.length; k++) sum += Math.abs(p[k] - q[k]);
            if (sum / p.length < 2.5) record(`${styles[i]} and ${styles[j]} are the same picture (${(sum / p.length).toFixed(2)} a channel)`);
        }
        if (new Set(styles.map(s => seen[s].pen)).size < 3) record(`the pens: ${styles.map(s => seen[s].pen)}`);
        return true;
    }],
    // (Pinned to one tier: Auto on a slow runner would draw the street again mid-check, and a sprite drawn again forgets a tap.)
    ['the grand and the strange: every hall, station and place, and every sort of shop and bookshop, comes by, draws, has its company and answers a tap', async () => {
        if (!await stageWith('humbug-lane', { configVersion: 1, style: 'storybook', speed: 0, snowfall: 0, smoke: false, windowsChange: false, books: 1.4, civic: 1.4, setPieces: 1.6 }, '&seed=7&tier=high')) return record('not ready');
        await sleep(400);
        const KINDS = ['musichall', 'station', 'firestation', 'icehouse', 'orphanage', 'library', 'kiosk', 'canal', 'market', 'almshouses', 'observatory', 'abbey'];
        const SHOPS = ['puppets', 'glass', 'cheese', 'printer', 'umbrellas', 'pawn', 'fish', 'lanterns', 'birds', 'antiquarian', 'childrens', 'maps', 'secondhand', 'tales', 'poetry', 'stationer', 'bookcat'];
        const where = await counts(`(() => { m.street.ensure(m.cam + 16000); m.backStreet.ensure(m.cam + 16000); const at = {}; for (const l of m.street.lots) { const k = l.shop ? l.shop.type : l.kind; if (at[k] === undefined && l.x > m.cam + 40) at[k] = l.i; } return { at, far: [...new Set(m.backStreet.lots.map(l => l.kind))] }; })()`);
        for (const k of [...KINDS, ...SHOPS]) if (where.at[k] === undefined) record(`no ${k} in 16 km`);
        for (const k of ['gasometer', 'wheel', 'viaduct']) if (!where.far.includes(k)) record(`no ${k} behind the roofs in 16 km`);
        // Each: brought into view, drawn, peopled; then tapped where it answers.
        const POINT = { musichall: 's => [s.w / 2, 2]', station: 's => [s.hall.x + s.hall.w / 2, 6]', firestation: 's => [s.w / 2, 1]', icehouse: 's => [2, 2]', orphanage: 's => [0.6, 0.5]', library: 's => [s.lions[0], 1.8]', kiosk: 's => [s.w / 2, 1]', canal: 's => [s.w / 2, 3]', market: 's => [s.w / 2, 2]', almshouses: 's => [s.w / 2, 2]', observatory: 's => [s.dome.x, s.dome.y + 1]', abbey: 's => [s.arch.x, 3]' };
        const SHOP = 's => { const w = s.windows.find(w => w.kind === "shop"); return [w.x + w.w / 2, w.y + w.h / 2]; }';
        const answered = [], silent = [];
        // (In the street's order: what is passed is forgotten.)
        for (const k of [...KINDS, ...SHOPS].filter(k => where.at[k] !== undefined).sort((a, b) => where.at[a] - where.at[b])) {
            const i = where.at[k];
            await counts(`(() => { const l = m.street.lots.find(l => l.i === ${i}); m.cam = l.x + l.w / 2 - m.F.view / 2; })()`);
            if (!await waitFor(() => counts(`m.items.lot.has(${i}) && m.items.lot.get(${i}).peopled && m.queue.length === 0`), 20000)) { record(`${k}: never drawn`); continue; }
            const r = await counts(`(() => { const it = m.items.lot.get(${i}), s = it.s, [x, y] = (${POINT[k] || SHOP})(s), fx = m.cast.fx.length, said = m.cast.special(it, x, y);
                    return { said, fx: m.cast.fx.length - fx, state: ['open', 'ring', 'toot', 'slide', 'yawn', 'aim', 'curtain', 'baubles', 'grumble', 'pop', 'leap', 'dark', 'spark'].filter(n => it[n] !== undefined && it[n] !== null && it[n] !== 0),
                        company: m.cast.ents.filter(e => e.lot === s.i).length, live: !!(HumbugPlaces.LIVE[s.kind] || (s.shop && HumbugPlaces.LIVE_SHOP[s.shop.type])) }; })()`);
            if (!r.said || !(r.fx > 0 || r.state.length)) silent.push(`${k} ${JSON.stringify(r)}`); else answered.push(k);
            if (['musichall', 'orphanage', 'almshouses', 'market', 'library'].includes(k) && r.company < 1) record(`${k}: nobody there`);
            if (k === 'library' || k === 'canal' || k === 'secondhand') { await sleep(500); await shoot(`humbug-lane-${k}`); }
        }
        if (silent.length) record(`no answer to a tap: ${silent.join('; ')}`);
        // And with the real mouse: the music hall's name in lights chases faster, and its doors open.
        const hall = await counts(`(() => { m.street.ensure(m.cam + 2000); const l = m.street.lots.find(l => l.kind === 'musichall' && l.x > m.cam + 30); return l ? l.i : undefined; })()`);
        if (hall !== undefined) {
            await counts(`(() => { const l = m.street.lots.find(l => l.i === ${hall}); m.cam = l.x + l.w / 2 - m.F.view / 2; })()`);
            await waitFor(() => counts(`m.items.lot.has(${hall}) && m.queue.length === 0`), 20000);
            const p = await counts(`(() => { const it = m.items.lot.get(${hall}), l = m.F.layers.lot; it.open = 0; return { x: m.sx('lot', it.x) + it.s.w / 2 * l.ppm, y: l.footY - 9.6 * l.ppm }; })()`);
            await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y); await sleep(300);
            if (!await counts(`m.items.lot.get(${hall}).open > m.cast.t`)) record('a tap on the music hall’s name: the doors stayed shut');
        }
        console.log(`    humbug-lane: ${answered.length} places and shops answered a tap (${answered.join(', ')})`);
        return true;
    }],
    ['taps: a window lights and somebody waves, a cat gets a heart, the carollers sing, the tavern cheers and its door opens, the bells ring, a tree sparkles, the sky gives a flurry; M makes merry; nothing saved', async () => {
        if (!await stageWith('humbug-lane', { configVersion: 1, speed: 0, windowsChange: false, cats: 16 }, '&seed=7&tier=high')) return record('not ready');
        await sleep(400);
        const tap = async (x, y) => { await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await sleep(120); };
        // A window, with the real mouse: it changes, and one that comes on has somebody at it.
        const win = await counts(`(() => { for (const it of m.items.lot.values()) for (let i = 0; i < it.s.windows.length; i++) { const w = it.s.windows[i], [x, y, rw, rh] = it.rects[i], px = m.sx('lot', it.x) + (x + rw / 2) * m.F.ppm, py = m.F.layers.lot.footY - (y + rh / 2) * m.F.ppm; if (w.kind === 'sash' && !it.on[i] && w.f > 0 && px > 60 && px < innerWidth - 60 && py > 40) { const wx = it.x + x + rw / 2; m.cast.ents = m.cast.ents.filter(e => Math.abs(e.x - wx) > 1.6); return { lot: it.s.i, i, px, py }; } } return null; })()`);      // (nobody left sitting in front of it: a cat on the sill would take the tap)
        if (!win) return record('no dark window in sight');
        await tap(win.px, win.py);
        await sleep(600);
        const lit = await counts(`(it => ({ on: it.on[${win.i}], fade: it.fade[${win.i}], wave: !!(it.wave && it.wave.has(${win.i})) }))(m.items.lot.get(${win.lot}))`);
        if (!lit.on || lit.fade < 0.9 || !lit.wave) record(`a tap on a dark window: ${JSON.stringify(lit)}`);
        await tap(win.px, win.py); await sleep(600);
        if (await counts(`m.items.lot.get(${win.lot}).fade[${win.i}]`) > 0.1) record('a second tap did not put it out');
        // A cat.
        const place = `(e => { const G = HumbugLogic.GROUND, wall = e.z >= G.base, sc = (wall ? 1 : HumbugLogic.laneScale(e.z)) * (e.kind === 'person' ? 1.3 : 1.45); return { x: (e.x - m.camNow()) * m.F.ppm, y: m.F.y(wall ? G.base : e.z) - (e.y || 0) * m.F.ppm - (e.h || 0.5) * m.F.ppm * sc / 2 }; })`;
        const cat = await counts(`(() => { const e = m.cast.ents.find(e => e.kind === 'cat' && e.pose !== 'walk' && (e.x - m.camNow()) * m.F.ppm > 60 && (e.x - m.camNow()) * m.F.ppm < innerWidth - 60); return e ? ${place}(e) : null; })()`);
        if (!cat) record('no cat in sight, with sixteen asked for'); else { await tap(cat.x, cat.y); if (!await counts(`m.cast.fx.some(f => f.kind === 'heart')`)) record('a tapped cat: no heart'); }
        // Carollers: put a choir in the middle and tap one of them.
        await counts('(m.cast.choir(m.camNow() + m.F.view / 2), 0)');
        // (Nobody else in the choir's way: a cat, a dog or a child passing would take the tap.)
        const singer = await counts(`(() => { const s = m.cast.ents.filter(e => e.choir).at(-1); m.cast.ents = m.cast.ents.filter(e => e.choir || Math.abs(e.x - s.x) > 2.5); return ${place}(s); })()`);
        await counts('(m.cast.fx.length = 0, 0)');
        await tap(singer.x, singer.y);
        const sung = await counts(`({ loud: m.cast.ents.filter(e => e.choir && e.loud > 0.5).length })`);
        await sleep(1200);
        if (sung.loud < 3 || !await counts(`m.cast.fx.filter(f => f.kind === 'note').length >= 2`)) record(`the carollers: ${JSON.stringify(sung)}, and too few notes`);
        await shoot('humbug-lane-carols');
        // The tavern, the church and the square, wherever they are down the street.
        const goTo = async kind => { const ok = await counts(`(() => { m.street.ensure(m.cam + 4000); const l = m.street.lots.find(l => l.kind === '${kind}' && l.x > m.cam + 60); if (!l) return false; m.cam = l.x + l.w / 2 - m.F.view / 2; return true; })()`); await sleep(700); await waitFor(() => counts('m.queue.length === 0'), 20000); return ok; };      // (drawn before the tap: a sprite brushed afterwards is a new one, and forgets the tap)
        // (The one goTo brought to the middle, not one half off the edge.)
        const onLot = (kind, expr) => counts(`(() => { const it = [...m.items.lot.values()].filter(it => it.s.kind === '${kind}').sort((a, b) => Math.abs(m.sx('lot', a.x + a.s.w / 2) - innerWidth / 2) - Math.abs(m.sx('lot', b.x + b.s.w / 2) - innerWidth / 2))[0]; const s = it.s, at = (x, y) => ({ x: m.sx('lot', it.x) + x * m.F.ppm, y: m.F.layers.lot.footY - y * m.F.ppm }); return (${expr}); })()`);
        if (!await goTo('pub')) return record('no tavern in 4 km');
        const pub = await onLot('pub', `(m.cast.ents = m.cast.ents.filter(e => e.lot !== s.i && !(e.x > s.x - 1 && e.x < s.x + s.w + 1)), { ...at(s.w / 2, s.shop.fasciaY + 0.3), i: s.i })`);      // (nobody in front of it: the fiddler or a cat on the barrels would take the tap)        // its board: a cat may be sitting on the step
        await tap(pub.x, pub.y);
        const cheer = await counts(`({ cheer: m.cast.pub.get(${pub.i})?.cheer, open: m.items.lot.get(${pub.i}).open > m.cast.t })`);
        if (!(cheer.cheer > 0.5) || !cheer.open) record(`a tap on the tavern: ${JSON.stringify(cheer)}`);
        await sleep(300); await shoot('humbug-lane-tavern');
        if (!await goTo('church')) return record('no church in 4 km');
        const tower = await onLot('church', `({ ...at(s.bell.x, s.tower.h * 0.9), i: s.i })`);
        await tap(tower.x, tower.y);
        const rung = await counts(`({ ring: m.items.lot.get(${tower.i}).ring, rings: m.cast.rings.length, rang: [...m.items.lot.values()].filter(it => it.ring > 0).map(it => it.s.kind + ' ' + it.s.i), aimed: ${tower.i}, at: [${tower.x}, ${tower.y}], view: innerWidth })`);
        if (!(rung.ring > 0.5) || rung.rings < 1) record(`a tap on the tower: ${JSON.stringify(rung)}`);
        if (await counts('m.bells()') !== undefined) record('B said there was no church, at the church');
        await shoot('humbug-lane-church');
        if (!await goTo('square')) return record('no square in 4 km');
        const tree = await onLot('square', `({ ...at(s.tree.x, s.tree.h * 0.5), i: s.i, bulbs: it.rec.bulbs.length })`);
        await tap(tree.x, tree.y);
        if (tree.bulbs < 30 || !await counts(`m.items.lot.get(${tree.i}).spark > m.time`)) record(`a tap on the great tree (${tree.bulbs} bulbs) did not set it sparkling`);
        if (await counts(`m.cast.ents.filter(e => e.choir).length`) < 3) record('no carollers by the tree');
        await sleep(300); await shoot('humbug-lane-square');
        // The sky, and M.
        await tap(300, 12);
        if (!(await counts('m.gust') > 0.8)) record('a tap on the sky: no flurry');
        await counts('(m.merry(), 0)');
        const merry = await counts(`({ waving: m.cast.ents.filter(e => e.kind === 'person' && e.wave > 0).length, walkers: m.cast.ents.filter(e => e.kind === 'person' && e.moving && !e.skater).length })`);
        if (merry.walkers && merry.waving < merry.walkers) record(`M: ${merry.waving} of ${merry.walkers} waving`);
        if (await evaluate(`localStorage.getItem('wp:humbug-lane')`) !== JSON.stringify({ configVersion: 1, speed: 0, windowsChange: false, cats: 16 })) record('a tap saved something');
        return true;
    }],
    ['a drag shoves the street along and it eases back into its stroll; on Android a sideways swipe is the home screen’s, the screens pan the layers, and the street stands above the gesture bar', async () => {
        if (!await stageWith('humbug-lane', { configVersion: 1, style: 'storybook' }, '&seed=7')) return record('not ready');
        await sleep(300);
        const a = await counts('({ cam: m.cam, ppm: m.F.ppm })');
        await drag([[900, 400], [860, 400], [800, 400], [720, 400], [640, 400], [560, 400], [500, 400]]);
        const b = await counts('({ cam: m.cam, push: m.push })');
        if (b.cam - a.cam < 400 / a.ppm * 0.9) record(`a 400 px drag moved the street ${(b.cam - a.cam).toFixed(1)} m`);
        if (!(b.push > 1)) record(`let go, it had no shove: ${b.push}`);
        await sleep(3500);
        const c = await counts('({ push: m.push, speed: m.camSpeed })');
        if (Math.abs(c.speed - 1) > 0.15) record(`three seconds on it had not eased back: ${JSON.stringify(c)}`);
        if (!await stageWith('humbug-lane', { configVersion: 1, style: 'storybook' }, '&seed=7&host=android')) return record('not ready on Android');
        await sleep(300);
        const d = await counts('({ cam: m.cam, yb: m.F.yb, H: innerHeight, foot: m.F.layers.ground.footY })');
        await drag([[900, 400], [800, 400], [700, 400], [600, 400], [500, 400]], 8);
        const e = await counts('({ cam: m.cam, push: m.push })');
        if (e.cam - d.cam > 1.5 || e.push) record(`Android: a sideways swipe moved the street ${(e.cam - d.cam).toFixed(1)} m`);
        if (d.yb !== d.H - 48 || d.foot !== d.yb) record(`Android: the picture's foot at ${d.yb} of ${d.H}`);
        const before = await counts(`({ lot: m.sx('lot', m.cam), hill: m.sx('hill', m.cam) })`);
        await counts('(m.onScroll(1), 0)'); await sleep(900);
        const after = await counts(`({ lot: m.sx('lot', m.cam), hill: m.sx('hill', m.cam), now: m.scrollNow })`);
        if (after.now < 0.95 || !(before.lot - after.lot > 100) || !(before.hill - after.hill > 5) || !(before.hill - after.hill < (before.lot - after.lot) * 0.2)) record(`a swipe to the last home screen: ${JSON.stringify({ before, after })}`);
        return true;
    }],
    ['a phone held upright, close, wide by night, Low, and a bare street with nobody on it: each a picture', async () => {
        const view = async (name, settings, query, viewport) => {
            if (viewport) await cdp.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1, mobile: viewport.width < 600 });
            const ok = await stageWith('humbug-lane', settings, `&seed=7${query}`);
            if (!ok) { record(`${name}: not ready`); return null; }
            await sleep(500);
            await waitFor(() => counts('m.queue.length === 0'), 40000);
            await sleep(150);
            const got = await counts(`({ span: m.F.span, view: m.F.view, lots: m.items.lot.size, flakes: m.flakes.length, ents: m.cast.ents.length, passes: m.penOptions('lot', 1).quality.passes, res: m.res, top: Math.max(...[...m.items.lot.values()].map(it => it.s.top)) })`);
            if (await evaluate(DRAWN) < 10) record(`${name}: barely drawn`);
            await shoot(`humbug-lane-${name}`);
            return got;
        };
        const phone = await view('phone', { configVersion: 1 }, '&host=android', { width: 412, height: 915 });
        await cdp.send('Emulation.clearDeviceMetricsOverride');
        if (phone && (phone.span !== 30 || phone.lots < 2 || phone.view < 12)) record(`a phone: ${JSON.stringify(phone)}`);
        const close = await view('close', { configVersion: 1, framing: 'close', style: 'bricks' }, '');
        const wide = await view('wide', { configVersion: 1, framing: 'wide', hour: 'night', style: 'picturebook' }, '');
        if (close && wide && !(close.view < wide.view * 0.45 && close.lots < wide.lots)) record(`close shows ${close?.view} m, wide ${wide?.view}`);
        const high = await view('high', { configVersion: 1 }, '&tier=high'), low = await view('low', { configVersion: 1 }, '&tier=low');
        if (high && low && !(low.flakes < high.flakes * 0.5 && low.passes === 2 && high.passes === 4)) record(`Low: ${JSON.stringify(low)}; High: ${JSON.stringify(high)}`);
        const bare = await view('bare', { configVersion: 1, cheer: 0, shops: 0, pubs: 0, works: 0, setPieces: 0, people: 0, carolers: false, traffic: 0, cats: 0, dogs: 0, squirrels: 0, bandits: 0, robins: false, snowfall: 0, smoke: false, moon: false, stars: false, windowsChange: false, speed: 0 }, '');
        if (bare && (bare.ents !== 0 || bare.lots < 4)) record(`a bare street: ${JSON.stringify(bare)}`);
        return true;
    }],
    ['settings live: a new look or hour draws the same street again; trimmings build a new one; the weather and the company draw nothing again; L goes round the four looks', async () => {
        if (!await stageWith('humbug-lane', null, '&seed=7&tier=high')) return record('not ready');
        await sleep(400);
        const state = `({ bakes: m.bakes, first: m.street.lots[0].seed, lots: m.street.lots.slice(0, 8).map(l => l.kind).join(), sprite: [...m.items.lot.values()][0].spr.cv.width, style: m.config.style, ents: m.cast.ents.length })`;
        // (A slow runner may not have laid the new street out yet: wait for its first lots.)
        const set = async change => { await counts(`(m.applySettings({ ...m.config, ...${JSON.stringify(change)} }), 0)`); await waitFor(() => counts('!!(m.items.lot && m.items.lot.size)'), 8000); };
        const a = await counts(state);
        await set({ snowfall: 2, wind: 1.5, people: 2, cats: 12, speed: 2 }); await sleep(200);
        const b = await counts(state);
        if (b.bakes !== a.bakes || b.lots !== a.lots) record('the weather drew the street again');
        await set({ hour: 'night' }); await sleep(300);
        const c = await counts(state);
        if (c.bakes !== b.bakes + 1 || c.lots !== a.lots) record(`night: ${JSON.stringify(c)}`);
        await set({ cheer: 0.3 }); await sleep(300);
        const d = await counts(state);
        if (d.first === c.first && d.lots === c.lots && await counts('m.street.config.cheer') !== 0.3) record('new trimmings, the old street');
        if (await counts('m.street.config.cheer') !== 0.3) record('the new street was not built with the new trimmings');
        await set({ framing: 'wide' }); await sleep(300);
        const e = await counts(`({ span: m.F.span, lots: m.items.lot.size, fits: [...m.items.lot.values()].every(it => Math.abs(it.spr.k - m.F.ppm * m.res) < 1e-6) })`);
        if (e.span !== 40 || e.lots < 6 || !e.fits) record(`wide, live: ${JSON.stringify(e)}`);
        // Everything at once, as Reset sends it: each change is answered.
        await set({ cheer: 1.2, framing: 'mid', hour: 'dusk', moon: false }); await sleep(300);
        const all = await counts(`({ span: m.F.span, cheer: m.street.config.cheer, hour: m.config.hour, fits: [...m.items.lot.values()].every(it => Math.abs(it.spr.k - m.F.ppm * m.res) < 1e-6) })`);
        if (all.span !== 24 || all.cheer !== 1.2 || !all.fits) record(`four settings at once: ${JSON.stringify(all)}`);
        // Drawing it again makes nobody twice, and a window that was tapped stays as it was.
        await set({ speed: 0, windowsChange: false }); await sleep(600);
        const who = `({ bound: m.cast.ents.filter(e => e.lot !== undefined || e.lamp !== undefined).length, on: [...m.items.lot.values()].map(it => it.on.join('')).join('|') })`;
        await counts(`(it => { it.on[0] = !it.on[0]; })([...m.items.lot.values()].find(it => it.on.length))`);
        const before = await counts(who);
        const looks = [];
        for (let i = 0; i < 4; i++) { looks.push(await counts('m.nextLook()')); await sleep(250); await waitFor(() => counts('!!(m.items.lot && m.items.lot.size)'), 8000); if (await evaluate(DRAWN) < 10) record(`after L (${looks.at(-1)}): barely drawn`); }
        if (new Set(looks).size !== 4 || await counts('m.config.style') !== 'painted') record(`L: ${looks.join(', ')}`);
        const again = await counts(who);
        if (again.bound !== before.bound || again.on !== before.on) record(`drawn again four times: ${before.bound} at home became ${again.bound}; windows ${again.on === before.on ? 'kept' : 'changed'}`);
        // And four more with no frame between them (a slow machine, a held key).
        await counts('(m.nextLook(), m.nextLook(), m.nextLook(), m.nextLook(), 0)'); await sleep(400); await waitFor(() => counts('!!(m.items.lot && m.items.lot.size)'), 8000);
        const fast = await counts(who);
        if (fast.bound !== before.bound || fast.on !== before.on) record(`four looks in one frame: ${before.bound} at home became ${fast.bound}; windows ${fast.on === before.on ? 'kept' : 'changed'}`);
        return true;
    }],
    ['a resize: a wider window shows more of the same street with nothing drawn again; a taller one draws it again at its new size, and everybody is still on the pavement', async () => {
        if (!await stageWith('humbug-lane', { configVersion: 1, style: 'storybook', speed: 0 }, '&seed=7&tier=high')) return record('not ready');
        await sleep(400);
        const state = `({ bakes: m.bakes, W: m.F.W, ppm: m.F.ppm, lots: m.items.lot.size, canvas: m.canvas.width, walker: (() => { const e = m.cast.ents.find(e => e.kind === 'person' && e.moving && !e.skater); return e ? m.F.yb - m.F.y(e.z) : null; })(), flakes: m.flakes.every(f => f.x <= m.F.W + 8), reach: Math.max(...[...m.items.lot.values()].map(it => m.sx('lot', it.x + it.s.w))) })`;
        const a = await counts(state), height = await evaluate('innerHeight');
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1900, height, deviceScaleFactor: 1, mobile: false }); await sleep(500);
        await waitFor(() => counts(`m.items.lot.size && Math.max(...[...m.items.lot.values()].map(it => m.sx('lot', it.x + it.s.w))) >= 1900`), 8000);      // (a slow runner takes a few frames to lay out the new width)
        const b = await counts(state);
        // (The street reaches the new edge: one wide hall or station may fill the extra width alone.)
        if (b.W !== 1900 || b.bakes !== a.bakes || Math.abs(b.ppm - a.ppm) > 1e-9 || b.lots < a.lots || b.reach < 1900) record(`wider: ${JSON.stringify({ a, b })}`);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 1100, deviceScaleFactor: 1, mobile: false }); await sleep(600);
        const c = await counts(state);
        await shoot('humbug-lane-resized');
        await cdp.send('Emulation.clearDeviceMetricsOverride');
        if (c.bakes !== b.bakes + 1 || !(c.ppm > b.ppm) || c.canvas !== 1000 || c.lots < 2 || !c.flakes) record(`taller: ${JSON.stringify({ b, c })}`);
        if (c.walker !== null && Math.abs(c.walker / c.ppm - b.walker / b.ppm) > 0.9) record(`the pavement moved under them: ${b.walker / b.ppm} m, then ${c.walker / c.ppm}`);
        if (await evaluate(DRAWN) < 10) record('barely drawn after the resize');
        return true;
    }],
];
