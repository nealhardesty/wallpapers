// Pure logic for Snow Globe (SPEC §10.43), no DOM, unit-tested in Node:
// the twelve living 3D diorama scenes on their turntable (with elevation and
// parallax), the water, snow/glitter/petals/stardust/embers/fireflies and
// their settling, vortex swirling, the trapped crown air bubble, the music
// box (eight melodies), the nine named cats (three natural poses plus peeking
// behind the glass), rest pacing, closer hero layout, and brushwork runs.

const SnowGlobeLogic = (() => {
    const TAU = Math.PI * 2;
    const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
    const mix = (a, b, t) => a + (b - a) * t;
    const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

    // Seeded Mulberry32 PRNG.
    function rng(seed) {
        let a = (seed >>> 0) || 1;
        return () => {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // ---- Globe geometry -----------------------------------------------------------------------
    // Globe units: centre at (0, 0, 0), radius 1, y up, z toward us.
    // The diorama floor is a disk at y = FLOOR of radius FLOOR_R.
    const FLOOR = -0.36;
    const FLOOR_R = Math.sqrt(1 - FLOOR * FLOOR) * 0.94;
    const TILT = 0.28;           // sin of camera elevation (~16° above)
    const CT = Math.cos(Math.asin(TILT));
    const WALL = 0.96;           // inner glass wall radius

    // Project a point in globe units to screen units (centre 0, radius 1, y down).
    // Optional cam = { yaw, tilt } adds subtle 3D mouse/tilt parallax.
    function project(x, y, z, cam) {
        let px = x, pz = z, tilt = TILT, ct = CT;
        if (cam) {
            if (cam.yaw) {
                const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
                px = x * cy + z * sy;
                pz = -x * sy + z * cy;
            }
            if (cam.tilt) {
                tilt = clamp(TILT + cam.tilt, 0.14, 0.44);
                ct = Math.sqrt(1 - tilt * tilt);
            }
        }
        const depth = pz * ct - y * tilt;
        const k = 1 + 0.12 * depth;
        return { sx: px * k, sy: -(y * ct + pz * tilt) * 0.98 * k, depth, k };
    }

    // One placed object's view on the turntable: centre at (x, y0, z), turned `face`,
    // scaled `s`. `at()` transforms local coordinates (x right, y up, z forward)
    // to screen units and depth; `facing()` tests visibility; `world()` rotates a
    // normal to globe coordinates; `ellipseOf()` computes the projected 2×2 matrix
    // of a 3D ellipsoid.
    function view(p, cam) {
        const y0 = p.y != null ? p.y : FLOOR;
        const yaw = cam?.yaw || 0;
        const tilt = cam?.tilt ? clamp(TILT + cam.tilt, 0.14, 0.44) : TILT;
        const ct = cam?.tilt ? Math.sqrt(1 - tilt * tilt) : CT;
        const q = project(p.x, y0, p.z, cam), k = q.k * p.s;
        const fa = p.face + yaw;
        return { x: q.sx, y: q.sy, depth: q.depth, k, s: Math.sin(fa), c: Math.cos(fa), tilt, ct };
    }
    function at(v, x, y, z, out = [0, 0, 0]) {
        const wx = x * v.c + z * v.s, wz = -x * v.s + z * v.c;
        out[0] = v.x + wx * v.k;
        out[1] = v.y - (y * v.ct + wz * v.tilt) * 0.98 * v.k;
        out[2] = v.depth + (wz * v.ct - y * v.tilt) * v.k;
        return out;
    }
    const facing = (v, nx, ny, nz) => (-nx * v.s + nz * v.c) * v.ct + ny * v.tilt;
    const world = (v, nx, ny, nz) => [nx * v.c + nz * v.s, ny, -nx * v.s + nz * v.c];
    function offset(v, x, y, z, out = [0, 0]) {
        const wx = x * v.c + z * v.s, wz = -x * v.s + z * v.c;
        out[0] = wx * v.k;
        out[1] = -(y * v.ct + wz * v.tilt) * 0.98 * v.k;
        return out;
    }
    function ellipseOf(v, ax, ay, az) {
        const a = offset(v, ax[0], ax[1], ax[2], [0, 0]), b = offset(v, ay[0], ay[1], ay[2], [0, 0]), c = offset(v, az[0], az[1], az[2], [0, 0]);
        const m00 = a[0] * a[0] + b[0] * b[0] + c[0] * c[0], m01 = a[0] * a[1] + b[0] * b[1] + c[0] * c[1], m11 = a[1] * a[1] + b[1] * b[1] + c[1] * c[1];
        const sq = Math.sqrt(Math.max(0, m00 * m11 - m01 * m01)), t = Math.sqrt(m00 + m11 + 2 * sq) || 1;
        return [(m00 + sq) / t, m01 / t, m01 / t, (m11 + sq) / t];
    }

    // ---- The 12 living diorama scenes ---------------------------------------------------------
    // Every kind's dimensions in globe units (scaled gently by 1.15 to fill the dome richly).
    const KINDS = {
        // Houses & architecture
        cottage: { box: true, w: 0.34, d: 0.28, h: 0.28, roof: 0.17 },
        house: { box: true, w: 0.28, d: 0.24, h: 0.26, roof: 0.14 },
        church: { box: true, w: 0.28, d: 0.36, h: 0.32, roof: 0.15, spire: 0.38 },
        catbakery: { box: true, w: 0.42, d: 0.34, h: 0.34, roof: 0.22 },
        gingerhouse: { box: true, w: 0.4, d: 0.34, h: 0.3, roof: 0.22 },
        stall: { box: true, w: 0.22, d: 0.16, h: 0.18, roof: 0.08 },
        // Terrain & monumental centerpieces
        viaduct: { w: 1.05, h: 0.36, terrain: true },
        cliff: { w: 0.42, h: 0.34, terrain: true },
        mound: { w: 0.62, h: 0.2, terrain: true },
        bridge: { w: 0.32, h: 0.14 },
        dragonkeep: { w: 0.48, h: 0.68 },
        dragon: { w: 0.38, h: 0.28 },
        hoard: { w: 0.28, h: 0.1 },
        observatory: { w: 0.42, h: 0.78 },
        orrery: { w: 0.44, h: 0.34 },
        pagoda: { w: 0.44, h: 0.72 },
        onsenpool: { w: 0.48, h: 0.12, terrain: true },
        monkey: { w: 0.1, h: 0.11 },
        toro: { w: 0.09, h: 0.2 },
        plumtree: { w: 0.26, h: 0.38 },
        skylantern: { w: 0.06, h: 0.09 },
        galleon: { w: 0.48, h: 0.5 },
        lighthouse: { w: 0.2, h: 0.56 },
        whale: { w: 0.22, h: 0.16 },
        rocks: { w: 0.26, h: 0.11 },
        fairyoak: { w: 0.52, h: 0.78 },
        toadstool: { w: 0.15, h: 0.18 },
        acornlamp: { w: 0.08, h: 0.26 },
        moonrocket: { w: 0.28, h: 0.68 },
        spacecat: { w: 0.14, h: 0.22 },
        moonflag: { w: 0.12, h: 0.22 },
        planet: { w: 0.18, h: 0.14 },
        crater: { w: 0.26, h: 0.08 },
        carousel: { w: 0.56, h: 0.52 },
        balloon: { w: 0.22, h: 0.3 },
        windmill: { w: 0.2, h: 0.44 },
        // Classic & whimsical props
        fir: { w: 0.19, h: 0.4 },
        bigtree: { w: 0.5, h: 0.86 },
        snowman: { w: 0.13, h: 0.22 },
        catsnowman: { w: 0.15, h: 0.23 },
        lamp: { w: 0.05, h: 0.28 },
        fishlamp: { w: 0.09, h: 0.28 },
        fence: { w: 0.24, h: 0.07 },
        bench: { w: 0.16, h: 0.08 },
        skaters: { w: 0.14, h: 0.17 },
        presents: { w: 0.2, h: 0.1 },
        sledcat: { w: 0.15, h: 0.13 },
        deer: { w: 0.19, h: 0.2 },
        pond: { w: 0.5, h: 0, flat: true },
        train: { w: 0.24, h: 0.11 },
        expresstrain: { w: 0.34, h: 0.13 },
        candycane: { w: 0.07, h: 0.2 },
        gingerman: { w: 0.11, h: 0.15 },
        lolly: { w: 0.1, h: 0.22 },
    };
    for (const K of Object.values(KINDS)) for (const f of ['w', 'd', 'h', 'roof', 'spire']) if (K[f]) K[f] *= 1.12;

    const SCENES = {
        viaduct: [
            { kind: 'viaduct', a: 0, r: 0, yaw: 0 },
            { kind: 'cliff', a: -2.25, r: 0.62, yaw: 0.3, s: 0.96 },
            { kind: 'cliff', a: 2.25, r: 0.62, yaw: -0.4, s: 0.92, v: 1 },
            { kind: 'expresstrain', a: 0.2, r: 0.54, y: 0.28, orbit: 0.85, liveOrbit: 0.28, s: 0.98 },
            { kind: 'cottage', a: -0.22, r: 0.16, yaw: 0.35, s: 0.78 },
            { kind: 'fir', a: -1.1, r: 0.64, s: 0.86 },
            { kind: 'fir', a: 1.1, r: 0.64, s: 0.88 },
            { kind: 'fir', a: 2.85, r: 0.62, s: 0.82 },
            { kind: 'fir', a: -2.85, r: 0.62, s: 0.78 },
            { kind: 'lamp', a: 0.48, r: 0.32, s: 0.85 },
            { kind: 'deer', a: 0.85, r: 0.28, yaw: 1.4, s: 0.92 },
        ],
        dragon: [
            { kind: 'mound', a: 0, r: 0.06, s: 1.05 },
            { kind: 'dragonkeep', a: 0.15, r: 0.12, y: 0.12, yaw: 0.25 },
            { kind: 'dragon', a: -0.55, r: 0.36, y: 0.05, yaw: 0.85, s: 1.08 },
            { kind: 'hoard', a: -0.15, r: 0.42, yaw: 0.2 },
            { kind: 'rocks', a: 1.85, r: 0.56, yaw: 0.7 },
            { kind: 'rocks', a: -2.15, r: 0.58, yaw: -0.6, s: 0.9, v: 1 },
            { kind: 'fir', a: 1.15, r: 0.66, s: 0.9 },
            { kind: 'fir', a: -1.35, r: 0.66, s: 0.82 },
            { kind: 'fir', a: 2.75, r: 0.64, s: 0.78 },
            { kind: 'lamp', a: 0.55, r: 0.5, s: 0.88 },
        ],
        observatory: [
            { kind: 'mound', a: 0, r: 0, s: 0.95 },
            { kind: 'observatory', a: 0, r: 0.04, y: 0.1, yaw: 0.2 },
            { kind: 'orrery', a: 0, r: 0.04, y: 0.84, spin: 0.85, liveSpin: 0.38, s: 0.92 },
            { kind: 'fir', a: -1.1, r: 0.65, s: 0.95 },
            { kind: 'fir', a: 1.15, r: 0.66, s: 0.88 },
            { kind: 'fir', a: 2.6, r: 0.68, s: 0.8 },
            { kind: 'lamp', a: -0.45, r: 0.52, s: 0.9 },
            { kind: 'lamp', a: 0.58, r: 0.54, s: 0.85 },
            { kind: 'bench', a: -2.2, r: 0.58, yaw: -2.2 },
            { kind: 'rocks', a: 1.9, r: 0.58, s: 0.8, v: 1 },
        ],
        onsen: [
            { kind: 'onsenpool', a: 0.35, r: 0.22, yaw: 0.2 },
            { kind: 'pagoda', a: -2.35, r: 0.24, y: 0.08, yaw: 0.35, s: 0.96 },
            { kind: 'monkey', a: 0.2, r: 0.28, yaw: -0.2, s: 1.1 },
            { kind: 'monkey', a: 0.72, r: 0.34, yaw: -0.8, s: 0.95, v: 1 },
            { kind: 'plumtree', a: 1.65, r: 0.58, yaw: -0.4, s: 1.05 },
            { kind: 'plumtree', a: -1.15, r: 0.62, yaw: 0.5, s: 0.92 },
            { kind: 'toro', a: -0.45, r: 0.54, s: 1.05 },
            { kind: 'toro', a: 1.05, r: 0.56, s: 0.95 },
            { kind: 'bridge', a: -0.1, r: 0.58, yaw: 0.15, s: 0.85 },
            { kind: 'skylantern', a: 0.5, r: 0.38, y: 0.64, orbit: 0.4, liveOrbit: 0.18, hover: 0.04 },
            { kind: 'skylantern', a: 2.6, r: 0.32, y: 0.76, orbit: 0.32, liveOrbit: 0.14, hover: 0.035, v: 1 },
            { kind: 'skylantern', a: -1.5, r: 0.42, y: 0.56, orbit: 0.45, liveOrbit: 0.2, hover: 0.04 },
        ],
        ship: [
            { kind: 'galleon', a: 0.15, r: 0.2, yaw: 0.55, s: 1.02 },
            { kind: 'lighthouse', a: -2.05, r: 0.44, y: 0.06, yaw: 0.3, s: 0.92 },
            { kind: 'rocks', a: -2.05, r: 0.46, s: 1.15 },
            { kind: 'rocks', a: 2.15, r: 0.56, s: 0.95, yaw: 1.1 },
            { kind: 'rocks', a: 1.15, r: 0.62, s: 0.78, yaw: 2.2, v: 1 },
            { kind: 'whale', a: -0.75, r: 0.58, orbit: 0.42, liveOrbit: 0.16, s: 1.05 },
            { kind: 'fir', a: -2.45, r: 0.56, y: 0.05, s: 0.68 },
        ],
        hollow: [
            { kind: 'mound', a: 0, r: 0.04, s: 1.0 },
            { kind: 'fairyoak', a: 0, r: 0.05, y: 0.08, yaw: 0.15 },
            { kind: 'toadstool', a: 0.58, r: 0.48, yaw: 0.3, s: 1.15 },
            { kind: 'toadstool', a: -0.72, r: 0.52, yaw: -0.4, s: 0.92, v: 1 },
            { kind: 'toadstool', a: 2.35, r: 0.56, yaw: 1.1, s: 1.0 },
            { kind: 'toadstool', a: -2.1, r: 0.58, yaw: -1.2, s: 0.85, v: 1 },
            { kind: 'acornlamp', a: 0.08, r: 0.56, s: 1.0 },
            { kind: 'acornlamp', a: -1.4, r: 0.6, s: 0.95 },
            { kind: 'acornlamp', a: 1.55, r: 0.6, s: 0.95 },
            { kind: 'bridge', a: -0.35, r: 0.6, yaw: -0.35, s: 0.82 },
            { kind: 'deer', a: 3.1, r: 0.54, yaw: 2.4, s: 0.9 },
        ],
        moon: [
            { kind: 'moonrocket', a: -0.15, r: 0.14, yaw: 0.25 },
            { kind: 'spacecat', a: 0.55, r: 0.42, yaw: -0.35, s: 1.12 },
            { kind: 'moonflag', a: 0.88, r: 0.45, yaw: 0.2 },
            { kind: 'crater', a: -1.25, r: 0.48, yaw: 0.4, s: 1.1 },
            { kind: 'crater', a: 2.25, r: 0.5, yaw: -0.5, s: 0.95, v: 1 },
            { kind: 'crater', a: -2.55, r: 0.52, yaw: 1.2, s: 0.85 },
            { kind: 'rocks', a: 1.55, r: 0.58, s: 0.78, v: 1 },
            { kind: 'planet', a: 0.8, r: 0.42, y: 0.82, orbit: 0.55, liveOrbit: 0.26, hover: 0.03, s: 1.0 },
            { kind: 'planet', a: -2.1, r: 0.34, y: 0.94, orbit: 0.35, liveOrbit: 0.18, hover: 0.025, s: 0.72, v: 1 },
        ],
        market: [
            { kind: 'carousel', a: 0, r: 0.04, spin: 1, liveSpin: 0.22, s: 0.94 },
            { kind: 'stall', a: -1.25, r: 0.62, yaw: 1.9, s: 0.95 },
            { kind: 'stall', a: 1.2, r: 0.62, yaw: -1.9, s: 0.95, v: 1 },
            { kind: 'stall', a: 2.65, r: 0.62, yaw: -0.45, s: 0.9 },
            { kind: 'skaters', a: 0.2, r: 0.58, orbit: 0.52, s: 0.95 },
            { kind: 'lamp', a: -0.55, r: 0.68, s: 0.9 },
            { kind: 'lamp', a: 0.65, r: 0.68, s: 0.9 },
            { kind: 'fir', a: -2.25, r: 0.68, s: 0.82 },
            { kind: 'fir', a: 1.95, r: 0.68, s: 0.78 },
            { kind: 'balloon', a: -0.7, r: 0.32, y: 0.72, orbit: 0.28, liveOrbit: 0.12, hover: 0.045 },
        ],
        catbakery: [
            { kind: 'mound', a: 0, r: 0.12, s: 0.9 },
            { kind: 'catbakery', a: 0, r: 0.14, y: 0.06, yaw: -0.25 },
            { kind: 'catsnowman', a: 1.65, r: 0.52, yaw: 0.6, s: 1.08 },
            { kind: 'sledcat', a: 0.4, r: 0.62, orbit: 0.68, liveOrbit: 0.22, s: 1.12 },
            { kind: 'fishlamp', a: -0.7, r: 0.52, s: 1.0 },
            { kind: 'fishlamp', a: 0.82, r: 0.54, s: 0.95 },
            { kind: 'fir', a: -1.45, r: 0.66, s: 0.95 },
            { kind: 'fir', a: 2.55, r: 0.66, s: 0.86 },
            { kind: 'fir', a: -2.65, r: 0.66, s: 0.78 },
            { kind: 'bench', a: 2.05, r: 0.58, yaw: 2.05 },
        ],
        village: [
            { kind: 'mound', a: 2.9, r: 0.24, s: 0.98 },
            { kind: 'church', a: 2.95, r: 0.26, y: 0.12, yaw: -0.15, s: 0.92 },
            { kind: 'cottage', a: -1.25, r: 0.44, y: 0.04, yaw: 0.65, s: 0.82 },
            { kind: 'house', a: 1.35, r: 0.46, y: 0.04, yaw: -0.55, s: 0.88, v: 1 },
            { kind: 'pond', a: 0.1, r: 0.28 },
            { kind: 'skaters', a: 0.1, r: 0.28, spin: 1, liveSpin: 0.25, s: 1.1 },
            { kind: 'bridge', a: -0.4, r: 0.56, yaw: -0.45, s: 0.85 },
            { kind: 'fir', a: -2.15, r: 0.68, s: 0.9 },
            { kind: 'fir', a: 2.15, r: 0.68, s: 0.88 },
            { kind: 'lamp', a: 0.65, r: 0.52, s: 0.9 },
            { kind: 'snowman', a: -0.95, r: 0.6, yaw: 0.5, s: 0.9 },
        ],
        gingerbread: [
            { kind: 'gingerhouse', a: 0, r: 0.14, yaw: -0.22 },
            { kind: 'windmill', a: -1.55, r: 0.52, yaw: 0.5, spin: 1, liveSpin: 0.45, s: 0.95 },
            { kind: 'candycane', a: 0.7, r: 0.58 },
            { kind: 'candycane', a: -0.55, r: 0.6, yaw: 3.1 },
            { kind: 'gingerman', a: 1.85, r: 0.52, yaw: 2.1, s: 1.22 },
            { kind: 'gingerman', a: -2.2, r: 0.54, yaw: -1.9, v: 1, s: 1.2 },
            { kind: 'lolly', a: 2.85, r: 0.62, yaw: 2.85, s: 1.15 },
            { kind: 'lolly', a: -1.1, r: 0.66, s: 0.88, yaw: -1.1, v: 1 },
            { kind: 'fir', a: 1.35, r: 0.7, s: 0.72 },
        ],
        tree: [
            { kind: 'mound', a: 0, r: 0, s: 0.72 },
            { kind: 'bigtree', a: 0, r: 0, y: 0.06 },
            { kind: 'presents', a: 0.85, r: 0.34 },
            { kind: 'presents', a: -1.85, r: 0.36, s: 0.88, yaw: 0.6, v: 1 },
            { kind: 'presents', a: 2.45, r: 0.34, s: 0.78, yaw: -0.5 },
            { kind: 'train', a: 0, r: 0.64, orbit: 0.92, liveOrbit: 0.25 },
            { kind: 'snowman', a: -0.7, r: 0.68, s: 0.85, yaw: -0.7 },
            { kind: 'fir', a: 1.7, r: 0.76, s: 0.58 },
            { kind: 'fir', a: -2.7, r: 0.76, s: 0.55 },
        ],
    };

    const GROUND = {
        viaduct: 'gorge', dragon: 'crag', observatory: 'astral', onsen: 'onsen', ship: 'sea',
        hollow: 'moss', moon: 'lunar', market: 'ring', catbakery: 'paws', village: 'pond', gingerbread: 'candy', tree: 'track',
    };
    const SCENE_ORDER = ['viaduct', 'dragon', 'observatory', 'onsen', 'ship', 'hollow', 'moon', 'market', 'catbakery', 'village', 'gingerbread', 'tree'];
    const SCENE_NAMES = {
        viaduct: 'Alpine Viaduct Express',
        dragon: 'Sleepy Dragon’s Tower',
        observatory: 'Wizard’s Observatory',
        onsen: 'Winter Onsen Pagoda',
        ship: 'Stormy Glass Sea',
        hollow: 'Enchanted Fairy Hollow',
        moon: 'Victorian Moon Rocket',
        market: 'Grand Winter Market',
        catbakery: 'Storybook Cat Bakery',
        village: 'Hillside Alpine Village',
        gingerbread: 'Gingerbread Confection',
        tree: 'Christmas Eve Tree',
    };
    const SCENE_META = {
        viaduct: { plaque: 'ALPINE EXPRESS', flakes: 'mixed', tune: 'silent', uplight: [255, 200, 130], sky: { top: [14, 24, 52], bot: [36, 52, 92], aurora: true, stars: true }, tap: 'Choo-choo!' },
        dragon: { plaque: 'DRAGON’S KEEP', flakes: 'embers', tune: 'minuet', uplight: [255, 146, 72], sky: { top: [26, 16, 38], bot: [72, 34, 42], embers: true, stars: true }, tap: 'The dragon puffs sparks' },
        observatory: { plaque: 'OBSERVATORY', flakes: 'stardust', tune: 'waltz', uplight: [160, 186, 255], sky: { top: [10, 14, 44], bot: [34, 40, 88], stars: true, aurora: true }, tap: 'The brass orrery chimes' },
        onsen: { plaque: 'WINTER ONSEN', flakes: 'petals', tune: 'lantern', uplight: [255, 176, 128], sky: { top: [18, 22, 46], bot: [46, 54, 78], steam: true, lanterns: true }, tap: 'Lanterns drift upward' },
        ship: { plaque: 'STORMY SEA', flakes: 'mixed', tune: 'voyager', uplight: [120, 210, 225], sky: { top: [10, 24, 42], bot: [24, 58, 76], stars: true }, tap: 'A wave crests' },
        hollow: { plaque: 'FAIRY HOLLOW', flakes: 'fireflies', tune: 'minuet', uplight: [255, 216, 120], sky: { top: [14, 26, 36], bot: [34, 58, 56], stars: true }, tap: 'Fireflies scatter' },
        moon: { plaque: 'MOON ROCKET', flakes: 'stardust', tune: 'waltz', uplight: [184, 204, 255], sky: { top: [6, 8, 22], bot: [18, 24, 50], stars: true }, tap: 'Starlight pulse' },
        market: { plaque: 'WINTER MARKET', flakes: 'mixed', tune: 'deck', uplight: [255, 198, 120], sky: { top: [18, 22, 48], bot: [52, 42, 68], stars: true }, tap: 'The fairground sparkles' },
        catbakery: { plaque: 'CAT BAKERY', flakes: 'mixed', tune: 'jingle', uplight: [255, 194, 128], sky: { top: [20, 22, 48], bot: [56, 44, 70], stars: true }, tap: 'Warm biscuits baking' },
        village: { plaque: 'ALPINE VILLAGE', flakes: 'mixed', tune: 'silent', uplight: [255, 202, 134], sky: { top: [14, 22, 48], bot: [40, 52, 86], aurora: true, stars: true }, tap: 'Chimney smoke rings' },
        gingerbread: { plaque: 'GINGERBREAD', flakes: 'rainbow', tune: 'wish', uplight: [255, 188, 130], sky: { top: [28, 18, 44], bot: [68, 40, 62], stars: true }, tap: 'The peppermint mill spins' },
        tree: { plaque: 'CHRISTMAS EVE', flakes: 'mixed', tune: 'jingle', uplight: [255, 206, 126], sky: { top: [12, 20, 44], bot: [38, 46, 76], stars: true }, tap: 'The tree lights shimmer' },
    };
    const LEGACY_SCENES = {
        cottage: 'village', pond: 'village', catcottage: 'catbakery', lighthouse: 'ship',
        polar: 'onsen', penguins: 'onsen', cabin: 'viaduct', carousel: 'market',
    };
    const ADVENT = ['viaduct', 'market', 'village', 'gingerbread', 'catbakery'];
    const YEAR = ['viaduct', 'dragon', 'observatory', 'onsen', 'ship', 'hollow', 'moon', 'market', 'catbakery', 'village', 'gingerbread'];

    function sceneFor(choice, date) {
        if (SCENES[choice]) return choice;
        if (LEGACY_SCENES[choice]) return LEGACY_SCENES[choice];
        const m = date.getMonth(), d = date.getDate(), day = Math.floor(Date.UTC(date.getFullYear(), m, d) / 86400000);
        if (m === 11 && d >= 24 && d <= 26) return 'tree';
        if (m === 11 && d < 24) return ADVENT[(d - 1) % ADVENT.length];
        return YEAR[((day % YEAR.length) + YEAR.length) % YEAR.length];
    }
    const festive = date => date.getMonth() === 11 && (date.getDate() === 24 || date.getDate() === 25);
    const flakesFor = (choice, scene) => (choice && choice !== 'auto' ? choice : (SCENE_META[scene]?.flakes || 'mixed'));
    const tuneFor = (choice, scene, idx = 0) => {
        if (choice && choice !== 'auto' && TUNES[choice]) return choice;
        if (idx === 0 && SCENE_META[scene]?.tune && TUNES[SCENE_META[scene].tune]) return SCENE_META[scene].tune;
        return TUNE_ORDER[idx % TUNE_ORDER.length];
    };

    // Where each thing on the turntable is now, turned `theta`, in globe units.
    // `t` is the music-box motion clock; `liveT` is the gentle continuous ambient clock.
    function placed(scene, theta, t = 0, liveT = 0) {
        const out = [];
        (SCENES[scene] || SCENES[LEGACY_SCENES[scene]] || SCENES.viaduct).forEach((o, i) => {
            const K = KINDS[o.kind], s = o.s || 1;
            const orb = (o.orbit ? t * o.orbit * 0.35 : 0) + (o.liveOrbit ? liveT * o.liveOrbit * 0.35 : 0);
            const spn = (o.spin ? t * 0.5 * o.spin : 0) + (o.liveSpin ? liveT * 0.5 * o.liveSpin : 0);
            const a = o.a + theta + (o.r ? orb : 0);
            const rr = o.r * FLOOR_R, x = Math.sin(a) * rr, z = Math.cos(a) * rr;
            const bob = o.hover ? Math.sin((liveT + t) * 1.4 + i * 2.1) * o.hover : 0;
            const y0 = FLOOR + (o.y || 0) + bob;
            const moves = o.orbit || o.liveOrbit || o.spin || o.liveSpin;
            const face = (o.yaw || 0) + ((o.orbit || o.liveOrbit) && o.r ? a : theta + spn);
            const p = project(x, y0, z);
            out.push({
                kind: o.kind, i, v: o.v || 0, x, z, y: y0, s,
                w: K.w * s, top: y0 + K.h * s + (K.roof || 0) * s,
                r: Math.max(K.w, K.d || 0) * s * 0.5,
                depth: p.depth, face, flat: !!K.flat, box: !!K.box, terrain: !!K.terrain,
            });
        });
        return out;
    }

    // ---- The water, snow & scene magic particles ----------------------------------------------
    const DRAG = 2.4;
    const CORE = 0.42;

    function makeSim(n, o = {}) {
        const rand = o.rand || Math.random;
        const sim = {
            flakes: [],
            water: { slosh: [0, 0, 0], eddies: [], turb: 0, ph: [0, 1.7, 3.1, 4.4, 2.2, 5.3] },
            settleSeconds: o.settleSeconds || 60,
            kind: o.kind || 'mixed',
            t: 0, ground: 0, onThings: [], calmFor: 0,
        };
        for (let i = 0; i < n; i++) sim.flakes.push(newFlake(sim, rand, i));
        return sim;
    }
    function newFlake(sim, rand, i) {
        const k = sim.kind;
        let glitter = false, ptype = 'snow', hue = 0.14;
        if (k === 'glitter') { glitter = rand() < 0.86; hue = rand() < 0.5 ? 0.12 : 0.6; ptype = glitter ? 'glitter' : 'snow'; }
        else if (k === 'rainbow') { glitter = rand() < 0.86; hue = rand(); ptype = glitter ? 'glitter' : 'snow'; }
        else if (k === 'mixed') { glitter = rand() < 0.24; hue = rand() < 0.55 ? 0.12 : rand() < 0.8 ? 0.58 : 0.82; ptype = glitter ? 'glitter' : 'snow'; }
        else if (k === 'stardust') { glitter = rand() < 0.68; hue = rand() < 0.6 ? 0.13 : rand() < 0.85 ? 0.62 : 0.78; ptype = glitter ? (rand() < 0.28 ? 'moon' : 'star') : 'snow'; }
        else if (k === 'petals') { glitter = rand() < 0.34; hue = 0.92; ptype = glitter ? 'petal' : 'snow'; }
        else if (k === 'embers') { glitter = rand() < 0.36; hue = rand() < 0.65 ? 0.06 : 0.12; ptype = glitter ? 'ember' : 'snow'; }
        else if (k === 'fireflies') { glitter = rand() < 0.44; hue = rand() < 0.7 ? 0.16 : 0.34; ptype = glitter ? 'firefly' : 'snow'; }
        const size = glitter ? 0.55 + rand() * 0.65 : Math.pow(rand(), 1.8) * 1.55 + 0.45;
        const r = rand(), shape = glitter ? (r < 0.6 ? 3 : 4) : size > 1.25 && r < 0.45 ? 2 : r < 0.42 ? 1 : 0;
        const f = {
            x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size, glitter, ptype, shape,
            rot: rand() * TAU, rotV: (rand() - 0.5) * 3,
            tum: rand() * TAU, tumV: (2 + rand() * 6) * (rand() < 0.5 ? -1 : 1),
            hue, phase: rand() * TAU, spin: 3 + rand() * 9,
            state: 1, on: -1, age: 0,
            sinkK: (glitter ? 0.58 : 0.55 + 0.4 * size) * (0.75 + rand() * 0.5),
            i,
        };
        floorSpot(f, rand);
        sim.ground++;
        return f;
    }
    function floorSpot(f, rand) {
        const a = rand() * TAU, r = Math.sqrt(rand()) * FLOOR_R * 0.98;
        f.x = Math.sin(a) * r; f.z = Math.cos(a) * r; f.y = FLOOR; f.vx = f.vy = f.vz = 0;
    }
    function loose(sim, f, rand, low = 0) {
        if (f.state === 1) { if (f.on < 0) sim.ground--; else sim.onThings[f.on] = Math.max(0, (sim.onThings[f.on] || 0) - 1); }
        f.state = 0; f.on = -1; f.age = 0;
        for (let k = 0; k < 20; k++) {
            const x = (rand() * 2 - 1) * 0.9, z = (rand() * 2 - 1) * 0.9, y = FLOOR + 0.03 + (low ? rand() * low : rand() * (1 - FLOOR) * 0.95);
            if (x * x + y * y + z * z < WALL * WALL * 0.97) { f.x = x; f.y = y; f.z = z; break; }
        }
    }
    function settle(sim, f, on) {
        f.state = 1; f.on = on; f.vx = f.vy = f.vz = 0; f.th = sim.theta || 0;
        if (on < 0) { sim.ground++; f.y = FLOOR; } else sim.onThings[on] = (sim.onThings[on] || 0) + 1;
    }
    function scatter(sim, share, rand) {
        for (const f of sim.flakes) if (rand() < share) { loose(sim, f, rand); f.vx = (rand() - 0.5) * 0.1; f.vz = (rand() - 0.5) * 0.1; }
        sim.water.eddies.push({ c: [0.1, 0.1, 0], n: [0, 0, 1], w: 0.5, life: 6, age: 0 });
    }

    function shake(sim, dx, dy, strength, rand) {
        const s = clamp(strength, 0, 2.5);
        if (s < 0.02) return 0;
        const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = -dy / len;
        sim.water.slosh[0] += ux * s * 0.3; sim.water.slosh[1] += uy * s * 0.3 + s * 0.25; sim.water.slosh[2] += (rand() - 0.5) * s * 0.3;
        const eddies = 2 + Math.round(s * 2.5);
        for (let k = 0; k < eddies; k++) {
            const n = [(rand() - 0.5) * 0.7, (rand() - 0.5) * 0.7, rand() < 0.5 ? 1 : -1], nl = Math.hypot(...n);
            sim.water.eddies.push({ c: [(rand() - 0.5) * 1.1, FLOOR + 0.25 + rand() * 0.7, (rand() - 0.5) * 0.8], n: n.map(v => v / nl), w: (2.2 + rand() * 2.2) * Math.min(1.4, s), life: 3 + rand() * 4 + s, age: 0 });
        }
        if (sim.water.eddies.length > 14) sim.water.eddies.splice(0, sim.water.eddies.length - 14);
        sim.water.turb = Math.min(1.6, (sim.water.turb || 0) + s * 0.6);
        const lift = clamp(s * 0.75), up = 0.6 + 0.9 * s;
        let lifted = 0;
        for (const f of sim.flakes) {
            if (f.state !== 1) continue;
            if (rand() > (f.on >= 0 ? Math.min(1, lift * 1.8) : lift)) continue;
            const from = { x: f.x, z: f.z, on: f.on };
            const mixed = rand() < clamp((s - 0.4) * 0.8);
            loose(sim, f, rand, mixed ? 0 : 0.25);
            if (from.on < 0 && !mixed) { f.x = from.x; f.z = from.z; }
            const k = mixed ? 0.35 : 1;
            f.vx = ux * s * 0.3 * k + (rand() - 0.5) * s * 1.1 * k; f.vy = up * (0.3 + rand()) * k; f.vz = (rand() - 0.5) * s * 1.0 * k;
            lifted++;
        }
        sim.calmFor = 0;
        return lifted;
    }

    // Swirl the water into a hypnotic vertical vortex (circular drag gesture).
    function swirl(sim, dir, strength, rand) {
        const s = clamp(strength, 0, 1.8);
        if (s < 0.02) return 0;
        sim.water.eddies.push({ c: [0, 0.12, 0], n: [0, dir >= 0 ? 1 : -1, 0], w: (2.6 + s * 2.2), life: 4.5 + s * 2, age: 0 });
        if (sim.water.eddies.length > 14) sim.water.eddies.splice(0, sim.water.eddies.length - 14);
        sim.water.turb = Math.min(1.6, (sim.water.turb || 0) + s * 0.35);
        let lifted = 0;
        for (const f of sim.flakes) {
            if (f.state === 1 && rand() < clamp(s * 0.42)) {
                loose(sim, f, rand, 0.2);
                f.vy = 0.45 + rand() * 0.6 * s;
                lifted++;
            }
        }
        sim.calmFor = 0;
        return lifted;
    }

    const TK = 2.7;
    function waterAt(sim, x, y, z, out) {
        const w = sim.water;
        let vx = w.slosh[0], vy = w.slosh[1], vz = w.slosh[2];
        if (w.turb > 0.004) {
            const p = w.ph, T = w.turb * 0.2, kx = TK * x, ky = TK * y, kz = TK * z;
            const s1 = Math.sin(ky + p[0]), c1 = Math.cos(ky + p[0]), s2 = Math.sin(kz + p[1]), c2 = Math.cos(kz + p[1]), s3 = Math.sin(kz + p[2]), c3 = Math.cos(kz + p[2]);
            const s4 = Math.sin(kx + p[3]), c4 = Math.cos(kx + p[3]), s5 = Math.sin(kx + p[4]), c5 = Math.cos(kx + p[4]), s6 = Math.sin(ky + p[5]), c6 = Math.cos(ky + p[5]);
            vx += T * (s5 * c6 - c3 * s4); vy += T * (s1 * c2 - c5 * s6); vz += T * (s3 * c4 - c1 * s2);
        }
        for (const e of w.eddies) {
            const px = x - e.c[0], py = y - e.c[1], pz = z - e.c[2], d2 = px * px + py * py + pz * pz;
            const k = e.w * Math.exp(-d2 / (CORE * CORE)) * Math.exp(-e.age / e.life * 1.6);
            vx += k * (e.n[1] * pz - e.n[2] * py); vy += k * (e.n[2] * px - e.n[0] * pz); vz += k * (e.n[0] * py - e.n[1] * px);
        }
        out[0] = vx; out[1] = vy; out[2] = vz;
        return out;
    }
    function stir(sim) {
        const w = sim.water;
        let e = Math.hypot(...w.slosh) + (w.turb || 0) * 0.4;
        for (const d of w.eddies) e += Math.abs(d.w) * Math.exp(-d.age / d.life * 1.6) * 0.3;
        return e;
    }

    const _v = [0, 0, 0];
    function step(sim, dt, things = []) {
        if (dt <= 0) return count(sim);
        sim.t += dt;
        const w = sim.water, decay = Math.exp(-dt / 0.55);
        w.slosh[0] *= decay; w.slosh[1] *= decay; w.slosh[2] *= decay;
        for (const e of w.eddies) e.age += dt;
        w.eddies = w.eddies.filter(e => e.age < e.life * 2);
        w.turb = (w.turb || 0) * Math.exp(-dt / clamp(sim.settleSeconds * 0.2, 3, 20));
        if (w.turb < 0.004) w.turb = 0;
        for (let i = 0; i < 6; i++) w.ph[i] += dt * (0.35 + 0.09 * i) * (i % 2 ? -1 : 1) * (0.6 + w.turb);
        const sink = (1 - FLOOR) * 0.85 / (sim.settleSeconds * 0.5), kd = 1 - Math.exp(-DRAG * dt);
        let looseCount = 0;
        for (const f of sim.flakes) {
            if (f.state === 1) continue;
            f.age += dt;
            waterAt(sim, f.x, f.y, f.z, _v);
            const late = 1 + Math.max(0, f.age / sim.settleSeconds - 0.9) * 3;
            let vt = sink * f.sinkK * late;
            if (f.glitter) {
                const fl = Math.sin(sim.t * f.spin * 0.3 + f.phase);
                _v[0] += fl * 0.035; _v[2] += Math.cos(sim.t * f.spin * 0.21 + f.phase) * 0.035;
                vt *= 0.8 + 0.4 * Math.abs(fl);
            }
            f.vx += (_v[0] - f.vx) * kd; f.vy += (_v[1] - vt - f.vy) * kd; f.vz += (_v[2] - f.vz) * kd;
            f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
            const sp = Math.abs(f.vx) + Math.abs(f.vy) + Math.abs(f.vz);
            f.rot += dt * f.rotV * (0.3 + sp * 2); f.tum += dt * f.tumV * (0.25 + sp * 2.5);
            const d = Math.hypot(f.x, f.y, f.z);
            if (d > WALL) {
                const k = WALL / d * 0.99; f.x *= k; f.y *= k; f.z *= k;
                const nx = f.x / WALL, ny = f.y / WALL, nz = f.z / WALL, vn = f.vx * nx + f.vy * ny + f.vz * nz;
                if (vn > 0) { f.vx -= vn * nx * 1.6; f.vy -= vn * ny * 1.6; f.vz -= vn * nz * 1.6; }
                f.vx *= 0.9; f.vy *= 0.9; f.vz *= 0.9;
            }
            let landed = false;
            if (f.vy <= 0) for (const th of things) {
                if (th.flat || th.terrain || f.y > th.top || f.y < th.top - 0.065) continue;
                const hx = f.x - th.x, hz = f.z - th.z;
                if (hx * hx + hz * hz < th.r * th.r * 0.72) { settle(sim, f, th.i); f.y = th.top; landed = true; break; }
            }
            if (!landed && f.y <= FLOOR) {
                const rr = Math.hypot(f.x, f.z);
                if (rr > FLOOR_R) { f.x *= FLOOR_R / rr; f.z *= FLOOR_R / rr; }
                settle(sim, f, -1);
                landed = true;
            }
            if (!landed) looseCount++;
        }
        if (looseCount === 0 && stir(sim) < 0.02) sim.calmFor += dt; else sim.calmFor = 0;
        return looseCount;
    }
    function count(sim) { let n = 0; for (const f of sim.flakes) if (f.state === 0) n++; return n; }

    function resize(sim, n, rand) {
        while (sim.flakes.length < n) sim.flakes.push(newFlake(sim, rand, sim.flakes.length));
        if (sim.flakes.length > n) {
            sim.flakes.sort((a, b) => b.state - a.state);
            const gone = sim.flakes.splice(0, sim.flakes.length - n);
            for (const f of gone) if (f.state === 1) { if (f.on < 0) sim.ground--; else sim.onThings[f.on] = Math.max(0, (sim.onThings[f.on] || 0) - 1); }
            sim.flakes.forEach((f, i) => { f.i = i; });
        }
    }
    function cover(sim, things) {
        const n = Math.max(1, sim.flakes.length);
        const out = { ground: clamp(sim.ground / n), on: [] };
        for (const th of things) out.on[th.i] = clamp((sim.onThings[th.i] || 0) / Math.max(4, n * th.r * th.r * 0.9));
        return out;
    }

    // ---- Trapped crown air bubble physics -----------------------------------------------------
    // Floats at the inner crown of the dome; sloshes opposite acceleration and splits
    // briefly into tiny satellite beads on a strong shake before smoothly coalescing.
    function makeBubble() { return { x: 0, vx: 0, r: 0.088, sats: [] }; }
    function bubbleKick(b, ax, strength, rand = Math.random) {
        b.vx = clamp(b.vx - ax * 1.4, -2.6, 2.6);
        if (strength > 0.55 && b.sats.length < 3) {
            const n = Math.min(3 - b.sats.length, 1 + (strength > 1 ? 1 : 0));
            for (let i = 0; i < n; i++) {
                b.sats.push({ x: b.x + (rand() - 0.5) * 0.14, vx: b.vx * 0.7 + (rand() - 0.5) * 0.9, r: 0.022 + rand() * 0.02, age: 0, life: 1.4 + rand() * 1.4 });
            }
        }
    }
    function bubbleStep(b, dt, tilt = 0) {
        if (dt <= 0) return b;
        const target = clamp(-tilt * 1.15, -0.32, 0.32);
        b.vx += ((target - b.x) * 14 - b.vx * 3.8) * dt;
        b.x = clamp(b.x + b.vx * dt, -0.42, 0.42);
        if (Math.abs(b.x - target) < 0.001 && Math.abs(b.vx) < 0.002) { b.x = target; b.vx = 0; }
        for (const s of b.sats) {
            s.age += dt;
            s.vx += ((b.x - s.x) * 9 - s.vx * 3.2) * dt;
            s.x = clamp(s.x + s.vx * dt, -0.46, 0.46);
        }
        b.sats = b.sats.filter(s => s.age < s.life && Math.abs(s.x - b.x) > 0.015 || s.age < 0.35);
        return b;
    }

    // ---- The turntable and the music box ------------------------------------------------------
    const OMEGA = 0.55;
    function musicBox() { return { wind: 0, omega: 0, theta: 0, beat: 0, tempo: 0, note: -1, played: 0 }; }
    function wind(m) { m.wind = 1; if (m.tempo < 0.05) { m.beat = 0; m.note = -1; } return m; }
    function musicStep(m, dt, o = {}) {
        const seconds = o.seconds || 40, turning = o.turning || 'music';
        m.wind = Math.max(0, m.wind - dt / seconds);
        const playing = m.wind > 0;
        let target = playing ? OMEGA * (0.25 + 0.75 * Math.sqrt(m.wind)) : turning === 'always' ? OMEGA * 0.22 : 0;
        if (turning === 'never') target = 0;
        m.omega += (target - m.omega) * (1 - Math.exp(-dt / 0.9));
        if (Math.abs(m.omega) < 1e-4 && target === 0) m.omega = 0;
        m.theta = (m.theta + m.omega * dt) % (TAU * 1000);
        m.tempo = playing ? 0.45 + 0.55 * Math.sqrt(m.wind) : Math.max(0, m.tempo - dt * 1.5);
        return m;
    }
    function notesDue(m, dt, tune) {
        const T = TUNES[tune] || TUNES.silent, out = [];
        if (m.tempo <= 0.01) return out;
        m.beat += dt * m.tempo * T.bpm / 60;
        const total = T.length || (T.length = T.notes.reduce((s, n) => s + n[1], 0));
        if (m.beat >= total) { m.beat -= total; m.note = -1; }
        let atBeat = 0;
        for (let i = 0; i < T.notes.length; i++) {
            if (atBeat > m.beat) break;
            if (i > m.note) { m.note = i; if (T.notes[i][0] > 0) { out.push({ midi: T.notes[i][0], beats: T.notes[i][1] }); m.played++; } }
            atBeat += T.notes[i][1];
        }
        return out;
    }
    // Melodies in the public domain + four original music-box compositions, as [midi, beats].
    const G3 = 55, A3 = 57, B3 = 59, C4 = 60, D4 = 62, Ds4 = 63, E4 = 64, F4 = 65, Fs4 = 66, G4 = 67, Gs4 = 68, A4 = 69, Bb4 = 70, B4 = 71, C5 = 72, D5 = 74, E5 = 76, F5 = 77, G5 = 79, A5 = 81;
    const TUNES = {
        silent: { name: 'Silent Night', bpm: 150, notes: [
            [G4, 3], [A4, 1], [G4, 2], [E4, 6], [G4, 3], [A4, 1], [G4, 2], [E4, 6], [D5, 4], [D5, 2], [B4, 6], [C5, 4], [C5, 2], [G4, 6],
            [A4, 4], [A4, 2], [C5, 3], [B4, 1], [A4, 2], [G4, 3], [A4, 1], [G4, 2], [E4, 6], [A4, 4], [A4, 2], [C5, 3], [B4, 1], [A4, 2], [G4, 3], [A4, 1], [G4, 2], [E4, 6],
            [D5, 4], [D5, 2], [F5, 3], [D5, 1], [B4, 2], [C5, 6], [E5, 6], [C5, 3], [G4, 1], [E4, 2], [G4, 3], [F4, 1], [D4, 2], [C4, 9], [0, 3]] },
        jingle: { name: 'Jingle Bells', bpm: 116, notes: [
            [E4, 1], [E4, 1], [E4, 2], [E4, 1], [E4, 1], [E4, 2], [E4, 1], [G4, 1], [C4, 1.5], [D4, 0.5], [E4, 4], [F4, 1], [F4, 1], [F4, 1.5], [F4, 0.5],
            [F4, 1], [E4, 1], [E4, 1], [E4, 0.5], [E4, 0.5], [E4, 1], [D4, 1], [D4, 1], [E4, 1], [D4, 2], [G4, 2],
            [E4, 1], [E4, 1], [E4, 2], [E4, 1], [E4, 1], [E4, 2], [E4, 1], [G4, 1], [C4, 1.5], [D4, 0.5], [E4, 4], [F4, 1], [F4, 1], [F4, 1.5], [F4, 0.5],
            [F4, 1], [E4, 1], [E4, 1], [E4, 0.5], [E4, 0.5], [G4, 1], [G4, 1], [F4, 1], [D4, 1], [C4, 3], [0, 1]] },
        deck: { name: 'Deck the Halls', bpm: 120, notes: [
            [G4, 1.5], [F4, 0.5], [E4, 1], [D4, 1], [C4, 1], [D4, 1], [E4, 1], [C4, 1], [D4, 0.5], [E4, 0.5], [F4, 0.5], [D4, 0.5], [E4, 1.5], [D4, 0.5], [C4, 1], [B3, 1], [C4, 2],
            [G4, 1.5], [F4, 0.5], [E4, 1], [D4, 1], [C4, 1], [D4, 1], [E4, 1], [C4, 1], [D4, 0.5], [E4, 0.5], [F4, 0.5], [D4, 0.5], [E4, 1.5], [D4, 0.5], [C4, 1], [B3, 1], [C4, 2],
            [D4, 1.5], [E4, 0.5], [F4, 1], [D4, 1], [E4, 1.5], [F4, 0.5], [G4, 1], [D4, 1], [E4, 0.5], [Fs4, 0.5], [G4, 1], [A4, 0.5], [B4, 0.5], [C5, 1], [B4, 1], [A4, 1], [G4, 2],
            [G4, 1.5], [F4, 0.5], [E4, 1], [D4, 1], [C4, 1], [D4, 1], [E4, 1], [C4, 1], [A4, 0.5], [A4, 0.5], [A4, 0.5], [A4, 0.5], [G4, 1.5], [F4, 0.5], [E4, 1], [D4, 1], [C4, 2], [0, 2]] },
        wish: { name: 'We Wish You a Merry Christmas', bpm: 132, notes: [
            [D4, 1], [G4, 1], [G4, 0.5], [A4, 0.5], [G4, 0.5], [Fs4, 0.5], [E4, 1], [E4, 1], [E4, 1], [A4, 1], [A4, 0.5], [B4, 0.5], [A4, 0.5], [G4, 0.5], [Fs4, 1], [D4, 1], [D4, 1],
            [B4, 1], [B4, 0.5], [C5, 0.5], [B4, 0.5], [A4, 0.5], [G4, 1], [E4, 1], [D4, 0.5], [D4, 0.5], [E4, 1], [A4, 1], [Fs4, 1], [G4, 2], [0, 1]] },
        waltz: { name: 'Starlight Waltz', bpm: 126, notes: [
            [E4, 1], [G4, 1], [C5, 1], [E5, 2], [D5, 1], [C5, 1], [B4, 1], [G4, 1], [A4, 2], [G4, 1],
            [F4, 1], [A4, 1], [D5, 1], [F5, 2], [E5, 1], [D5, 1], [C5, 1], [B4, 1], [G4, 2], [0, 1],
            [E4, 1], [G4, 1], [C5, 1], [G5, 2], [F5, 1], [E5, 1], [D5, 1], [C5, 1], [A4, 2], [C5, 1],
            [B4, 1], [D5, 1], [G5, 1], [E5, 2], [D5, 1], [C5, 3], [0, 1]] },
        lantern: { name: 'Lantern Lullaby', bpm: 108, notes: [
            [D4, 1.5], [E4, 0.5], [G4, 1], [A4, 1], [B4, 2], [A4, 1], [G4, 1], [E4, 2], [D4, 2],
            [G4, 1.5], [A4, 0.5], [B4, 1], [D5, 1], [E5, 2], [D5, 1], [B4, 1], [A4, 3], [0, 1],
            [E5, 1.5], [D5, 0.5], [B4, 1], [A4, 1], [G4, 2], [A4, 1], [B4, 1], [A4, 2], [G4, 1], [E4, 1],
            [D4, 1.5], [E4, 0.5], [G4, 1], [A4, 1], [G4, 2], [E4, 1], [D4, 3], [0, 1]] },
        voyager: { name: 'Voyager’s Chime', bpm: 138, notes: [
            [A3, 1], [C4, 1], [E4, 1], [A4, 2], [G4, 1], [E4, 1], [D4, 1], [C4, 1], [E4, 2], [0, 1],
            [G3, 1], [B3, 1], [D4, 1], [G4, 2], [F4, 1], [E4, 1], [D4, 1], [C4, 1], [B3, 2], [0, 1],
            [A3, 1], [C4, 1], [E4, 1], [C5, 2], [B4, 1], [A4, 1], [G4, 1], [E4, 1], [F4, 2], [E4, 1],
            [D4, 1], [E4, 1], [G4, 1], [E4, 2], [C4, 1], [A3, 3], [0, 1]] },
        minuet: { name: 'Clockwork Minuet', bpm: 128, notes: [
            [G4, 1], [C5, 0.5], [D5, 0.5], [E5, 0.5], [F5, 0.5], [G5, 1], [C5, 1], [C5, 1], [A5, 1], [F5, 0.5], [G5, 0.5], [A5, 0.5], [G5, 0.5], [F5, 1], [E5, 1], [D5, 1],
            [E5, 1], [D5, 0.5], [C5, 0.5], [B4, 0.5], [A4, 0.5], [G4, 1], [A4, 1], [B4, 1], [C5, 1], [D5, 1], [B4, 1], [G4, 2], [0, 1],
            [D5, 1], [E5, 0.5], [F5, 0.5], [G5, 1], [E5, 1], [C5, 1], [A4, 1], [D5, 1], [B4, 1], [G4, 1], [C5, 2], [0, 1]] },
    };
    const TUNE_ORDER = ['silent', 'jingle', 'deck', 'wish', 'waltz', 'lantern', 'voyager', 'minuet'];
    const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);

    // ---- The nine named cats ------------------------------------------------------------------
    // Each cat has its coat, eye colour, fluffiness, build, and gentle personality weights.
    const CATS = {
        moofy: { name: 'Moofy', coat: 'black-fluffy', eyes: '#c6d64a', fluff: 1, size: 1.08, grin: true, peekK: 1.8, mischiefK: 1.1, sleepK: 0.9, posePref: 'sit' },
        butters: { name: 'Butters', coat: 'buff-tabby', eyes: '#d8a43c', fluff: 0.25, size: 1.05, peekK: 1.0, mischiefK: 0.9, sleepK: 1.1, posePref: 'loaf' },
        waffles: { name: 'Waffles', coat: 'holstein', eyes: '#8cc06a', fluff: 0.1, size: 0.98, peekK: 1.1, mischiefK: 0.95, sleepK: 1.0, posePref: 'sit' },
        ras: { name: 'Ras The Destroyer', coat: 'tuxedo', eyes: '#e0c040', fluff: 0.05, size: 1.0, peekK: 1.3, mischiefK: 1.65, sleepK: 0.7, posePref: 'sit' },
        ibbie: { name: 'Ibbie', coat: 'grey-tabby', eyes: '#9cc27a', fluff: 0.1, size: 0.94, peekK: 0.7, mischiefK: 0.65, sleepK: 1.8, posePref: 'curl' },
        maus: { name: 'Maus', coat: 'tortie', eyes: '#e8b030', fluff: 0.12, size: 0.93, peekK: 1.4, mischiefK: 1.35, sleepK: 0.85, posePref: 'sit' },
        turkey: { name: 'Turkey', coat: 'grey-mottled', eyes: '#c8b050', fluff: 0.2, size: 1.1, peekK: 0.85, mischiefK: 0.75, sleepK: 1.45, posePref: 'loaf' },
        harry: { name: 'Harry', coat: 'orange-white', eyes: '#d8b440', fluff: 0.15, size: 1.0, peekK: 1.25, mischiefK: 1.2, sleepK: 0.95, posePref: 'sit' },
        kittytoes: { name: 'Kitty Toes', coat: 'blue-persian', eyes: '#e08a2c', fluff: 1.3, size: 1.02, flat: true, peekK: 1.0, mischiefK: 0.75, sleepK: 1.25, posePref: 'loaf' },
    };
    const CAT_ORDER = Object.keys(CATS);
    function catFor(choice, date) {
        if (choice === 'none') return null;
        if (CATS[choice]) return choice;
        const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
        return CAT_ORDER[((day * 7 + 3) % CAT_ORDER.length + CAT_ORDER.length) % CAT_ORDER.length];
    }

    // Cat states: sit, watch, groom, blink, sleep, tap, bat, purr, and peek (slips
    // behind the glass so its giant magnified face peers refracted through the water!).
    function makeCat(pose = 'sit') {
        return {
            state: 'sit', pose, t: 0, dur: 3, blink: 2, eyes: 1, paw: 0, head: 0, headTo: 0,
            look: 0, tail: 0, sleep: 0, purr: 0, ear: 0, peek: 0, peekLook: 0, hit: false,
        };
    }
    const CAT_STATES = ['sit', 'watch', 'groom', 'blink', 'sleep', 'tap', 'bat', 'purr', 'peek'];

    function triggerPeek(c, dur = 6.5) {
        c.state = 'peek'; c.t = 0; c.dur = dur; c.paw = 0; c.hit = false;
        return c;
    }

    function catStep(c, dt, ctx) {
        const rand = ctx.rand || Math.random, ev = [];
        const prof = ctx.profile || {};
        const mScale = prof.mischiefK || 1, sScale = prof.sleepK || 1, pScale = prof.peekK || 1;
        c.t += dt;
        c.blink -= dt;
        c.tail += dt * (c.state === 'watch' ? 2.6 : c.state === 'sleep' ? 0.35 : c.state === 'peek' ? 1.8 : 1);
        const go = (state, dur) => { c.state = state; c.t = 0; c.dur = dur; c.hit = false; };

        // Moving snow catches the eye (unless peeking or deeply asleep).
        if ((ctx.swirl || 0) > 0.35 && (c.state === 'sit' || c.state === 'groom' || (c.state === 'sleep' && rand() < dt * 0.5))) {
            go('watch', 4 + rand() * 6);
            if (!ctx.poseLock || ctx.poseLock === 'auto') c.pose = 'sit';
        }

        if (c.state === 'tap' || c.state === 'bat') {
            if (!ctx.poseLock || ctx.poseLock === 'auto') c.pose = 'sit';
            const T = c.state === 'bat' ? 1.6 : 1.1, u = c.t / T, contact = c.state === 'bat' ? 0.5 : 0.55;
            c.paw = u < contact ? smooth(0, contact, u) : u < contact + 0.12 ? 1 : 1 - smooth(contact + 0.12, 1, u);
            if (!c.hit && u >= contact) { c.hit = true; ev.push(c.state); }
            if (c.t >= T) { go('watch', 2 + rand() * 3); c.paw = 0; }
        } else if (c.state === 'peek') {
            c.paw = 0;
            c.peekLook = Math.sin(c.t * 1.15) * 0.45;
            if (c.t >= c.dur) { go('sit', 3 + rand() * 4); }
        } else if (c.t >= c.dur) {
            const m = clamp((ctx.mischief ?? 0.5) * mScale, 0, 1.4), moving = (ctx.swirl || 0) > 0.15;
            if (ctx.byCat && ctx.calmFor > (ctx.every || 120) && c.state !== 'sleep') {
                go('bat', 1.6);
            } else {
                const w = {
                    sit: 1.0,
                    watch: moving ? 3.0 : 0.35,
                    groom: moving ? 0.2 : 0.8,
                    blink: 0.7,
                    sleep: (moving ? 0 : 0.5 + (c.state === 'sleep' ? 2.0 : 0)) * sScale,
                    tap: (moving ? 0.6 : 0.25) * m * 2,
                    bat: moving ? 0 : 0.05 * m,
                    peek: (moving ? 0.42 : 0.14) * clamp(ctx.mischief ?? 0.5, 0.1, 1) * pScale,
                };
                let r = rand() * Object.values(w).reduce((a, b) => a + b, 0), next = 'sit';
                for (const [k, v] of Object.entries(w)) { r -= v; if (r <= 0) { next = k; break; } }
                const dur = {
                    sit: 3 + rand() * 5, watch: 3 + rand() * 6, groom: 4 + rand() * 4, blink: 1.6,
                    sleep: 15 + rand() * 30, tap: 1.1, bat: 1.6, peek: 5.5 + rand() * 3.5,
                }[next];
                go(next, dur);
                if (!ctx.poseLock || ctx.poseLock === 'auto') {
                    if (next === 'sleep') c.pose = rand() < 0.65 ? 'curl' : 'loaf';
                    else if (next === 'sit' || next === 'blink') c.pose = rand() < 0.48 ? 'loaf' : 'sit';
                    else if (next === 'watch' || next === 'tap' || next === 'bat') c.pose = 'sit';
                }
            }
        }
        if (ctx.poseLock && ctx.poseLock !== 'auto' && c.state !== 'tap' && c.state !== 'bat') c.pose = ctx.poseLock;
        if (c.state === 'purr' && c.t >= c.dur) go('sit', 2 + rand() * 3);

        // Eyes: open, wide saucers while watching snow or peeking, shut asleep or slow blinking.
        const shut = c.state === 'sleep' || c.state === 'purr' || (c.state === 'blink' && c.t > 0.2 && c.t < 1.2) || c.blink < 0;
        if (c.blink < -0.14) c.blink = 2 + rand() * 4;
        const targetEyes = shut ? 0 : (c.state === 'watch' || c.state === 'peek') ? 1.25 : 1;
        c.eyes += (targetEyes - c.eyes) * (1 - Math.exp(-dt / 0.07));
        c.sleep += ((c.state === 'sleep' ? 1 : 0) - c.sleep) * (1 - Math.exp(-dt / 1.1));
        c.purr += ((c.state === 'purr' ? 1 : 0) - c.purr) * (1 - Math.exp(-dt / 0.4));
        // Smooth peek transition: rise behind the glass, linger, then duck back down.
        let peekTarget = 0;
        if (c.state === 'peek') {
            const fadeIn = smooth(0, 1.1, c.t);
            const fadeOut = 1 - smooth(c.dur - 1.1, c.dur, c.t);
            peekTarget = Math.min(fadeIn, fadeOut);
        }
        c.peek += (peekTarget - c.peek) * (1 - Math.exp(-dt / 0.22));
        if (c.peek < 0.002 && c.state !== 'peek') c.peek = 0;

        if (c.state === 'sit' && c.t < dt + 1e-9) c.look = (rand() - 0.5) * 0.8;
        const want = c.state === 'watch' || c.state === 'tap' || c.state === 'bat' ? (ctx.headTo ?? 0.6)
            : c.state === 'blink' || c.state === 'purr' ? -0.05
            : c.state === 'sleep' ? 0.1
            : c.state === 'groom' ? 0.35
            : c.look;
        c.head += (want - c.head) * (1 - Math.exp(-dt / 0.35));
        c.ear = Math.max(0, c.ear - dt * 3);
        if (rand() < dt * 0.08) c.ear = 1;
        return ev;
    }

    const earAt = (e, s, puff, earH) => [[e * 0.145 * puff, 0.03], [e * 0.115 * puff + s * 0.018, earH], [e * 0.025, 0.115]];
    function area(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a; }

    function tailLine(s, puff, sway, lift, n = 28) {
        const A = [[-s * 0.3, 0.15], [-s * 0.43, 0.11], [-s * 0.43, -0.02], [-s * 0.25, -0.036]];
        const B = [[-s * 0.25, -0.036], [-s * 0.1, -0.046], [s * (0.05 + sway * 0.5), -0.048], [s * (0.14 + sway), -0.014 + lift]];
        const bez = (P, u, i) => { const v = 1 - u; return v * v * v * P[0][i] + 3 * v * v * u * P[1][i] + 3 * v * u * u * P[2][i] + u * u * u * P[3][i]; };
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const u = i / n, P = u < 0.5 ? A : B, w = u < 0.5 ? u * 2 : (u - 0.5) * 2;
            pts.push([bez(P, w, 0), bez(P, w, 1), (0.05 - 0.021 * u - 0.012 * u * u * u) * puff]);
        }
        return { pts, front: Math.round(n * 0.2) };
    }
    function pet(c) { c.state = 'purr'; c.t = 0; c.dur = 3.5; c.paw = 0; return c; }

    // ---- Pacing at rest -----------------------------------------------------------------------
    function restWait(o) {
        if (o.busy) return 0;
        if (o.ambient || o.cat === 'awake') return 1000 / 14;
        if (o.cat === 'asleep') return 250;
        return 1500;
    }

    // ---- Closer hero layout -------------------------------------------------------------------
    // Brings the globe closer as the unmistakable hero, tightens the empty wood
    // expanse below it, scales the cat naturally beside it, and places the candle,
    // little tree, and cozy steaming cocoa mug cleanly without overlap.
    function layout(W, H, o = {}) {
        const ins = o.insets || {}, top = ins.top || 0, bottom = H - (ins.bottom || 0), left = ins.left || 0, right = W - (ins.right || 0);
        const w = right - left, h = bottom - top, portrait = h > w * 1.15, u = Math.max(0.5, Math.min(w, h) / 800);
        const back = top + h * (portrait ? 0.62 : 0.65);
        const foot = top + h * (portrait ? 0.80 : 0.86);
        let R = Math.min(w * (portrait ? 0.36 : 0.225), h * (portrait ? 0.26 : 0.285)) * (o.size || 1);
        R = Math.min(R, (foot - top - 12 * u) / 2.32, w * 0.46);
        const shift = o.cat ? (o.catSide === 'left' ? 1 : -1) * Math.max(0, Math.min(w * 0.055, R * 0.42, w / 2 - R - 4 * u)) : 0;
        const cx = left + w / 2 + shift, cy = foot - R * 0.5 - R * 0.8;
        const base = { x: cx, y: foot, w: R * 1.58, h: R * 0.5, top: foot - R * 0.5 };

        // The cat: cozy natural proportion beside the globe (~1.32R tall, never dwarfing the dome).
        let catH = R * 1.32;
        const side = o.catSide === 'left' ? -1 : 1, catRoom = side > 0 ? right - (cx + R * 1.02) : (cx - R * 1.02) - left;
        const catW = ch => ch * 0.62;
        if (catW(catH) > catRoom * 0.94) catH = Math.max(R * 0.9, catRoom * 0.94 / 0.62);
        const cat = { x: cx + side * (R * 1.02 + catW(catH) * 0.5), y: foot + R * 0.04, h: catH, side };
        if (portrait) {
            cat.h = Math.min(R * 1.1, w * 0.38); cat.y = foot + R * 0.2;
            const half = catW(cat.h) * 0.52;
            cat.x = clamp(cx + side * (R * 0.96 + catW(cat.h) * 0.28), left + half, right - half);
        }

        // The candle on the opposite side of the globe.
        const cside = -side, croom = cside > 0 ? right - (cx + R * 1.05) : (cx - R * 1.05) - left;
        const candle = { x: cx + cside * Math.min(R * 1.72, croom * 0.58), y: back + (foot - back) * 0.5, h: R * 0.68 * (croom < R * 1.15 ? 0.72 : 1), side: cside };
        if (croom < R * 0.85) {
            candle.x = side > 0 ? right - w * 0.12 : left + w * 0.12;
            candle.y = back + (foot - back) * 0.24;
            candle.h = R * 0.4;
            candle.side = side;
        }

        // Steaming cocoa mug on the candle's side, slightly forward & outward.
        const mug = {
            x: clamp(cx + cside * Math.min(R * 2.25, croom * 0.78), left + R * 0.38, right - R * 0.38),
            y: foot + R * 0.05,
            h: R * 0.36,
            side: cside,
            show: !portrait && croom > R * 1.15,
        };

        const win = { x: cx - Math.min(w * 0.38, R * 2.45), y: top + h * 0.045, w: Math.min(w * 0.76, R * 4.9), h: back - (top + h * 0.045) - 6 * u };
        if (portrait) { win.x = left + w * 0.08; win.w = w * 0.84; }
        if (o.room === 'desk' && !portrait) { win.w = Math.min(w * 0.42, R * 2.9); win.x = cx - win.w / 2; }

        const th = R * (portrait ? 0.98 : 1.32) * (o.treeSize || 1), tside = candle.side;
        const tree = { h: th, y: back + (foot - back) * (portrait ? 0.14 : 0.28), side: tside, x: 0 };
        const half = th * 0.36, troom = tside > 0 ? right - (cx + R) : (cx - R) - left;
        tree.x = cx + tside * (portrait ? R * 0.88 : Math.max(R * 1.2 + half, Math.min(R * 2.75, troom * 0.78)));
        tree.x = clamp(tree.x, left + half + 4 * u, right - half - 4 * u);
        return { W, H, u, portrait, top, bottom, left, right, back, foot, cx, cy, R, base, cat, candle, mug, win, tree };
    }

    // ---- Brushwork run ------------------------------------------------------------------------
    function run(data, W, H, x, y, dx, dy, max, st, tol = 60) {
        const i0 = ((y | 0) * W + (x | 0)) * 4, r0 = data[i0], g0 = data[i0 + 1], b0 = data[i0 + 2];
        let d = 0;
        while (d + st <= max) {
            const nx = x + dx * (d + st), ny = y + dy * (d + st);
            if (nx < 0 || ny < 0 || nx >= W - 1 || ny >= H - 1) break;
            const i = ((ny | 0) * W + (nx | 0)) * 4;
            if (data[i + 3] < 128) break;
            if (Math.abs(data[i] - r0) + Math.abs(data[i + 1] - g0) + Math.abs(data[i + 2] - b0) > tol) break;
            d += st;
        }
        return d;
    }

    return {
        TAU, clamp, mix, smooth, rng, FLOOR, FLOOR_R, TILT, CT, WALL,
        project, view, at, facing, world, offset, ellipseOf,
        KINDS, SCENES, GROUND, SCENE_ORDER, SCENE_NAMES, SCENE_META, LEGACY_SCENES, ADVENT, YEAR,
        sceneFor, festive, flakesFor, tuneFor, placed,
        makeSim, scatter, shake, swirl, step, count, resize, cover, waterAt, stir,
        makeBubble, bubbleKick, bubbleStep,
        OMEGA, musicBox, wind, musicStep, notesDue, TUNES, TUNE_ORDER, hz,
        CATS, CAT_ORDER, catFor, makeCat, catStep, triggerPeek, pet, CAT_STATES, earAt, area, tailLine,
        restWait, layout, run,
    };
})();
