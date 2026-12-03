// Christmas Village's pure logic: where we stand (a camera, in metres), what
// the hour does to the light, where everything is put for a screen of a
// given shape, the calendar (whether it's Christmas Eve, and how far off),
// when each window is lit, and how a skater keeps to the ice. No DOM in
// here, so tools/christmas-village.test.mjs can run it in Node. The sun and
// moon come from harvest-sky.js.

const VillageLogic = (() => {
    const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
    const lerp = (a, b, t) => a + (b - a) * t;
    const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

    // ---- The camera -------------------------------------------------------------
    // We stand on the hill above the pond, the eye some way up, looking level
    // over the town. Depth is `z`: 1 at the bottom of the picture, growing
    // toward the horizon, `zm` metres to the unit. Ground at depth z is drawn
    // at sy(z); a thing standing there is sc(z) pixels to the metre. A screen
    // narrower than 16:9 stands higher (the same town, smaller); a phone held
    // upright gets its own arrangement (layout).
    function camera(W, H, bottom = 0, horizon = 0.34) {
        const Hu = H - bottom, aspect = W / Hu;
        const kind = aspect < 0.9 ? 'upright' : aspect > 2.15 ? 'panorama' : 'wide';
        const hor = Hu * (kind === 'upright' ? horizon - 0.08 : horizon), f = Hu - hor, u = Hu / 900;
        const eye = kind === 'upright' ? 34 : 26 * clamp(1.74 / aspect, 1, 1.6);
        const ppm = f / eye, foc = 1100 * u, zm = eye * foc / f;
        const cam = { W, H, Hu, aspect, kind, hor, f, u, eye, ppm, zm };
        cam.sy = z => hor + f / z;
        cam.sc = z => ppm / z;
        cam.sx = (x, z) => W / 2 + x * ppm / z;
        cam.zAt = y => f / Math.max(1e-3, y - hor);                  // the depth of the ground drawn at row y
        cam.xAt = (px, z) => (px - W / 2) * z / ppm;                 // metres across, for a pixel at depth z
        cam.at = (frac, z) => (frac - 0.5) * W * z / ppm;            // metres across, for a share of the width
        cam.half = z => W / 2 * z / ppm;                             // how far to each side we can see at depth z
        cam.dz = m => m / zm;                                        // metres of depth, as depth
        cam.pt = (x, y, z) => [W / 2 + x * ppm / z, hor + f / z - y * ppm / z];
        return cam;
    }

    // ---- The light --------------------------------------------------------------
    // By the sun's altitude in degrees. Colours are 0..1. `sky` is five
    // stops, zenith to horizon; `amb` is the sky's light on everything;
    // `keyA` the low light from behind the steeple (the afterglow, and after
    // it the moon); `keyB` the day's sun over our left shoulder; `haze` the
    // colour far things dissolve into, away from the glow and near it;
    // `warm` how much a lamp counts against all that.
    const F = ['sky0', 'sky1', 'sky2', 'sky3', 'sky4', 'amb', 'keyA', 'keyB', 'haze0', 'haze1', 'glow', 'glowIn', 'cloudTop0', 'cloudTop1', 'cloudLow0', 'cloudLow1', 'ice', 'smoke0', 'smoke1', 'vignette'];
    const S = ['glowA', 'warm', 'veil'];
    const KEYS = [
        { alt: -18, sky0: [0.03, 0.06, 0.17], sky1: [0.05, 0.09, 0.24], sky2: [0.07, 0.12, 0.30], sky3: [0.12, 0.19, 0.40], sky4: [0.19, 0.27, 0.49],
            amb: [0.15, 0.20, 0.40], keyA: [0.06, 0.08, 0.16], keyB: [0, 0, 0], haze0: [0.10, 0.15, 0.34], haze1: [0.16, 0.22, 0.44],
            glow: [0.30, 0.38, 0.66], glowIn: [0.4, 0.5, 0.8], cloudTop0: [0.08, 0.11, 0.25], cloudTop1: [0.12, 0.17, 0.34], cloudLow0: [0.15, 0.20, 0.40], cloudLow1: [0.26, 0.33, 0.56],
            ice: [0.05, 0.08, 0.20], smoke0: [0.30, 0.36, 0.58], smoke1: [0.50, 0.58, 0.82], vignette: [0.36, 0.40, 0.62], glowA: 0, warm: 1.25, veil: 0 },
        { alt: -9, sky0: [0.08, 0.11, 0.29], sky1: [0.13, 0.16, 0.38], sky2: [0.22, 0.21, 0.46], sky3: [0.38, 0.29, 0.50], sky4: [0.56, 0.38, 0.48],
            amb: [0.30, 0.33, 0.60], keyA: [0.50, 0.30, 0.34], keyB: [0, 0, 0], haze0: [0.32, 0.30, 0.54], haze1: [0.60, 0.42, 0.52],
            glow: [0.86, 0.50, 0.44], glowIn: [0.95, 0.64, 0.50], cloudTop0: [0.16, 0.18, 0.40], cloudTop1: [0.30, 0.26, 0.48], cloudLow0: [0.36, 0.28, 0.48], cloudLow1: [0.72, 0.44, 0.46],
            ice: [0.12, 0.13, 0.28], smoke0: [0.44, 0.44, 0.66], smoke1: [0.78, 0.58, 0.62], vignette: [0.44, 0.44, 0.66], glowA: 0.55, warm: 1.15, veil: 0.08 },
        { alt: -3.5, sky0: [0.39, 0.44, 0.67], sky1: [0.56, 0.53, 0.73], sky2: [0.78, 0.59, 0.71], sky3: [0.93, 0.69, 0.64], sky4: [0.98, 0.83, 0.64],
            amb: [0.38, 0.42, 0.68], keyA: [0.95, 0.56, 0.46], keyB: [0, 0, 0], haze0: [0.66, 0.54, 0.72], haze1: [0.97, 0.76, 0.58],
            glow: [1, 0.84, 0.60], glowIn: [1, 0.95, 0.80], cloudTop0: [0.50, 0.50, 0.74], cloudTop1: [0.72, 0.60, 0.76], cloudLow0: [0.96, 0.66, 0.66], cloudLow1: [1, 0.84, 0.64],
            ice: [0.24, 0.25, 0.42], smoke0: [0.82, 0.78, 0.90], smoke1: [1, 0.86, 0.76], vignette: [0.56, 0.53, 0.71], glowA: 0.8, warm: 1.1, veil: 0.12 },
        { alt: 1.5, sky0: [0.44, 0.56, 0.80], sky1: [0.62, 0.66, 0.84], sky2: [0.84, 0.74, 0.78], sky3: [0.98, 0.80, 0.66], sky4: [1, 0.90, 0.66],
            amb: [0.66, 0.70, 0.92], keyA: [1.3, 0.86, 0.60], keyB: [0.50, 0.34, 0.22], haze0: [0.84, 0.74, 0.82], haze1: [1, 0.86, 0.66],
            glow: [1, 0.88, 0.62], glowIn: [1, 0.97, 0.84], cloudTop0: [0.62, 0.62, 0.80], cloudTop1: [0.84, 0.70, 0.78], cloudLow0: [1, 0.76, 0.68], cloudLow1: [1, 0.90, 0.70],
            ice: [0.36, 0.40, 0.56], smoke0: [0.88, 0.86, 0.94], smoke1: [1, 0.92, 0.82], vignette: [0.66, 0.64, 0.80], glowA: 0.9, warm: 0.5, veil: 0.16 },
        { alt: 7, sky0: [0.44, 0.61, 0.85], sky1: [0.58, 0.71, 0.89], sky2: [0.75, 0.80, 0.91], sky3: [0.90, 0.87, 0.86], sky4: [0.99, 0.93, 0.83],
            amb: [0.60, 0.68, 0.92], keyA: [0.2, 0.16, 0.12], keyB: [1.0, 0.74, 0.50], haze0: [0.80, 0.82, 0.92], haze1: [0.98, 0.92, 0.82],
            glow: [1, 0.94, 0.80], glowIn: [1, 0.98, 0.90], cloudTop0: [0.84, 0.86, 0.94], cloudTop1: [0.96, 0.90, 0.88], cloudLow0: [0.80, 0.78, 0.86], cloudLow1: [1, 0.90, 0.78],
            ice: [0.38, 0.46, 0.64], smoke0: [0.90, 0.90, 0.96], smoke1: [1, 0.96, 0.90], vignette: [0.72, 0.74, 0.86], glowA: 0.45, warm: 0.14, veil: 0.08 },
        { alt: 16, sky0: [0.40, 0.59, 0.85], sky1: [0.52, 0.69, 0.89], sky2: [0.66, 0.78, 0.92], sky3: [0.79, 0.86, 0.94], sky4: [0.89, 0.92, 0.96],
            amb: [0.60, 0.70, 0.92], keyA: [0, 0, 0], keyB: [0.92, 0.86, 0.72], haze0: [0.78, 0.84, 0.94], haze1: [0.84, 0.88, 0.95],
            glow: [1, 1, 1], glowIn: [1, 1, 1], cloudTop0: [0.98, 0.98, 1], cloudTop1: [1, 0.99, 0.97], cloudLow0: [0.76, 0.80, 0.88], cloudLow1: [0.82, 0.84, 0.90],
            ice: [0.40, 0.50, 0.68], smoke0: [0.92, 0.93, 0.97], smoke1: [0.98, 0.98, 1], vignette: [0.76, 0.78, 0.88], glowA: 0, warm: 0.08, veil: 0 },
    ];
    const MOON_KEY = [0.50, 0.64, 1.05], MOON_AMB = [0.08, 0.11, 0.18], MOON_SKY = [0.05, 0.07, 0.11];

    function light(sunAlt, moonLight = 0) {
        let i = 1;
        while (i < KEYS.length - 1 && sunAlt > KEYS[i].alt) i++;
        const a = KEYS[i - 1], b = KEYS[i], t = clamp((sunAlt - a.alt) / (b.alt - a.alt));
        const out = {};
        for (const k of F) out[k] = mix(a[k], b[k], t);
        for (const k of S) out[k] = lerp(a[k], b[k], t);
        // A moonlit night on snow is bright, and blue.
        const lift = smooth(-5, -13, sunAlt) * moonLight;
        out.keyA = out.keyA.map((v, j) => v + MOON_KEY[j] * lift);
        out.amb = out.amb.map((v, j) => v + MOON_AMB[j] * lift);
        for (const k of ['sky0', 'sky1', 'sky2', 'sky3', 'sky4', 'haze0', 'haze1']) out[k] = out[k].map((v, j) => v + MOON_SKY[j] * lift);
        out.moon = lift;
        out.stars = smooth(-4, -12, sunAlt);
        out.dark = smooth(6, -7, sunAlt);                            // 0 by day, 1 at night: windows, lamps, fires
        out.alt = sunAlt;
        return out;
    }
    // The light as the few numbers a repaint depends on, in steps of `step` in 255.
    function lightKey(l, step = 4) {
        const q = v => Math.round(v * 255 / step);
        return [...F.flatMap(k => l[k].map(q)), ...S.map(k => q(l[k])), q(l.stars)].join(',');
    }

    // ---- What is where ----------------------------------------------------------
    // Everything is in metres across (x, 0 under the middle of the picture)
    // and depth units (z). The town is in rows: the pond nearest (z 1.2 to
    // 1.75), the green and its tree, the street (2.5), Main Street's shops
    // (2.75), the meetinghouse and three rows of houses up to the edge of the
    // woods (6), the tree farm up the left with the sledding hill below it,
    // then woods and the mountain. Moving things keep to lanes; what stands
    // still stands just nearer than one of BANDS, so that whoever walks
    // behind it is hidden by it (the bands are the depths at which the
    // picture is cut into "everything nearer than this").
    const BANDS = [1.17, 1.79, 2.12, 2.44, 2.95, 3.45];
    const STREET = 2.5, ROW = 2.75;
    const HOUSES = ['colonial', 'cape', 'saltbox', 'farmhouse', 'cottage'];
    const SHOPS = ['bakery', 'toys', 'books', 'sweets', 'post', 'tea'];
    const WIDTH = { colonial: 10.5, cape: 9.5, saltbox: 9, farmhouse: 10.5, cottage: 7.5, inn: 13.5, shop: 9 };
    const BUILT = ['house', 'shop', 'inn', 'store', 'church', 'school', 'mill', 'barn'];

    function layout(cam, config, random) {
        const L = { kind: cam.kind, things: [], lamps: [], nodes: {}, edges: [], bands: BANDS, glades: [] };
        const on = key => config[key] !== false;
        const add = (kind, x, z, o = {}) => { const t = { kind, x, z, ...o }; L.things.push(t); return t; };
        const node = (name, x, z, o = {}) => { L.nodes[name] = { name, x, z, ...o }; };
        const edge = (...names) => { for (let i = 1; i < names.length; i++) if (L.nodes[names[i - 1]] && L.nodes[names[i]]) L.edges.push([names[i - 1], names[i]]); };
        const village = on('village'), up = cam.kind === 'upright', dz = cam.dz;
        const edgeX = z => cam.half(z) + 2.5, seen = (x, w, z) => Math.abs(x) - w / 2 < cam.half(z) - 2;
        // Which styles of house may be built, and which shops are still to open, in the street's order.
        const styles = HOUSES.filter(s => !Array.isArray(config.houseStyles) || config.houseStyles.includes(s)), stock = styles.length ? styles : HOUSES;
        const shops = SHOPS.filter(s => (Array.isArray(config.shops) ? config.shops : []).includes(s));
        let built = 0;
        const facing = x => x < 0 ? 1 : -1;
        // A house in the style asked for, if that style is allowed, else in one that is.
        const house = (x, z, style) => { const st = stock.includes(style) ? style : stock[built % stock.length]; return add('house', x, z, { style: st, w: WIDTH[st], tint: built++, side: facing(x), far: z > 4.6 }); };
        // A shop, while there are shops still to open; after that, a house.
        const shop = (x, z, style) => shops.length ? add('shop', x, z, { style: 'shop', w: WIDTH.shop, tint: built++, shop: shops.shift(), side: facing(x) }) : house(x, z, style);
        const door = (name, t, o = {}) => { if (t) node(name, t.x, t.z - dz(1.6), { door: true, at: t, ...o }); };
        const size = config.townTreeSize || 1, name = String(config.townName ?? '').trim().slice(0, 24);
        L.glow = { x: 0.5, y: cam.hor - 150 * Math.min(cam.u, cam.hor / 300) };
        if (on('cabin')) add('cabin', 0, 0, { fx: up ? 0.70 : 0.83, up: up ? 84 : 62 });          // the lodge reaches 31 design px left of its door and 44 right, its deck and all
        // Openings in the woods, as shares of the width and design pixels under the horizon: where the deer are, where the bears cross.
        if (on('deer')) L.glades.push({ kind: 'deer', fx: up ? 0.3 : 0.235, dy: up ? 30 : 34, rx: up ? 44 : 66, ry: 11 });
        if (config.bears > 0) L.glades.push({ kind: 'bears', fx: up ? 0.4 : 0.515, dy: up ? -6 : 6, rx: up ? 42 : 60, ry: 10 });

        if (up) {
            // A phone held upright: the pond across the bottom, the tree and
            // the store over it, the meetinghouse up the middle, houses up
            // the right of the valley and the farm up the left.
            L.pond = on('pond') ? { wob: 2.5, line: [[1.79, 0, 2], [1.74, 0, 9], [1.6, 0, 13.4], [1.42, 0, 14.2], [1.28, 0, 13], [1.19, 0, 8], [1.16, 0, 1.5]], rink: { x: 0, rx: 11.5, z0: 1.21, z1: 1.71 } } : null;
            let store = null, home = null, church = null, school = null;
            if (village) {
                home = shop(20.5, ROW + 0.02, 'colonial');
                store = on('store') ? add('store', -20.5, ROW, { w: 10, side: 1 }) : house(-20.5, ROW, 'colonial');
                if (on('church')) church = add('church', 2, 3.5, {});
                shop(22, 3.78, 'cape'); shop(-16.5, 3.92, 'colonial');
                if (on('school')) school = add('school', -34, 3.75, { w: 9, side: 1 }); else house(-34, 3.75, 'saltbox');
                for (const [x, z, style] of [[37, 3.95, 'colonial'], [16, 5.0, 'cape'], [46, 4.9, 'saltbox'], [-6, 5.15, 'colonial'], [33, 6.1, 'cape'], [-4, 6.4, 'cottage'], [56, 6.2, 'farmhouse'], [14, 7.3, 'saltbox'], [42, 7.5, 'cottage'], [66, 7.6, 'cape']]) house(x, z, style);
                if (on('townTree')) add('grandTree', 6, 2.06, { h: 16 * size });
                if (on('lamps')) L.lamps.push({ x: -11.5, z: 2.4 }, { x: 13.5, z: 2.4 }, { x: -8.8, z: 1.77 }, { x: 8.5, z: 1.77 });
                if (on('cocoa') && L.pond) add('cocoaHut', 14.6, 1.76, { w: 4.6 });
            }
            if (on('treeFarm')) { add('treeFarm', 0, 0, { z0: 4.5, z1: 8.2, x0: -70, x1: -22, spread: 22, slant: 5 }); add('barn', -33, 4.42, { w: 9, side: 1 }); }
            if (on('snowman')) add('snowman', -8.5, 2.03);
            if (on('bonfire') && L.pond) add('bonfire', -16, 1.72, { log: 0 });          // on the shore, clear of the ice
            for (const [x, z, h] of [[-30, 3.2, 11], [-6, 3.3, 10], [32, 3.25, 11], [-26, 4.6, 10], [6, 4.5, 10], [38, 4.6, 11], [-44, 3.5, 11], [50, 3.6, 11]]) add('fir', x, z, { h });
            for (const [x, z, h] of [[-31, 2.9, 9], [31, 2.92, 9.5], [12, 3.05, 8], [-44, 4.3, 9], [58, 4.4, 10], [3, 5.6, 9], [44, 5.6, 9]]) add('fir', x, z, { h });
            add('fir', cam.at(0.085, 1.07), 1.07, { h: 6.6, near: true, lit: true, mice: on('mice') });
            add('fir', cam.at(0.925, 1.1), 1.1, { h: 5.8, near: true, lit: true });
            add('railFence', 0, 0, { from: [cam.at(0.0, 2.2) - 1, 2.2], to: [-14.5, 2.16], cardinal: on('cardinal'), rabbits: on('rabbits') });
            node('west', -edgeX(STREET), STREET, { exit: true }); node('storeF', -20.5, STREET); node('green', -3, STREET); node('houseF', 20.5, STREET); node('gapF', 27.6, STREET); node('east', edgeX(STREET), STREET, { exit: true });
            door('store', store); door('house', home); if (church) { node('lych', 2.5, 2.98); door('church', church, { quiet: true }); }
            node('tree', -1.5, 2.15, { linger: on('townTree') && village }); node('snow', -9.5, 2.2); node('fire', -12.3, 1.78, { linger: on('bonfire') && !!L.pond });
            node('pondN', -1, 1.9); node('cocoa', 11.5, 1.86, { linger: on('cocoa') && village && !!L.pond });
            edge('west', 'storeF', 'green', 'houseF', 'gapF', 'east'); edge('storeF', 'store'); edge('houseF', 'house'); edge('green', 'lych', 'church');
            edge('green', 'tree', 'snow', 'fire'); edge('tree', 'pondN', 'cocoa', 'houseF'); edge('snow', 'pondN');
            // The way up to the house on the mountain, from the top of the town.
            if (on('cabin') && on('trail')) { node('trailLow', 28.6, 3.3); node('trailMid', 27, 5.6); node('trailTop', 22, 8.0, { away: true }); edge('gapF', 'trailLow', 'trailMid', 'trailTop'); L.trail = 'trailTop'; }
            L.road = { z: STREET - dz(1), x0: -edgeX(STREET) - 6, x1: edgeX(STREET) + 6 };
            return finish(L, cam, config);
        }

        // Wide: the pond right of the middle at our feet, the grand tree on
        // the green above it, Main Street behind (a shop, the store, the inn;
        // the green; two more shops; the covered bridge, the mill upstream
        // of it), the meetinghouse at the head of the green and the houses
        // in rows up to the woods; the tree farm and its barn up the left,
        // the sledding hill in front of them. Wider than 2:1, the street
        // carries on both ways.
        L.pond = on('pond') ? { wob: 5, line: [[1.79, 4, 3], [1.75, 4, 19], [1.6, 4, 29], [1.42, 4, 30], [1.27, 5, 25], [1.19, 6, 13], [1.16, 6, 2]], rink: { x: 4, rx: 25, z0: 1.21, z1: 1.72 } } : null;
        // The brook that leaves it, under the bridge, past the mill and away up the valley.
        if (L.pond) L.brook = [[33, 1.5, 2.6], [49, 1.76, 2.2], [60, 2.1, 2.0], [66.3, 2.46, 1.8], [72.4, 2.9, 1.7], [74.5, 3.3, 1.5], [88, 3.9, 1.3], [112, 4.7, 1.2]];
        let store = null, inn = null, church = null, barn = null, school = null, mill = null;
        const front = {};
        if (village) {
            front.shopA = shop(39.2, ROW + 0.01, 'colonial'); front.shopB = shop(51.3, ROW + 0.04, 'cape'); front.shopW = shop(-40.6, ROW + 0.02, 'cottage');
            if (seen(90, 9, ROW)) front.shopE = shop(90, ROW + 0.04, 'saltbox');
            store = on('store') ? add('store', -27.5, ROW, { w: 11, side: 1 }) : house(-27.5, ROW, 'colonial');
            inn = on('inn') ? add('inn', -7.5, ROW + 0.03, { style: 'inn', w: WIDTH.inn, tint: 3, side: 1 }) : house(-7.5, ROW + 0.03, 'farmhouse');
            if (front.shopA.kind === 'house') add('picketFence', 0, ROW - 0.075, { from: 33.4, to: 45, gate: 39.2 });
            if (on('church')) church = add('church', 37, 3.5, {});
            if (on('mill') && L.brook) mill = add('mill', 80.4, 2.97, { w: 10, side: -1 });
            // The schoolhouse, up the alley between the store and the inn.
            if (on('school')) school = add('school', -24.7, 3.75, { w: 9, side: 1 }); else house(-24.7, 3.75, 'cape');
            // The rest of the street, for whoever has the room to see it.
            for (const [x, z, style, kind] of [[106, ROW, 'colonial', shop], [124, ROW + 0.05, 'cape', shop], [-128, ROW + 0.02, 'cape'], [142, ROW + 0.02, 'farmhouse'], [-144, ROW, 'saltbox'], [160, ROW + 0.04, 'colonial'], [-161, ROW + 0.04, 'colonial']]) if (seen(x, 10, z)) { (kind || house)(x, z, style); const lx = x + (x < 0 ? 9 : -9); if (on('lamps') && Math.abs(lx) < cam.half(2.4) - 2) L.lamps.push({ x: lx, z: 2.4 }); }        // its lamp, if that is in the picture too: the street is nearer than the houses, so we see less of it
            // Three rows of houses behind, the last of them under the eaves of the woods.
            for (const [x, z, style] of [
                [-68, 3.9, 'cottage'], [-50, 3.74, 'saltbox'], [-37.6, 3.93, 'colonial'], [-12, 3.78, 'cape'], [4.5, 3.95, 'colonial'], [20.5, 3.9, 'saltbox'], [53, 3.74, 'cape'], [69.5, 3.92, 'farmhouse'], [100, 3.74, 'saltbox'], [118, 3.9, 'cape'], [136, 3.74, 'colonial'], [154, 3.9, 'cottage'], [172, 3.76, 'cape'],
                [-68, 5.1, 'saltbox'], [-46, 5.25, 'cape'], [-24, 5.0, 'farmhouse'], [-2, 5.3, 'saltbox'], [20, 5.05, 'cottage'], [40, 5.1, 'colonial'], [66, 5.3, 'cape'], [88, 5.05, 'saltbox'], [110, 5.25, 'colonial'], [132, 5.0, 'cape'], [154, 5.2, 'cottage'], [176, 5.05, 'saltbox'],
                [-136, 6.02, 'cape'], [-110, 5.92, 'cottage'], [-84, 6.0, 'saltbox'], [-58, 5.9, 'cape'], [-34, 6.03, 'cottage'], [-10, 5.92, 'colonial'], [14, 6.02, 'cape'], [37, 5.9, 'saltbox'], [76, 6.0, 'cottage'], [100, 5.9, 'cape'], [124, 6.02, 'farmhouse'], [148, 5.92, 'cottage'], [172, 6.0, 'cape'], [196, 5.9, 'saltbox'],
            ]) if (seen(x, 10, z)) house(x, z, style);
            if (on('bridge') && L.brook) add('bridge', 66.3, 2.4, { len: 15 });
            if (on('townTree')) add('grandTree', 13, 2.06, { h: 18 * size });
            if (on('bandstand')) add('bandstand', 1.5, 2.3);
            if (on('townSign') && name) add('townSign', -19.5, 2.2, { name });
            if (on('lamps')) L.lamps.push({ x: -34.5, z: 2.4 }, { x: -20.8, z: 2.4 }, { x: 27, z: 2.4 }, { x: 47.5, z: 2.4 }, { x: -13, z: 1.77 }, { x: 24.5, z: 1.77 });
            if (on('cocoa') && L.pond) add('cocoaHut', 36.5, 1.76, { w: 5.2 });
            if (L.pond) add('bench', 27.5, 1.83);
        }
        if (on('treeFarm')) { add('treeFarm', 0, 0, { z0: 2.68, z1: 5.7, x0: -116, x1: -61, spread: 30, slant: 26 }); barn = add('barn', -51, ROW + 0.03, { w: 10, side: 1 }); add('railFence', 0, 0, { from: [-118, 2.62], to: [-61, 2.62], snowy: true }); }
        // The sledding hill: a knoll, and the headings the sleds take down it (0 is along the street, toward the green).
        if (on('sledders') && config.sledders !== 0) add('sledHill', -64, 2.13, { rx: 27, rd: 14, h: 8.5, a0: 0.14, a1: 0.44 });
        if (on('snowman')) add('snowman', -6.5, 2.03);
        // The fire is on the shore by the pond's corner, well clear of the ice, its log on the side away from the water.
        if (on('bonfire') && L.pond) add('bonfire', -25.5, 1.74, { log: -1 });
        const farm = x => on('treeFarm') && x < -58 && x > -124;
        for (const [x, z, h] of [[-40, 3.25, 11], [-21, 3.3, 10], [12, 3.28, 11], [47, 3.25, 11], [64, 3.35, 12], [-4, 4.55, 10], [31, 4.6, 11], [-42, 4.5, 10], [58, 4.55, 10], [98, 3.3, 11], [80, 4.6, 11], [-64, 3.2, 10], [118, 3.3, 11], [-98, 3.3, 11], [140, 4.5, 11], [-124, 3.25, 11], [160, 3.3, 11]]) {
            if (Math.abs(x) < cam.half(z) + 6 && !farm(x)) add('fir', x, z, { h });
        }
        for (const [x, z, h] of [[62, 2.97, 10], [21, 4.4, 9], [-11, 4.45, 9], [94, 3.2, 10], [-60, 4.3, 9], [10, 5.6, 9], [-36, 5.6, 9], [84, 5.6, 10], [-84, 2.93, 9.5], [100, 2.93, 9], [116, 2.96, 10], [-120, 2.95, 9]]) {
            if (Math.abs(x) < cam.half(z) + 4 && !farm(x)) add('fir', x, z, { h });
        }
        // The lit firs we look down between, in the bottom corners.
        for (const [fx, z, h, mice] of [[0.03, 1.08, 10.5, true], [0.11, 1.15, 9], [0.2, 1.3, 7.2], [0.895, 1.17, 8.4], [0.945, 1.08, 11], [0.985, 1.24, 7.6]]) add('fir', cam.at(fx, z), z, { h, near: true, lit: true, mice: !!mice && on('mice') });
        add('railFence', 0, 0, { from: [cam.at(0.0, 1.5) - 1, 1.5], to: [cam.at(0.0, 1.5) + 11, 1.62], cardinal: on('cardinal'), rabbits: on('rabbits') });

        // Where people walk. Doors are where they come from and go to; exits
        // are off the edges of the picture.
        const street = ['west', 'farmGate', 'shopWF', 'storeF', 'alleyF', 'innF', 'green', 'churchF', 'shopAF', 'gapF', 'shopBF', 'roadW', 'roadE'];
        node('west', -edgeX(STREET), STREET, { exit: true }); node('farmGate', -51, STREET); node('shopWF', -40.6, STREET); node('storeF', -27.5, STREET); node('alleyF', -18.1, STREET); node('innF', -7.5, STREET);
        node('green', 3, STREET); node('churchF', 29, STREET); node('shopAF', 39.2, STREET); node('gapF', 45.25, STREET); node('shopBF', 51.3, STREET);
        node('roadW', 57.8, STREET); node('roadE', 74.8, STREET);
        if (front.shopE) { node('shopEF', 90, STREET); street.push('shopEF'); }
        node('east', edgeX(STREET), STREET, { exit: true });
        edge(...street, 'east');
        door('barn', barn, { quiet: true }); door('store', store); door('inn', inn); door('mill', mill, { quiet: true }); door('school', school, { quiet: true });
        for (const key of ['shopW', 'shopA', 'shopB', 'shopE']) { door(key, front[key]); edge(key + 'F', key); }
        if (church) { node('lych', 30.5, 3.0); door('church', church, { quiet: true }); }
        node('farm', -66, 3.05, { linger: on('treeFarm') });
        node('snow', -10.5, 2.17); node('band', -3.5, 2.2, { linger: on('bandstand') && village }); node('tree', 4.6, 2.16, { linger: on('townTree') && village });
        node('fire', -20.6, 1.74, { linger: on('bonfire') && !!L.pond }); node('bank', -29.5, 1.55); node('low', -23, 1.2); node('near', -10, 1, { exit: true });
        node('pondW', -13.5, 1.9); node('pondN', 6.4, 1.89); node('cocoa', 32, 1.85, { linger: on('cocoa') && village && !!L.pond }); node('pondE', 34, 2.0);
        if (school) node('alley', -18.1, 3.07);
        edge('farmGate', 'barn'); edge('farmGate', 'farm'); edge('alleyF', 'alley', 'school'); edge('storeF', 'store'); edge('innF', 'inn'); edge('roadE', 'mill'); edge('churchF', 'lych', 'church');
        edge('innF', 'snow', 'fire', 'bank', 'low', 'near'); edge('snow', 'pondW', 'pondN', 'cocoa', 'pondE', 'shopAF');
        edge('green', 'band', 'tree', 'pondN'); edge('snow', 'band');
        // The way up to the house on the mountain: through the gap in the street, between the houses, into the woods.
        if (on('cabin') && on('trail')) { node('trailLow', 45.6, 3.3); node('trailMid', 51, 4.45); node('trailTop', 56, 5.95, { away: true }); edge('gapF', 'trailLow', 'trailMid', 'trailTop'); L.trail = 'trailTop'; }
        L.road = { z: STREET - dz(1), x0: -edgeX(STREET) - 6, x1: edgeX(STREET) + 6 };
        return finish(L, cam, config);
    }

    function finish(L, cam, config) {
        // The pond's two banks, far to near, in metres and depth.
        if (L.pond) {
            const left = [], right = [], line = L.pond.line, wob = L.pond.wob || 1;
            for (let i = 0; i < line.length - 1; i++) for (let t = 0; t < 1; t += 0.125) {
                const a = line[i], b = line[i + 1], e = t * t * (3 - 2 * t);
                const z = a[0] + (b[0] - a[0]) * t, x = a[1] + (b[1] - a[1]) * e, hw = a[2] + (b[2] - a[2]) * e;
                const w = wob * Math.min(1, hw / 8) * (0.25 * Math.sin(z * 43) + 0.15 * Math.sin(z * 97));
                left.push([x - hw + w, z]); right.push([x + hw + w * 0.6, z]);
            }
            L.pond.left = left; L.pond.right = right;
            // The rink, as an ellipse in metres both ways, for VillageLogic.skate.
            const r = L.pond.rink;
            r.z = (r.z0 + r.z1) / 2;
            r.ellipse = { cx: r.x, cy: r.z * cam.zm, rx: r.rx, ry: (r.z1 - r.z0) / 2 * cam.zm };
        }
        // No more houses than asked for: the ones furthest up the hill are first to go.
        const cap = Math.max(0, Math.round(config.houses ?? 99));
        const houses = L.things.filter(t => t.kind === 'house').sort((a, b) => a.z - b.z || Math.abs(a.x) - Math.abs(b.x));
        for (const h of houses.slice(cap)) L.things.splice(L.things.indexOf(h), 1);
        // No tree grows through a building.
        const walls = L.things.filter(t => BUILT.includes(t.kind));
        L.things = L.things.filter(t => !(t.kind === 'fir' && !t.near && walls.some(b => Math.abs(t.x - b.x) < (b.w || 12) / 2 + 1.5 && t.z > b.z - 0.05 && t.z < b.z + cam.dz(b.kind === 'church' ? 21 : 11))));
        // A door nobody lives behind is no door.
        for (const n of Object.values(L.nodes)) if (n.door && n.at && !L.things.includes(n.at)) n.door = false;
        L.things.sort((a, b) => b.z - a.z);
        L.tree = L.things.find(t => t.kind === 'grandTree') || null;
        return L;
    }

    // ---- The sledding hill ------------------------------------------------------
    // A round knoll, t = { x, z, rx, rd, h }: rx metres across each way, rd
    // metres deep each way, h high in the middle. `zm` is the camera's metres
    // to a unit of depth.
    const knollAt = (t, zm, x, z) => { const q = ((x - t.x) / t.rx) ** 2 + ((z - t.z) * zm / t.rd) ** 2; return q < 1 ? t.h * (1 - q) ** 2 : 0; };
    // A run down it on heading `a` (0: along the street; π/2: straight at us):
    // how far from the top its foot is, and where `s` metres from the top is.
    const knollRim = (t, a) => 1 / Math.hypot(Math.cos(a) / t.rx, Math.sin(a) / t.rd);
    const knollRun = (t, zm, a, s) => { const x = t.x + s * Math.cos(a), z = t.z - s * Math.sin(a) / zm; return { x, z, y: knollAt(t, zm, x, z) }; };
    // One step of a sled `s` metres down that run at `v` m/s: the slope pulls
    // it, the snow holds it a little, the air more the faster it goes. On the
    // flat it keeps what it has for a good way. Returns [s, v].
    const SLED = { pull: 5.4, snow: 0.95, air: 0.02 };
    function sled(t, a, s, v, dt) {
        const R = knollRim(t, a), k = s / R, slope = k < 1 ? 4 * t.h * s / (R * R) * (1 - k * k) : 0;
        v = Math.max(0, v + (SLED.pull * slope - SLED.snow - SLED.air * v * v) * dt);
        return [s + v * dt, v];
    }

    // The band a mover at depth z hides behind: the last one not beyond it, or -1.
    function bandOf(z, bands = BANDS) { let k = -1; for (let i = 0; i < bands.length; i++) if (bands[i] <= z) k = i; return k; }

    // ---- Brushwork, the part that is arithmetic ---------------------------------
    // How a place stands is kept in one byte of a plate: the kinds are spaced
    // so that an edge blended between two of them is seldom a third.
    const CLS = { GROUND: 0, TOP: 37, UP: 83, SIDEL: 127, SIDER: 167, TOPL: 199, TOPR: 229, SELF: 255 };
    const CODES = Object.values(CLS);
    const clsOf = byte => { let best = 0, d = 999; for (const c of CODES) { const e = Math.abs(c - byte); if (e < d) { d = e; best = c; } } return best; };
    // The row of a thing's foot, kept in a byte with most of its precision far away.
    const footByte = (foot, cam) => Math.round(255 * Math.sqrt(clamp((foot - cam.hor) / cam.f / 1.2)));
    const footOf = (byte, cam) => cam.hor + cam.f * 1.2 * (byte / 255) ** 2;
    // A stroke's direction, 0..π, in a byte; 255 means "follow the ground".
    const angByte = ang => ang == null ? 255 : Math.round((((ang % Math.PI) + Math.PI) % Math.PI) / Math.PI * 254);
    const angOf = byte => byte === 255 ? null : byte / 254 * Math.PI;

    // How far a stroke may run from pixel `i` of an RGBA albedo array `A`
    // (width `w`, height `h`) along (dx, dy): until the colour has changed by
    // more than `tol`, or the kind of surface (the green channel of `G`) is
    // another, or `max` is reached. In steps of `st`.
    function run(A, G, w, h, x, y, dx, dy, max, st, tol = 54) {
        const i = ((y | 0) * w + (x | 0)) * 4, r = A[i], g = A[i + 1], b = A[i + 2], c = G[i + 1];
        let l = 0;
        while (l < max) {
            const px = (x + dx * (l + st)) | 0, py = (y + dy * (l + st)) | 0;
            if (px < 0 || py < 0 || px >= w || py >= h) break;
            const q = (py * w + px) * 4;
            if (Math.abs(A[q] - r) + Math.abs(A[q + 1] - g) + Math.abs(A[q + 2] - b) > tol || G[q + 1] !== c) break;
            l += st;
        }
        return l;
    }

    // ---- The other looks (village-looks.js) ----------------------------------------
    // The picture-book's inks: few, and the first six (paper to navy) are the
    // only ones snow and ice may take, so snow is never grey or green. The toy
    // bricks' colours: a box of them; snow takes the first three. Nothing pink.
    const INKS = [
        [0.97, 0.97, 0.95], [0.86, 0.90, 0.97], [0.70, 0.78, 0.92], [0.48, 0.58, 0.80], [0.24, 0.32, 0.56], [0.12, 0.16, 0.32],
        [0.78, 0.16, 0.14], [0.52, 0.13, 0.12], [0.95, 0.55, 0.16], [0.98, 0.80, 0.30], [0.92, 0.86, 0.62], [0.76, 0.62, 0.22],
        [0.10, 0.30, 0.20], [0.22, 0.48, 0.30], [0.56, 0.78, 0.62], [0.20, 0.50, 0.56],
        [0.60, 0.42, 0.26], [0.36, 0.24, 0.16], [0.80, 0.66, 0.46], [0.62, 0.62, 0.64], [0.38, 0.38, 0.42], [0.20, 0.19, 0.22],
    ];
    const BRICKS = [
        [0.96, 0.96, 0.94], [0.84, 0.87, 0.92], [0.63, 0.65, 0.68],
        [0.39, 0.41, 0.44], [0.11, 0.12, 0.13], [0.70, 0.10, 0.10], [0.45, 0.10, 0.10], [0.93, 0.47, 0.12], [0.96, 0.80, 0.12], [0.97, 0.92, 0.60],
        [0.86, 0.76, 0.56], [0.58, 0.50, 0.35], [0.36, 0.20, 0.13], [0.21, 0.13, 0.09], [0.12, 0.48, 0.22], [0.10, 0.27, 0.17], [0.48, 0.62, 0.52],
        [0.06, 0.33, 0.66], [0.06, 0.18, 0.34], [0.36, 0.56, 0.82], [0.42, 0.50, 0.62], [0.70, 0.86, 0.86],
    ];
    const SNOWY = { inks: 6, bricks: 3 };
    // The nearest of a palette to colour c (0..1), by a distance that weighs
    // green most, as the eye does; `snow` keeps to the first `SNOWY` of them.
    function nearest(c, list, snow = 0) {
        let best = list[0], d = 1e9;
        for (let i = 0, n = snow || list.length; i < n; i++) {
            const p = list[i], dr = c[0] - p[0], dg = c[1] - p[1], db = c[2] - p[2], e = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
            if (e < d) { d = e; best = p; }
        }
        return best;
    }
    // The size of a toy brick's stud on the screen at depth z, in design
    // pixels: 0.7 m of a giant set, in steps of a quarter, never under 5 px.
    const STUD = 0.7;
    function studAt(cam, z) {
        const px = STUD * cam.ppm / Math.max(0.5, z) / cam.u, k = Math.max(0, Math.round(Math.log(Math.max(5, px) / 5) / Math.log(1.25)));
        return 5 * 1.25 ** Math.min(k, 7);
    }
    // How flat the ground looks at depth z: its depth is drawn this many times
    // shorter than its width (a stud on it is an ellipse this squashed).
    const flatAt = (cam, z) => clamp(cam.f / (Math.max(0.5, z) * cam.zm * cam.ppm), 0.06, 1);

    // ---- Calendar -------------------------------------------------------------
    // Where `date` is in the season: how much of the town is decorated when
    // it decorates day by day (a quarter on the 1st of December, all of it
    // by Christmas Eve), and the days that matter.
    function season(date) {
        const m = date.getMonth(), d = date.getDate();
        const year = m === 0 && d <= 6 ? date.getFullYear() - 1 : date.getFullYear();
        const daysTo = Math.round((Date.UTC(year, 11, 25) - Date.UTC(date.getFullYear(), m, d)) / 864e5);
        const december = m === 11;
        return {
            daysTo,
            advent: december && d <= 24 ? 0.25 + 0.75 * (d - 1) / 23 : m === 10 && d >= 20 ? 0.25 : 1,
            eve: december && d === 24,
            day: december && d === 25,
            newYear: (december && d === 31) || (m === 0 && d === 1),
        };
    }

    // A window: lit once it's dark enough for the people behind it (`dusk`,
    // against the light's `dark`), until their bedtime; again when they get
    // up before dawn. Hours run noon to noon (25 is one in the morning). On
    // Christmas Eve everybody stays up.
    function windowLit(win, hour, dark, eve) {
        if (dark <= win.dusk) return false;
        const h = hour < 12 ? hour + 24 : hour;
        return h < win.bed + (eve ? 2.5 : 0) || h >= win.rise;
    }
    function windowHabits(random) {
        const owl = random() < 0.12;
        return { dusk: 0.12 + random() * 0.6, bed: owl ? 40 : 21.6 + random() * 3.6, rise: 29.4 + random() * 1.8 };
    }

    // ---- The ice ----------------------------------------------------------------
    // How far out (x, y) is on the pond: 0 at the middle, 1 at the edge.
    const pondR = (pond, x, y) => Math.hypot((x - pond.cx) / pond.rx, (y - pond.cy) / pond.ry);

    // One step for a skater at (x, y) heading `a` (radians, in the pond's own
    // flattened space) who wants to be `want` of the way out, lapping `turn`
    // (+1 anticlockwise on screen, -1 the other way): the new heading. It
    // curves round the middle, and turns in before the edge, always.
    function skate(pond, x, y, a, want, turn, dt, agility = 1.6) {
        const px = (x - pond.cx) / pond.rx, py = (y - pond.cy) / pond.ry;
        const r = Math.hypot(px, py), at = Math.atan2(py, px);
        // The heading that laps at this spot, leaning in or out to reach `want`.
        let inward = clamp((r - want) * 2.2, -0.9, 0.9);
        if (r > 0.9) inward = Math.max(inward, 0.25 + (r - 0.9) * 9);        // the edge: turn in, hard
        let d = at + turn * (Math.PI / 2 + inward) - a;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        return a + clamp(d, -agility * dt * (r > 0.9 ? 3 : 1), agility * dt * (r > 0.9 ? 3 : 1));
    }

    return { clamp, lerp, smooth, mix, camera, light, lightKey, layout, bandOf, BANDS, HOUSES, SHOPS, knollAt, knollRim, knollRun, sled, CLS, clsOf, footByte, footOf, angByte, angOf, run,
        INKS, BRICKS, SNOWY, nearest, studAt, flatAt, LOOKS: ['painted', 'bricks', 'storybook', 'picturebook'],
        season, windowLit, windowHabits, pondR, skate };
})();
