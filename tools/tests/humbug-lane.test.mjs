// Humbug Lane's pure logic (web/wallpapers/humbug-lane/humbug-logic.js) and
// what its art asks a pen for (humbug-art.js, drawn here with a pen that
// only measures): the frame, the endless street, every kind of lot, the
// far country, the lamps, and that nothing is drawn outside its own sprite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const WEB = resolve(import.meta.dirname, '../../web');
const read = file => readFileSync(join(WEB, 'wallpapers/humbug-lane', file), 'utf8');
const { L, A, P } = new Function(`${read('humbug-logic.js')}; ${read('humbug-art.js')}; const HumbugCast = { draw: {} }; ${read('humbug-places.js')}; return { L: HumbugLogic, A: HumbugArt, P: HumbugPlaces };`)();
let defaults = null, schema = null;
new Function('WP', read('defaults.js'))({ defaults: (id, values) => { assert.equal(id, 'humbug-lane'); defaults = values; } });
new Function('WP', read('settings.js'))({ schema: (id, controls) => { schema = controls; } });

const SCREENS = [[1600, 900, 0], [1920, 1080, 0], [2560, 1080, 0], [412, 915, 48], [820, 1180, 0], [1280, 600, 0], [360, 640, 48], [1366, 768, 0]];
const BUILT = ['house', 'shop', 'pub', 'works'], SET = ['square', 'church', 'park', 'treelot', 'canal', 'market', 'almshouses', 'observatory', 'abbey'], CIVIC = ['musichall', 'station', 'firestation', 'icehouse', 'orphanage', 'library'], FAR = ['gasometer', 'wheel', 'viaduct'];
const street = (seed, config = {}, to = 1500) => new L.Street(seed, { cheer: defaults.cheer, shops: 1, pubs: 1, works: 1, setPieces: 1, ...config }).ensure(to);

