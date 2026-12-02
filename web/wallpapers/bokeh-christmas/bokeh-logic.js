// Bokeh Christmas (SPEC §10.47): the pure parts. The palettes, the hidden
// scenes (a porch, a tree in a yard, a street hung with festoons, a window
// onto the neighbours, a row of houses, a mantel), the eight functions of a
// cheap light controller and the filament's lag, the "Almost" focus pull,
// and the nights of the year. No DOM in here: the unit tests run this file in
// a Node vm.

const BokehLogic = (() => {
    const TAU = Math.PI * 2;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

    // ---- Colours ---------------------------------------------------------------------------------

    // No pinks or magentas, by the owner's taste: reds stay on the orange
    // side of red. tools/bokeh-christmas.test.mjs checks every hue.
    const PALETTES = {
        classic: { name: '🎄 Classic C9', colours: ['#ff3c1e', '#26d65a', '#ffa020', '#3a78ff', '#ffd48e'] },   // red and blue never side by side
        warm: { name: '✨ Warm white', colours: ['#ffd49a', '#ffc886', '#ffe0b4', '#ffbe78'] },
        cool: { name: '❄️ Cool white', colours: ['#e6f0ff', '#d2e4ff', '#f2f7ff', '#c4dcff'] },
        vintage: { name: '🏺 Vintage ceramic', colours: ['#e8482a', '#2f9e58', '#2c62c6', '#f08a26', '#f2c43c'] },
        ice: { name: '🧊 Ice', colours: ['#7cc2ff', '#bfe2ff', '#4d8cff', '#eaf6ff'] },
        candle: { name: '🕯️ Candlelight', colours: ['#ffb24e', '#ff9a38', '#ffc874'] },
        evergreen: { name: '🌲 Evergreen & gold', colours: ['#2bbf68', '#1c8f4c', '#ffc546', '#ffdc8c'] },
        'fire-ice': { name: '🔥 Fire & ice', colours: ['#ff6426', '#ffac36', '#64b4ff', '#d6ecff'] },
        champagne: { name: '🥂 Champagne', colours: ['#ffcf68', '#ffe6a8', '#ffbb48', '#fff0cc'], hidden: true },
    };
    const PICKABLE = Object.keys(PALETTES).filter(k => !PALETTES[k].hidden);
    const HEX = /^#[0-9a-f]{6}$/i;
    const STAR = '#ffe6a6', CANDLE = '#ffae48';

    // The bulbs' colours: a preset, or one to five of the owner's own.
    function colours(config, occasion) {
        if (occasion === 'silent-night') return PALETTES.candle.colours;
        if (occasion === 'new-year') return PALETTES.champagne.colours;
        if (config.palette === 'custom') {
            const mine = (config.myColors || []).filter(c => HEX.test(c)).slice(0, 5);
            if (mine.length) return mine;
        }
        return (PALETTES[config.palette] || PALETTES.classic).colours;
    }

    // ---- The hidden scene ------------------------------------------------------------------------

    // The world: metres, the camera at the origin looking down +z, x right,
    // y up. Scenes are laid out by where things fall in the frame: at(u, v, z)
    // is the point a share u of the way to the right edge and v to the top,
    // z metres away, for a screen of this aspect seen through this lens.
    function frame(aspect, focal = 0.05) {
        const diag = Math.hypot(aspect, 1), fp = focal / 0.0432;
        return { hx: aspect / diag / 2 / fp, hy: 1 / diag / 2 / fp };
    }

    const KINDS = ['porch', 'tree', 'street', 'window', 'houses', 'mantel'];
    const NAMES = { porch: 'a porch', tree: 'a tree in the yard', street: 'a street hung with festoons', window: 'the neighbours through a window', houses: 'a row of houses', mantel: 'a mantel' };

    // The scene for a seed: strands of bulbs, each a list of lights
    // { x, y, z, strand, i, colour, gain, phase, rate, rank, kind }. colour
    // is an index into the palette (−1 the tree's star, −2 a candle). count
    // is about how many bulbs; o = { aspect, kind, count, focal }.
    function scene(seed, o = {}) {
        const kind = KINDS.includes(o.kind) ? o.kind : KINDS[Math.floor(rand01(seed, 1) * KINDS.length)];
        const target = Math.max(40, o.count || 260);
        // Build once at a nominal spacing, then again at the spacing that
        // gives about the bulbs asked for.
        let built = build(kind, seed, o, 1);
        const n = built.lights.length;
        if (Math.abs(n - target) / target > 0.12) built = build(kind, seed, o, clamp(n / target, 0.35, 4));
        built.lights.forEach((l, i) => { l.rank = rand01(seed, 9000 + i); });
        return built;
    }

    // A small hash-random in [0, 1) from a seed and a salt: the same scene
    // from the same seed, whatever else ran first.
    function rand01(seed, salt) {
        let a = (seed * 2654435761 ^ salt * 2246822519) >>> 0;
        a = Math.imul(a ^ (a >>> 15), 1 | a);
        a = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a;
        return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
    }
    function generator(seed) {
        let a = (seed >>> 0) || 1;
        return () => {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function build(kind, seed, o, spacingScale) {
        const R = generator(seed * 7919 + 17);
        const F = frame(o.aspect || 1.6, o.focal || 0.05);
        const at = (u, v, z) => [u * F.hx * z, v * F.hy * z, z];
        const between = (a, b) => a + (b - a) * R();
        const lights = [], strands = [];
        // A strand: its bulbs' positions, and how it's coloured: in turn
        // along it, one colour, or at random.
        const strand = (points, opt = {}) => {
            // Bulbs out, gaps in a run: an outline is never whole.
            if (opt.keep !== undefined) points = points.filter(() => R() < opt.keep);
            if (!points.length) return;
            const id = strands.length;
            const mode = opt.mode || (R() < 0.62 ? 'cycle' : R() < 0.6 ? 'mono' : 'random');
            const mono = Math.floor(R() * 5), offset = Math.floor(R() * 5);
            strands.push({ id, kind: opt.kind || 'strand', mode, n: points.length });
            // Nothing hung by hand is regular: each bulb a little off its
            // line and its depth, so no two discs of a strand quite match.
            const jit = opt.jitter ?? 0.012;
            points.forEach((p, i) => {
                const zz = p[2] * (1 + (R() - 0.5) * 0.12);
                p = [p[0] * zz / p[2] + (R() - 0.5) * jit * zz, p[1] * zz / p[2] + (R() - 0.5) * jit * zz, zz, p[3]];
                const colour = opt.colour ?? (mode === 'cycle' ? i + offset : mode === 'mono' ? mono : Math.floor(R() * 5));
                lights.push({ x: p[0], y: p[1], z: p[2], strand: id, i, colour, gain: (p[3] ?? 1) * (opt.gain ?? 1) * (0.8 + 0.4 * R()),
                    phase: R(), rate: 0.75 + 0.5 * R(), kind: opt.kind || 'strand' });
            });
        };
        const step = s => s * spacingScale;

        // Bulbs along a straight run, every `s` metres.
        const line = (a, b, s) => {
            const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(len / step(s)));
            return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; });
        };
        // A strand hung between two points sags in a catenary: y drops by
        // `sag` at the middle, cosh-shaped. Bulbs spaced along the arc.
        const catenary = (a, b, sag, s) => {
            const k = 1.6, ch = Math.cosh(k);
            const pt = t => { const c = (Math.cosh(k * (2 * t - 1)) - 1) / (ch - 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * (1 - c), a[2] + (b[2] - a[2]) * t]; };
            const fine = []; for (let i = 0; i <= 64; i++) fine.push(pt(i / 64));
            return resample(fine, step(s));
        };
        // A garland round a cone (a tree): a helix narrowing to the top. The
        // far side shows through the boughs dimmer.
        const cone = (base, height, radius, turns, s) => {
            const fine = [];
            const spin = R() * TAU;
            for (let i = 0; i <= 400; i++) {
                const t = i / 400, r = radius * (1 - t) * (0.92 + 0.08 * Math.sin(t * 40));
                const a = spin + t * turns * TAU;
                fine.push([base[0] + Math.sin(a) * r, base[1] + t * height, base[2] - Math.cos(a) * r]);
            }
            return resample(fine, step(s)).map(p => [...p, p[2] > base[2] + radius * 0.25 ? 0.3 : 1]);
        };
        // A ring facing us (a wreath), a little lumpy.
        const ring = (c, radius, s) => {
            const n = Math.max(8, Math.round(TAU * radius / step(s)));
            return Array.from({ length: n }, (_, i) => { const a = (i + (R() - 0.5) * 0.7) / n * TAU, r = radius * (0.75 + 0.45 * R()); return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + (R() - 0.5) * radius * 0.4]; });
        };
        // A rectangle's outline (a window, a door).
        const rect = (c, w, h, s) => {
            const [x, y, z] = c, a = [x - w / 2, y - h / 2, z], b = [x + w / 2, y - h / 2, z], d = [x + w / 2, y + h / 2, z], e = [x - w / 2, y + h / 2, z];
            return [...line(e, d, s), ...line(d, b, s).slice(1), ...line(b, a, s).slice(1), ...line(a, e, s).slice(1, -1)];
        };
        // An eave with icicle drops hanging off it.
        const icicles = (a, b, s) => {
            const run = line(a, b, s), out = [];
            run.forEach((p, i) => { out.push(p); const drops = i % 2 ? 0 : 1 + Math.floor(R() * 3); for (let k = 1; k <= drops; k++) out.push([p[0], p[1] - k * step(s) * 0.7, p[2]]); });
            return out;
        };
        // A gable: the two slopes of a roof and its eave.
        const gable = (c, w, h, s) => [...line([c[0] - w / 2, c[1], c[2]], [c[0], c[1] + h, c[2]], s), ...line([c[0], c[1] + h, c[2]], [c[0] + w / 2, c[1], c[2]], s).slice(1)];
        // Net lights over a bush: a dome of rows.
        const bush = (c, w, h, s) => {
            const out = [], rows = Math.max(2, Math.round(h / step(s)));
            for (let r = 0; r <= rows; r++) {
                const t = r / rows, half = w / 2 * Math.sqrt(1 - t * t), n = Math.max(1, Math.round(2 * half / step(s)));
                for (let k = 0; k <= n; k++) { const x = -half + 2 * half * k / n; out.push([c[0] + x, c[1] + t * h, c[2] - Math.sqrt(Math.max(0, half * half - x * x)) * 0.3]); }
            }
            return out;
        };
        const tree = (base, height, s, star = true) => {
            strand(cone(base, height, height * 0.38, 6 + Math.floor(R() * 4), s), { kind: 'tree' });
            if (star) strand([[base[0], base[1] + height * 1.02, base[2]]], { kind: 'star', colour: -1, gain: 1.7 });
        };
        const houses = (n, near, far) => {
            for (let k = 0; k < n; k++) {
                const z = between(near, far), u = between(-1.1, 1.1), v = between(-0.35, -0.05);
                const c = at(u, v, z), w = between(6, 11), h = between(2.5, 4.5);
                strand(gable(c, w, h, between(0.45, 0.7)), { kind: 'gable', gain: 0.9, keep: 0.7 });
                if (R() < 0.6) strand(line([c[0] - w / 2, c[1] - 2.6, z], [c[0] + w / 2, c[1] - 2.6, z], 0.6), { kind: 'eave', gain: 0.8, keep: 0.75 });
            }
        };

        // Where the lens rests (m): past us, short of the lights, on nothing.
        // Far lights then are small, bright discs; near ones swell and dim.
        let rest = 2;
        // A cluster: bulbs heaped in a patch (a wreath, a bush, a doorway's
        // garland seen from far off), never a clean ring.
        const cluster = (c, radius, n) => Array.from({ length: n }, () => { const a = R() * TAU, r = radius * Math.sqrt(R()); return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * 0.8, c[2] + (R() - 0.5) * radius]; });

        if (kind === 'porch') {
            // Across the road: an eave of icicle lights running away from us,
            // wrapped posts, swags on the railing, a wreath, the neighbours beyond.
            const z0 = between(11, 14), z1 = z0 * between(1.4, 1.8);
            const [lx, top] = at(-1.3, between(0.45, 0.65), z0), [rx, top1] = at(1.4, between(0.25, 0.45), z1);
            strand(icicles([lx, top, z0], [rx, top1, z1], 0.4), { kind: 'eave', mode: R() < 0.5 ? 'mono' : 'cycle', keep: 0.85 });
            const posts = [-0.9, -0.1, 0.7].map(u => at(u + between(-0.1, 0.1), -0.9, z0 + (z1 - z0) * (u + 1) / 2.4));
            for (let i = 0; i < 3; i++) { const t0 = between(0, 0.7), a = [lx + (rx - lx) * t0, top - 0.4, z0 + (z1 - z0) * t0], b = [lx + (rx - lx) * (t0 + 0.25), top - 0.4, z0 + (z1 - z0) * (t0 + 0.25)]; strand(catenary(a, b, between(0.6, 1.2), 0.32), { kind: 'swag', keep: 0.85 }); }
            const [, rail] = at(0, -0.3, z0);
            for (let i = 0; i < posts.length - 1; i++) strand(catenary([posts[i][0], rail, posts[i][2]], [posts[i + 1][0], rail, posts[i + 1][2]], between(0.3, 0.5), 0.3), { kind: 'swag' });
            strand(cluster(at(between(0.1, 0.5), 0.1, z0 * 1.2), 0.45, 14), { kind: 'wreath', mode: 'mono' });
            houses(4, 30, 70);
        } else if (kind === 'tree') {
            // A tree so near only a slice of it is in the frame, near enough
            // to the focus to be the finest thing there; others far off.
            rest = 1.2;
            const z = between(2.6, 3.4), u = (R() < 0.5 ? -1 : 1) * between(0.3, 0.6);
            const [x, y0] = at(u, -2.4, z), [, y1] = at(u, 1.8, z);
            tree([x, y0, z], y1 - y0, 0.3, false);
            for (let k = 0; k < 3; k++) {
                const zz = between(18, 45), uu = between(-1.1, 1.1);
                strand(cluster(at(uu, -0.4, zz), between(0.8, 1.3), 16), { kind: 'tree', mode: 'random' });
            }
            strand(bush(at(-u * 1.2, -0.75, between(9, 14)), 1.6, 0.8, 0.28), { kind: 'bush', mode: 'random' });
            houses(3, 35, 70);
        } else if (kind === 'street') {
            // Festoons strung across between the buildings, a couple of metres
            // over our heads, so they climb out of the top of the frame as they near.
            const depths = [6, 9, 13, 18, 25, 34, 46, 62], half = between(4, 5.5);
            for (const z0 of depths) {
                const z = z0 * between(0.92, 1.08), y = between(1.8, 2.6);
                strand(catenary([-half, y, z], [half, y + between(-0.3, 0.3), z * between(0.95, 1.05)], between(0.5, 0.9), 0.55), { kind: 'festoon', gain: 1.1 });
            }
            for (const sideOf of [-1, 1]) {
                for (let k = 0; k < 2; k++) {
                    const z = between(14, 40);
                    strand(cluster(at(sideOf * between(0.75, 1.1), between(-0.4, -0.1), z), between(0.8, 1.4), 12), { kind: 'shop', gain: 0.9 });
                }
            }
        } else if (kind === 'window') {
            // From inside: a window's frame of lights so near and big that only
            // stretches of it cross the frame, and the street beyond.
            rest = 3;
            const z = between(1.5, 1.9);
            const all = rect([between(-0.3, 0.3) * F.hx * z, between(-0.3, 0.3) * F.hy * z, z], 2 * F.hx * z * between(1.15, 1.35), 2 * F.hy * z * between(1.15, 1.35), 0.16);
            strand(all.filter(() => R() < 0.75), { kind: 'window', mode: R() < 0.5 ? 'mono' : 'cycle' });
            houses(5, 16, 60);
            strand(cluster(at(between(-0.6, 0.6), -0.4, between(25, 40)), 1.1, 18), { kind: 'tree', mode: 'random' });
        } else if (kind === 'houses') {
            houses(6 + Math.floor(R() * 2), 14, 70);
            const z = between(4.5, 6);
            const posts = [-1.3, -0.65, 0, 0.65, 1.3].map(u => at(u, -0.75, z * (1 + u * 0.25)));
            for (let i = 0; i < posts.length - 1; i++) strand(catenary(posts[i], posts[i + 1], between(0.15, 0.3), 0.26), { kind: 'fence' });
        } else {   // mantel
            // Indoors, focused on an ornament at arm's length: the garland on
            // the mantel and the tree beside it all well behind it.
            rest = 1;
            const z = between(2.4, 3), [lx, y] = at(-1.4, -0.35, z), [rx] = at(1.4, 0, z * 1.3);
            const swags = 4 + Math.floor(R() * 2);
            for (let k = 0; k < swags; k++) {
                const t0 = k / swags, t1 = (k + 1) / swags;
                const a = [lx + (rx - lx) * t0, y, z * (1 + 0.3 * t0)], b = [lx + (rx - lx) * t1, y, z * (1 + 0.3 * t1)];
                strand(catenary(a, b, between(0.14, 0.24), 0.14), { kind: 'garland', mode: k % 2 ? 'cycle' : undefined });
            }
            for (let k = 0; k < 3; k++) strand([at(between(-1, 1), -0.5, z - 0.1)], { kind: 'candle', colour: -2, gain: 1.3 });
            const zt = between(4, 5.5), sideOf = R() < 0.5 ? -1 : 1;
            const [tx, ty] = at(sideOf * between(0.8, 1.05), -2.2, zt), [, top] = at(0, 1.8, zt);
            tree([tx, ty, zt], top - ty, 0.22, false);
            const zd = between(8, 11), [dx, dy] = at(-sideOf * between(0.3, 0.6), between(0.4, 0.7), zd);
            strand(catenary([dx - 1.4, dy, zd], [dx + 1.4, dy, zd], between(0.3, 0.5), 0.3), { kind: 'garland', mode: 'mono', gain: 0.8 });
        }

        // Always something passing right by the lens (a garland on the rail
        // we lean on, a branch's lights): a few huge, faint discs, in a corner.
        const nearN = R() < 0.7 ? 1 : 2;
        for (let k = 0; k < nearN; k++) {
            const sideOf = R() < 0.5 ? -1 : 1, v = between(-0.9, 0.9), zn = rest * between(0.18, 0.35);
            const a = at(sideOf * between(0.7, 1.2), v, zn), b = at(sideOf * between(0.0, 0.5), v + between(-0.6, 0.6), zn * between(1.1, 1.6));
            strand(line(a, b, zn * 0.45 / spacingScale), { kind: 'near', mode: 'cycle', gain: 0.9, jitter: 0.05 });
        }
        const depths = lights.map(l => l.z).sort((a, b) => a - b);
        return { kind, seed, rest, strands, lights, near: depths[0] || 1, median: depths[Math.floor(depths.length / 2)] || 5, far: depths[depths.length - 1] || 20 };
    }

    // Points along a fine polyline, every `s` metres of it.
    function resample(fine, s) {
        const out = [fine[0]];
        let carry = 0;
        for (let i = 1; i < fine.length; i++) {
            const a = fine[i - 1], b = fine[i], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
            let t = s - carry;
            while (t <= len) { const k = t / len; out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); t += s; }
            carry = len - (t - s);
        }
        return out;
    }

    // ---- The controller --------------------------------------------------------------------------

    // The eight functions on the box every set of lights came with, plus a
    // ninth: each strand on its own. A light's channel is its place along
    // its strand: the box drives alternate bulbs (two channels) or every
    // fourth (four) differently.
    const PATTERNS = {
        steady: '💡 Steady on',
        'slow-fade': '🌙 Slow fade',
        twinkle: '✨ Twinkle',
        chase: '🏃 Chasing',
        waves: '🌊 In waves',
        glow: '🔆 Slo-glo',
        sparkle: '⚡ Sparkle flash',
        combination: '🔁 Combination (all of them in turn)',
        random: '🎲 Each strand its own',
    };
    const CYCLE = ['steady', 'slow-fade', 'twinkle', 'chase', 'waves', 'glow', 'sparkle'];
    const COMBINATION_SECONDS = 18;

    // How hard the controller drives a light at time t (seconds): 0 to 1.
    function level(pattern, t, L) {
        const ch2 = L.i % 2, ch4 = L.i % 4;
        switch (pattern) {
            case 'steady': return 1;
            case 'slow-fade': return 0.12 + 0.88 * (0.5 + 0.5 * Math.cos(TAU * t / 9));
            case 'twinkle': {
                // Each bulb its own: off now and then for a moment.
                const period = 2.6 + 4.4 * L.phase, u = ((t * L.rate + L.phase * 37) / period) % 1;
                return u < 0.1 ? 0 : u < 0.13 ? 0.4 : 1;
            }
            case 'chase': {
                const s = Math.floor(t * 2.6);
                return ((ch4 - s) % 4 + 4) % 4 < 2 ? 1 : 0.04;
            }
            case 'waves': { const a = 0.5 + 0.5 * Math.sin(TAU * t / 3.2); return ch2 ? a : 1 - a; }
            case 'glow': { const a = 0.5 + 0.5 * Math.sin(TAU * t / 6.5 + ch4 * Math.PI / 2); return 0.05 + 0.95 * a * a; }
            case 'sparkle': {
                // Bursts of quick flashes, alternate bulbs, then a rest lit.
                const u = t % 2.4;
                return u < 1.2 ? ((Math.floor(t * 7) + ch2) % 2 ? 1 : 0.05) : 0.85;
            }
            default: return 1;
        }
    }
    // Which pattern runs: combination steps through the seven; random gives
    // each strand its own (seeded by its id).
    function patternFor(pattern, t, strandId = 0) {
        if (pattern === 'combination') return CYCLE[Math.floor(t / COMBINATION_SECONDS) % CYCLE.length];
        if (pattern === 'random') return CYCLE[1 + Math.floor(rand01(strandId + 1, 77) * (CYCLE.length - 1))];
        return PATTERNS[pattern] ? pattern : 'steady';
    }
    // Does a pattern ever change the light? (Steady can idle.)
    const moving = pattern => pattern !== 'steady';

    // A candle: always flickering, softly, whatever the box says.
    const candle = (t, L) => 0.72 + 0.14 * Math.sin(t * (7.3 + L.rate * 3) + L.phase * 40) + 0.08 * Math.sin(t * 17.1 + L.phase * 9) + 0.06 * Math.sin(t * 2.3 + L.phase * 3);

    // A big C9 filament doesn't snap: it warms in about a tenth of a second
    // and cools in about a quarter (exact for any dt, so the same at 10 or
    // 120 fps). Light goes as a steep power of its heat.
    function filament(f, power, dt) {
        const tau = power > f ? 0.09 : 0.24;
        return power + (f - power) * Math.exp(-Math.max(0, dt) / tau);
    }
    const glow = f => Math.pow(clamp(f, 0, 1), 2.2);

    // ---- Almost ----------------------------------------------------------------------------------

    // Every few minutes the focus creeps toward the lights, gets close enough
    // to tease (the autofocus hunts, a little back and forth), and backs off.
    // How far along it is at t seconds into a cycle of `period`: 0 at rest,
    // up to 1 at its closest. Never more: the floor on a disc's size does the
    // rest, so nothing ever resolves.
    const ALMOST = { in: 14, hold: 4, out: 11 };
    const PULL = ALMOST.in + ALMOST.hold + ALMOST.out;
    // One pull, u seconds after it starts: in, hunting at its closest, out.
    function pull(u) {
        if (u < 0 || u >= PULL) return 0;
        if (u < ALMOST.in) return smooth(u / ALMOST.in) * 0.96;
        if (u < ALMOST.in + ALMOST.hold) { const h = (u - ALMOST.in) / ALMOST.hold; return Math.min(1, 0.96 + 0.04 * Math.sin(h * Math.PI) - 0.05 * Math.sin(h * TAU * 2) * (1 - h)); }
        return 0.96 * (1 - smooth((u - ALMOST.in - ALMOST.hold) / ALMOST.out));
    }
    // …and every `period` seconds, the pull ending each cycle.
    function almost(t, period) {
        const p = Math.max(PULL + 5, period);
        return pull(((t % p) + p) % p - (p - PULL));
    }
    // Seconds until the next pull starts (for idling between them).
    function almostWait(t, period) {
        const p = Math.max(PULL + 5, period);
        const u = ((t % p) + p) % p, start = p - PULL;
        return u < start ? start - u : 0;
    }
    // The focus distance, k along the pull from `rest` toward `target`
    // (in log distance, as a focus ring turns), never quite reaching it.
    const focusAt = (rest, target, k, reach = 0.8) => rest * Math.pow(target / rest, clamp(k, 0, 1) * reach);

    // ---- The nights of the year ------------------------------------------------------------------

    // Christmas Eve's last hour and Christmas morning's first: Silent Night.
    // The last ten seconds of the year: the countdown. The first ninety of
    // the new one: champagne. Christmas Eve's evening and the Day: star-
    // shaped discs (if the lens is round). From host.now() only.
    function occasion(d) {
        const m = d.getMonth(), day = d.getDate(), h = d.getHours(), min = d.getMinutes(), s = d.getSeconds();
        if (m === 11 && day === 31 && h === 23 && min === 59 && s >= 50) return { name: 'countdown', left: 60 - s - d.getMilliseconds() / 1000 };
        if (m === 0 && day === 1 && h === 0 && min * 60 + s < 90) return { name: 'new-year', since: min * 60 + s };
        if ((m === 11 && day === 24 && h === 23) || (m === 11 && day === 25 && h === 0)) return { name: 'silent-night' };
        if ((m === 11 && day === 24 && h >= 17) || (m === 11 && day === 25)) return { name: 'christmas' };
        return null;
    }
    // The countdown's pulse: each second a flash, decaying; at the end, all up.
    const countdownLevel = left => left <= 0 ? 1 : 0.18 + 0.82 * Math.exp(-((1 - (left % 1)) % 1) * 5);

    return { PALETTES, PICKABLE, STAR, CANDLE, colours, frame, KINDS, NAMES, scene, resample, rand01, PATTERNS, CYCLE, COMBINATION_SECONDS, level, patternFor, moving, candle, filament, glow, ALMOST, PULL, pull, almost, almostWait, focusAt, occasion, countdownLevel };
})();