// A pen that draws nothing and remembers how far out it was asked to draw.
function measure(seed = 1, far = false) {
    const box = [Infinity, Infinity, -Infinity, -Infinity], calls = { shapes: 0, emit: 0, glow: 0, pool: 0, text: [] };
    let depth = 0;
    const see = (x, y) => { if (depth) return; assert.ok(Number.isFinite(x) && Number.isFinite(y), `a place that is not a number: ${x}, ${y}`); if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y; };
    const g = {
        S: { edge: 0 }, r: L.rng(seed), far, ppm: 40, rec: { bulbs: [], smokes: [] }, box, calls,
        ctx: { save() { depth++; }, restore() { depth--; }, translate() {}, rotate() {}, scale() {} },
        seed() {},
        poly(pts, col, o) { assert.ok(pts.length >= 3, 'a shape of fewer than three corners'); assert.match(col, /^#[0-9a-f]{6}$/i); calls.shapes++; if (o && o.emit) calls.emit++; for (const p of pts) see(p[0], p[1]); },
        rect(x, y, w, h, col, o) { g.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], col, o); },
        ell(x, y, rx, ry, col, o) { assert.ok(rx >= 0 && ry >= 0, 'an ellipse inside out'); assert.match(col, /^#[0-9a-f]{6}$/i); calls.shapes++; if (o && o.emit) calls.emit++; see(x - rx, y - ry); see(x + rx, y + ry); },
        dot(x, y, r, col, o) { g.ell(x, y, r, r, col, o); },
        line(pts, w, col) { assert.ok(pts.length >= 2 && w > 0); assert.match(col, /^#[0-9a-f]{6}$/i); calls.shapes++; for (const p of pts) see(p[0], p[1]); },
        text(s, x, y, size) { assert.ok(s && size > 0); calls.text.push(s); see(x, y); },
        glow(x, y, r) { assert.ok(r > 0); calls.glow++; },
        pool(x, y, r) { assert.ok(r > 0); calls.pool++; },
    };
    return g;
}

test('frame: a metre is the height over the span; the street stands above the inset; an upright screen stands further back; far things are above the roofs and in the picture', () => {
    for (const [W, H, bottom] of SCREENS) for (const framing of Object.keys(L.FRAMINGS)) {
        const F = L.frame(W, H, bottom, framing), upright = W / (H - bottom) < 0.9;
        assert.ok(Math.abs(F.ppm * F.span - (H - bottom)) < 1e-9);
        assert.equal(F.span, L.FRAMINGS[framing] * (upright ? 1.25 : 1));
        assert.equal(F.yb, H - bottom);
        assert.ok(Math.abs(F.y(0) - F.yb) < 1e-9 && F.y(L.GROUND.base) < F.yb, `${W}×${H}: the houses stand above the picture's foot`);
        assert.ok(Math.abs(F.view * F.ppm - W) < 1e-6);
        const l = F.layers;
        assert.ok(l.back.footY < l.lot.footY && l.lot.footY < l.ground.footY && l.fore.footY > l.ground.footY, 'the back street is higher, the front of the picture lower');
        assert.ok(l.mount.p < l.hill.p && l.hill.p < l.back.p && l.back.p < l.lot.p && l.lot.p < l.fore.p, 'what is nearer passes faster');
        assert.ok(F.hill.lo < F.hill.hi && F.mount.lo < F.mount.hi && F.hill.hi < F.mount.hi, `${W}×${H} ${framing}: hills under mountains`);
        if (framing !== 'close') assert.ok(F.mount.hi < F.span, `${W}×${H} ${framing}: sky over the mountains`);      // close is for the shop windows: the roofs fill it
        assert.ok(F.hill.hi > L.GROUND.base + 10.5, 'the hills show over an ordinary roof');
    }
    const mid = L.frame(1600, 900, 0, 'mid'), close = L.frame(1600, 900, 0, 'close'), wide = L.frame(1600, 900, 0, 'wide');
    assert.ok(close.ppm > mid.ppm && mid.ppm > wide.ppm);
    assert.ok(Math.abs(12 * mid.ppm / 900 - 0.5) < 0.01, 'mid: a 12 m house is half the height');
    assert.equal(L.frame(1600, 900, 0, 'nonsense').span, L.FRAMINGS.mid);
    assert.ok(L.laneScale(L.GROUND.road0) > L.laneScale(L.GROUND.pave1) && L.laneScale(L.GROUND.base) === 1);
});

test('street: the same for the same seed, without a gap, for ever; every kind of building and place comes by; a place never twice running', () => {
    const a = street(7), b = street(7), c = street(8);
    assert.deepEqual(a.lots.map(l => [l.kind, l.x, l.w, l.seed]), b.lots.map(l => [l.kind, l.x, l.w, l.seed]));
    assert.notDeepEqual(a.lots.map(l => l.kind), c.lots.map(l => l.kind));
    for (const seed of [1, 7, 99, 12345]) {
        const s = street(seed, {}, 4000), kinds = new Set(s.lots.map(l => l.kind));
        assert.ok(s.x >= 4000 && s.lots.length > 300);
        for (let i = 1; i < s.lots.length; i++) { assert.ok(Math.abs(s.lots[i - 1].x + s.lots[i - 1].w - s.lots[i].x) < 1e-9, 'a gap in the street'); assert.equal(s.lots[i].i, s.lots[i - 1].i + 1); }
        for (const k of [...BUILT, 'square', 'church', 'park', 'treelot', 'alley', 'wall']) assert.ok(kinds.has(k), `seed ${seed}: no ${k} in 4 km`);
        const longer = new Set(street(seed, {}, 12000).lots.map(l => l.kind));
        for (const k of [...SET, ...CIVIC, 'kiosk']) assert.ok(longer.has(k), `seed ${seed}: no ${k} in 12 km`);
        const places = s.lots.filter(l => SET.includes(l.kind)).map(l => l.kind);
        for (let i = 1; i < places.length; i++) assert.notEqual(places[i], places[i - 1], 'the same place twice running');
        const shops = s.lots.filter(l => l.kind === 'shop').map(l => l.shop.type);
        for (let i = 1; i < shops.length; i++) assert.notEqual(shops[i], shops[i - 1], 'the same shop twice running');
        assert.ok(new Set(shops).size >= 12, 'most kinds of shop in 4 km');
        // Mostly houses and shops, with places a treat.
        const built = s.lots.filter(l => BUILT.includes(l.kind)).length, set = places.length;
        assert.ok(built > s.lots.length * 0.6 && set > 5 && set < s.lots.length * 0.12, `seed ${seed}: ${built} buildings and ${set} places in ${s.lots.length} lots`);
        assert.equal(s.at(s.lots[40].x + 0.1), s.lots[40]);
    }
});

test('street: the settings say what is built; the back street is plainer; what is behind is forgotten', () => {
    const count = (s, k) => s.lots.filter(l => l.kind === k).length;
    assert.equal(count(street(7, { pubs: 0 }), 'pub'), 0);
    assert.equal(count(street(7, { works: 0 }), 'works'), 0);
    assert.equal(count(street(7, { shops: 0 }), 'shop'), 0);
    const none = street(7, { setPieces: 0 });
    for (const k of SET) assert.equal(count(none, k), 0);
    assert.ok(count(street(7, { pubs: 2 }, 3000), 'pub') > count(street(7, { pubs: 0.5 }, 3000), 'pub'));
    const often = street(7, { setPieces: 2 }, 3000), seldom = street(7, { setPieces: 0.5 }, 3000);
    assert.ok(SET.reduce((n, k) => n + count(often, k), 0) > SET.reduce((n, k) => n + count(seldom, k), 0));
    const bare = street(7, { cheer: 0 });
    for (const l of bare.lots) if (l.trim) for (const k of ['garland', 'lights', 'wreaths', 'doorWreath', 'candles', 'trees', 'swag', 'star', 'banner']) assert.ok(!l.trim[k], `cheer 0, and still ${k}`);
    const far = street(7, { far: true }, 3000);
    for (const l of far.lots) { assert.ok(!['square', 'park', 'treelot', 'alley', 'pub'].includes(l.kind), `a ${l.kind} in the back street`); assert.equal(l.props.length, 0); }
    assert.ok(count(far, 'church') > 0, 'a spire over the roofs now and then');
    const s = street(7, {}, 2000), n = s.lots.length;
    s.trim(1500);
    assert.ok(s.lots.length < n && s.lots.length >= 4 && s.lots[0].x + s.lots[0].w >= 1500);
    s.ensure(2600);
    assert.ok(s.x >= 2600 && s.lots.at(-1).i === s.i - 1);
});

test('lots: every window, door, sign and seat is on its own building; a tavern has its bow windows and its sign; the counting house keeps one candle', () => {
    const s = street(11, {}, 6000);
    let counting = 0, trees = 0, cats = 0;
    for (const l of s.lots) {
        assert.ok(l.w > 1.5 && l.w < 32 && l.top > 2 && l.top < 32, `${l.kind}: ${l.w} m wide, ${l.top} m tall`);
        l.windows.forEach((w, i) => { assert.equal(w.i, i); assert.ok(w.x >= 0 && w.x + w.w <= l.w + 1e-9 && w.y >= 0 && w.y + w.h <= l.top, `${l.kind}: a window off the wall`); assert.ok(w.w > 0.5 && w.h > 0.8); });
        for (const p of l.perches) assert.ok(p.x >= 0 && p.x <= l.w && p.y >= 0 && p.y <= l.top, `${l.kind}: a seat off the lot`);
        for (const q of l.lights) assert.ok(q.x > -2 && q.x < l.w + 2 && q.r > 1 && q.k > 0);
        if (!BUILT.includes(l.kind)) continue;
        assert.ok(l.door.x >= 0.2 && l.door.x + l.door.w <= l.w - 0.2 && l.door.h < l.floors[0].h, `${l.kind}: the door`);
        for (const w of l.windows) if (w.f === 0) assert.ok(w.x + w.w <= l.door.x + 1e-9 || w.x >= l.door.x + l.door.w - 1e-9, `${l.kind}: a window in the door`);
        assert.ok(l.chimneys.every(c => c.x >= 0 && c.x + c.w <= l.w && c.y + c.h <= l.top));
        assert.ok(l.floors.length >= 2 && l.floors.length <= 4 && l.h > 6 && l.h < 15.5);
        if (l.kind === 'shop') { assert.ok(L.SHOPS[l.shop.type].names.includes(l.shop.name)); assert.ok(l.windows.some(w => w.kind === 'shop' && w.lit && w.goods === l.shop.type)); }
        if (l.kind === 'pub') { assert.ok(L.PUBS.includes(l.shop.name) && l.sign && Math.abs(l.sign.side) === 1); assert.ok(l.windows.filter(w => w.kind === 'bow').length >= 2); }
        if (l.kind === 'works') { assert.ok(L.WORKS.includes(l.name) && l.stack && l.stack.h > l.h); if (l.counting) { counting++; assert.equal(l.windows.filter(w => w.lit).length, 1, 'the counting house: one candle'); assert.ok(l.windows.find(w => w.lit).mean); } }
        trees += l.windows.filter(w => w.tree).length; cats += l.windows.filter(w => w.cat).length;
        assert.ok(l.windows.every(w => !(w.tree && w.cat)));
    }
    assert.ok(counting > 0, 'a counting house somewhere in 6 km');
    assert.ok(trees > 20 && cats > 10, 'trees and cats in the windows');
    for (const l of s.lots.filter(l => l.kind === 'square')) { assert.ok(l.tree.h > 10 && l.tree.x > 6 && l.tree.x < l.w - 6 && l.presents >= 8); assert.ok(l.stalls.every(st => Math.abs(st.x - l.tree.x) > 3), 'a stall under the tree'); assert.ok(Math.abs(l.carols.x - l.tree.x) > 4); }
    for (const l of s.lots.filter(l => l.kind === 'church')) { assert.ok(l.tower.x >= 0 && l.tower.x + l.tower.w <= l.w && l.tower.h + l.tower.spire < l.top); assert.ok(Math.abs(l.bell.x - l.clock.x) < 1e-9 && l.bell.y > l.clock.y && l.windows.filter(w => w.kind === 'stained').length === 3); }
    for (const l of s.lots.filter(l => l.kind === 'park')) assert.ok(l.pond.x - l.pond.rx > 0 && l.pond.x + l.pond.rx < l.w && l.skaters >= 3);
    for (const l of s.lots.filter(l => l.kind === 'alley')) assert.ok(l.perches.some(p => p.kind === 'bin'), 'somewhere for the raccoon');
});

test('art: every kind of lot draws in every mode, inside its own sprite, with its lights; a lit window sits on its dark one', () => {
    const s = street(5, {}, 5000), far = street(5, { far: true }, 2500), seen = new Set();
    const draw = (l, mode, isFar) => { const g = measure(l.seed, isFar); A.lot(g, l, mode); return g; };
    for (const l of s.lots) {
        const pad = A.lotPad(l, false), dark = draw(l, 'dark'), lit = draw(l, 'lit');
        for (const g of [dark, lit]) {
            assert.ok(g.box[0] >= -pad[0] && g.box[2] <= l.w + pad[2], `${l.kind} (${l.shop?.type || l.roof?.kind || ''}): drawn from ${g.box[0].toFixed(2)} to ${g.box[2].toFixed(2)} of a lot ${l.w.toFixed(2)} wide`);
            assert.ok(g.box[1] >= -pad[1] && g.box[3] <= l.top + pad[3], `${l.kind} (${l.roof?.kind || ''}): drawn from ${g.box[1].toFixed(2)} to ${g.box[3].toFixed(2)} of a lot ${l.top.toFixed(2)} tall`);
            assert.ok(g.calls.shapes > 8);
        }
        // Unlit, nothing glows but lanterns, bulbs and stars; lit, every window does.
        if (l.windows.length) assert.ok(lit.calls.emit > dark.calls.emit, `${l.kind}: lit is no brighter than dark`);
        const rects = A.litRects(l);
        assert.ok(rects.length >= l.windows.length);
        l.windows.forEach((w, i) => { const [x, y, rw, rh] = rects[i]; assert.ok(x <= w.x && y <= w.y && x + rw >= w.x + w.w && y + rh >= w.y + w.h, 'a lit piece smaller than its window'); assert.ok(x >= -pad[0] && x + rw <= l.w + pad[2]); });
        if (l.shop) assert.ok(dark.calls.text.includes(l.shop.name), 'a shop with no name over it');
        if (l.name) assert.ok(dark.calls.text.includes(l.name));
        seen.add(l.kind);
    }
    assert.equal(seen.size, 10 + SET.length - 4 + CIVIC.length + 1, `kinds drawn: ${[...seen]}`);
    for (const l of far.lots) { const g = draw(l, 'static', true), pad = A.lotPad(l, true); assert.ok(g.box[0] >= -pad[0] && g.box[2] <= l.w + pad[2] && g.box[3] <= l.top + pad[3] && g.box[1] >= -9.1, `far ${l.kind}: ${g.box.map(v => v.toFixed(1))} of ${l.w.toFixed(1)} × ${l.top.toFixed(1)}`); if (l.windows.some(w => w.lit)) assert.ok(g.calls.glow > 0, 'a lit window with no halo, far off'); }
    // A string of bulbs is remembered, for the twinkle; a chimney for its smoke.
    const trimmed = s.lots.find(l => l.trim && l.trim.lights && l.chimneys.length), g = draw(trimmed, 'dark');
    assert.ok(g.rec.bulbs.length > 6 && g.rec.smokes.length === trimmed.chimneys.filter(c => !c.hidden).length + (trimmed.stack ? 1 : 0));
});

test('art: the pavement, a lamp, the front of the picture and every shop’s goods', () => {
    const s = street(5, {}, 400);
    for (let i = 0; i < 20; i++) {
        const x = i * A.GROUND_TILE, t = { i, x, w: A.GROUND_TILE, seed: i + 1, lights: s.lightsBetween(x, x + A.GROUND_TILE), lamps: L.lampsBetween(5, x - 6, x + A.GROUND_TILE + 6) }, g = measure(i + 1);
        A.ground(g, t);
        assert.ok(g.box[0] >= -0.2 && g.box[2] <= t.w + 0.2 && g.box[1] >= -0.61 && g.box[3] <= L.GROUND.base + 0.16, 'the ground outside its tile');
        assert.equal(g.calls.pool, t.lights.length + t.lamps.length);
        const f = A.foreTile(5, i), h = measure(i + 1);
        A.fore(h, f);
        assert.ok(h.box[0] >= -0.6 && h.box[2] <= f.w + 0.6 && h.box[3] <= 2.6, 'the front of the picture outside its tile');
    }
    for (const l of [{ i: 1, x: 0, bow: true, sign: true }, { i: 2, x: 0 }]) { const g = measure(3); A.lamp(g, l); assert.ok(g.box[0] >= -1.9 && g.box[2] <= 1.9 && g.box[1] >= -0.2 && g.box[3] <= 4.7); assert.equal(g.calls.text.includes('HUMBUG LANE'), !!l.sign); }
    for (const [type, list] of Object.entries(A.GOODS)) { if (type !== 'pub') assert.ok(L.SHOPS[type], `goods for a shop that is not one: ${type}`); for (const kind of list) { const g = measure(2); A.goods(g, kind, 0, 0, 1, L.rng(3)); assert.ok(g.calls.shapes > 0, `nothing drawn for ${kind}`); assert.ok(g.box[0] > -0.5 && g.box[2] < 0.5 && g.box[1] > -0.2 && g.box[3] < 0.8, `${kind} too big for a shelf`); } }
    for (const type of Object.keys(L.SHOPS)) assert.ok(A.GOODS[type] && A.GOODS[type].length >= 3, `${type}: an empty window`);
});

test('far country: skylines without a step, the same wherever they are asked from; what stands on a hill is on its own stretch', () => {
    for (const seed of [3, 77]) {
        for (let x = -500; x < 3000; x += 0.5) {
            const h = L.hillY(seed, x), m = L.mountY(seed, x);
            assert.ok(h >= 0 && h <= 1 && m >= 0 && m <= 1);
            assert.ok(Math.abs(L.hillY(seed, x + 0.5) - h) < 0.06 && Math.abs(L.mountY(seed, x + 0.5) - m) < 0.06, 'a cliff in the skyline');
        }
        const kinds = new Set();
        for (let i = -5; i < 60; i++) {
            const t = L.hillTile(seed, i, 1);
            assert.deepEqual(t, L.hillTile(seed, i, 1));
            assert.equal(t.x, i * L.HILL_TILE);
            for (const th of t.things) { assert.ok(th.x >= t.x && th.x <= t.x + t.w); kinds.add(th.kind); }
            if (t.lane) assert.ok(t.lane.x0 > t.x && t.lane.x1 < t.x + t.w && t.lane.x1 > t.lane.x0);
        }
        for (const k of ['cottage', 'firs', 'bigtree', 'chapel', 'mill', 'bonfire']) assert.ok(kinds.has(k), `no ${k} on 2.4 km of hills`);
    }
    assert.ok(L.noise(1, 3) === L.noise(1, 3) && L.noise(1, 3) !== L.noise(2, 3));
});

test('lamps: one every 13 m or so, the same lamp for the same place however it is asked', () => {
    const all = L.lampsBetween(9, 0, 1000);
    assert.ok(all.length > 70 && all.length < 82);
    for (let i = 1; i < all.length; i++) { const d = all[i].x - all[i - 1].x; assert.ok(d > 9.5 && d < 16.5, `lamps ${d} m apart`); }
    const part = L.lampsBetween(9, 300, 420);
    assert.deepEqual(part, all.filter(l => l.x >= 300 && l.x < 420));
    assert.ok(all.some(l => l.sign) && all.filter(l => l.sign).length < all.length / 3 && all.some(l => l.bow) && all.some(l => !l.bow));
    const s = street(9, {}, 600), lights = s.lightsBetween(200, 260);
    assert.ok(lights.length > 3 && lights.every(q => q.x > 200 - q.r && q.x < 260 + q.r));
});

test('small sums: a swag hangs lowest in the middle; the clock’s hands; the same chance from the same seed', () => {
    assert.ok(Math.abs(L.swag(0, 0.4)) < 1e-12 && Math.abs(L.swag(1, 0.4)) < 1e-12); assert.ok(Math.abs(L.swag(0.5, 0.4) + 0.4) < 1e-12);
    const three = L.hands(new Date(2026, 11, 24, 15, 0, 0)), half = L.hands(new Date(2026, 11, 24, 18, 30, 0));
    assert.ok(Math.abs(three.hour - Math.PI / 2) < 1e-9 && three.minute === 0);
    assert.ok(Math.abs(half.minute - Math.PI) < 1e-9 && Math.abs(half.hour - Math.PI * 13 / 12) < 1e-9);
    const a = L.rng(5), b = L.rng(5);
    for (let i = 0; i < 50; i++) assert.equal(a(), b());
    const r = L.rng(6);
    for (let i = 0; i < 200; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5 && Number.isInteger(v)); assert.ok(['a', 'b'].includes(r.pick(['a', 'b']))); const f = r.range(1, 2); assert.ok(f >= 1 && f < 2); }
});

test('nothing is pink: no paint, bulb, parcel or awning on the street (the owner: "pink is an off color")', () => {
    const hsl = hex => { const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
    const pink = hex => { const [h, s, l] = hsl(hex); return (h >= 285 && h <= 350 && s > 0.2 && l > 0.25) || ((h > 350 || h < 12) && s > 0.3 && l > 0.68); };
    const all = [...Object.values(L.WALLS).flat(), ...L.PAINTS, ...L.DOORS, ...L.ROOFS, ...L.AWNINGS.flat(), ...Object.values(L.BULBS).flat(), ...L.PRESENTS];
    assert.ok(all.length > 50);
    for (const c of all) assert.ok(!pink(c), `${c} is pink`);
    // And whatever the art and the cast mix for themselves.
    for (const file of ['humbug-art.js', 'humbug-cast.js', 'humbug-bricks.js', 'humbug-pens.js', 'humbug-lane.js']) for (const c of read(file).match(/#[0-9a-f]{6}\b/gi) || []) assert.ok(!pink(c), `${file}: ${c} is pink`);
});

test('settings: every look, framing and hour the panel offers is one the code knows', () => {
    const control = key => schema.find(c => c.key === key);
    assert.deepEqual(control('framing').options.map(o => o[0]).sort(), Object.keys(L.FRAMINGS).sort());
    assert.deepEqual(control('style').options.map(o => o[0]), ['painted', 'bricks', 'storybook', 'picturebook']);
    for (const id of ['painted', 'storybook', 'picturebook']) assert.match(read('humbug-pens.js'), new RegExp(`\\b${id}: \\{ id: '${id}'`));
    assert.match(read('humbug-bricks.js'), /STYLES\.bricks = \{ id: 'bricks'/);
    assert.deepEqual(control('hour').options.map(o => o[0]), ['dusk', 'night']);
    assert.equal(defaults.style, 'painted'); assert.equal(defaults.framing, 'mid');
});

test('halls, stations and places: the settings say how many; bookshops of every sort, as many as Bookshops says; the library has its lions; every new place has its art', () => {
    const count = (s, pred) => s.lots.filter(pred).length, isBook = l => l.kind === 'shop' && L.BOOKS.includes(l.shop.type);
    assert.equal(count(street(7, { civic: 0 }, 6000), l => CIVIC.includes(l.kind)), 0, 'Halls and Stations at 0, and still a hall');
    assert.ok(count(street(7, { civic: 2 }, 6000), l => CIVIC.includes(l.kind)) > count(street(7, { civic: 0.5 }, 6000), l => CIVIC.includes(l.kind)));
    assert.equal(count(street(7, { books: 0 }, 6000), isBook), 0, 'Bookshops at 0, and still a bookshop');
    const lots = street(7, { books: 2 }, 6000), few = street(7, { books: 0.5 }, 6000), shops = s => count(s, l => l.kind === 'shop');
    assert.ok(count(lots, isBook) / shops(lots) > 0.4 && count(few, isBook) / shops(few) < 0.25, `bookshops: ${count(lots, isBook)} of ${shops(lots)} at 2, ${count(few, isBook)} of ${shops(few)} at 0.5`);
    assert.equal(new Set(lots.lots.filter(isBook).map(l => l.shop.type)).size, L.BOOKS.length, 'every sort of bookshop at 2');
    for (const t of L.BOOKS) assert.ok(L.SHOPS[t] && A.GOODS[t].length >= 3, `${t}: a bookshop with nothing in its window`);
    const s = street(9, {}, 12000);
    for (const l of s.lots.filter(l => l.kind === 'library')) { assert.ok(l.lions.length === 2 && l.lions[0] < l.door.x && l.lions[1] > l.door.x + l.door.w, 'a lion either side of the door'); assert.ok(l.columns.length >= 4 && l.windows.every(w => w.kind === 'shelves')); }
    for (const l of s.lots.filter(l => l.kind === 'canal')) assert.ok(l.pond.x - l.pond.rx > 0 && l.pond.x + l.pond.rx < l.w && l.boats.length === 2, 'skaters on the ice, boats in it');
    for (const l of s.lots.filter(l => l.kind === 'station' || l.kind === 'observatory')) assert.ok(l.clock && l.clock.r > 0.8, `${l.kind}: a clock`);
    for (const l of s.lots.filter(l => l.kind === 'kiosk')) assert.ok(l.w < 4 && l.open, 'a kiosk the width of a door');
    for (const k of [...SET, ...CIVIC, 'kiosk', ...FAR]) assert.equal(typeof A.LOTS[k], 'function', `${k}: no art`);
    for (const k of CIVIC) assert.ok(s.lots.some(l => l.kind === k), `no ${k} in 12 km`);
    // What moves and answers a tap is said for the places that have it, and for every shop that does something of its own.
    for (const k of ['musichall', 'station', 'firestation', 'icehouse', 'library', 'observatory']) assert.equal(typeof P.LIVE[k], 'function', `${k}: nothing moves`);
    for (const k of ['puppets', 'glass', 'cheese', 'printer', 'umbrellas', 'pawn', 'fish', 'lanterns', 'birds']) assert.equal(typeof P.LIVE_SHOP[k], 'function', `${k}: nothing moves in its window`);
    for (const k of Object.keys(A.EXTRA)) assert.ok(L.SHOPS[k], `a sign for a shop that is not one: ${k}`);
});
