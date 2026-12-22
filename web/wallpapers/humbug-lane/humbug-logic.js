// Humbug Lane's pure logic (SPEC §10.45): how the picture is framed, and
// what stands where along a street that never ends. No canvas in here, so
// tools/tests/humbug-lane.test.mjs can run it in Node.
//
// Everything is in metres. A lot's own x runs right from its left edge and
// its y runs UP from the pavement at its foot; the art flips it. The street
// is one sequence of lots (houses, shops, pubs, works, gaps and rare set
// pieces) made in order by Street, and every style draws the same lots.

const HumbugLogic = (() => {
    const TAU = Math.PI * 2;
    const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
    const lerp = (a, b, t) => a + (b - a) * t;
    const smooth = t => t * t * (3 - 2 * t);

    // A seeded generator with the few shapes of chance the street needs.
    function rng(seed) {
        let a = seed >>> 0;
        const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        r.range = (lo, hi) => lo + r() * (hi - lo);
        r.int = (lo, hi) => Math.floor(lo + r() * (hi - lo + 1));
        r.pick = list => list[Math.floor(r() * list.length)];
        r.chance = p => r() < p;
        return r;
    }
    const hash = (seed, i) => { let t = Math.imul((seed ^ Math.imul(i | 0, 0x9e3779b1)) >>> 0, 0x85ebca6b); t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35); return ((t ^ (t >>> 16)) >>> 0); };
    // Smooth noise along a line, 0 to 1, the same wherever it is asked from: the hills' and the mountains' skylines.
    function noise(seed, x) {
        const i = Math.floor(x), f = smooth(x - i);
        return lerp(hash(seed, i) / 4294967296, hash(seed, i + 1) / 4294967296, f);
    }
    const ridge = (seed, x) => noise(seed, x) * 0.55 + noise(seed + 7, x * 2.3) * 0.28 + noise(seed + 13, x * 5.9) * 0.17;

    // ---- The frame ----------------------------------------------------------------
    // How many metres of height the picture shows: a close look at the shop
    // windows, the street at half the height, or the whole toy town.
    const FRAMINGS = { close: 15, mid: 24, wide: 40 };
    const GROUND = { fore: 0.35, road0: 0.55, road1: 2.45, kerb: 2.55, pave0: 2.7, pave1: 3.3, base: 3.4 };   // metres up from the foot of the picture
    // Each layer: how fast it passes (the front street is 1), its scale, and where its foot is (metres above the picture's foot).
    const LAYERS = {
        mount: { p: 0.045, s: 0.1 },
        hill: { p: 0.11, s: 0.24 },
        back: { p: 0.42, s: 0.6, foot: GROUND.base + 4.4 },
        lot: { p: 1, s: 1, foot: GROUND.base },
        ground: { p: 1, s: 1, foot: 0 },
        fore: { p: 1.3, s: 1.3, foot: -0.5 },
    };
    function frame(W, H, bottom = 0, framing = 'mid') {
        // (An upright screen stands a little further back: it is narrow, and one house would fill it.)
        const Hu = H - bottom, span = (FRAMINGS[framing] || FRAMINGS.mid) * (W / Hu < 0.9 ? 1.25 : 1), ppm = Hu / span;
        const yb = Hu;                                           // the picture's foot, above the host's inset
        const roof = GROUND.base + 10.5;                         // where an ordinary roof ends
        const top = span;
        // The far layers share what is above the roofs: hills low in it, mountains over them, sky above.
        const free = Math.max(3, top - roof);
        const F = { W, H, Hu, bottom, framing, span, ppm, yb, view: W / ppm,
            y: m => yb - m * ppm,                                // metres above the foot to screen px
            hill: { lo: roof - 3.2, hi: roof + free * 0.42 },
            mount: { lo: roof + free * 0.18, hi: roof + free * 0.86 } };
        F.layers = {};
        for (const [name, l] of Object.entries(LAYERS)) F.layers[name] = { ...l, name, ppm: ppm * l.s, footY: l.foot === undefined ? yb : yb - l.foot * ppm };
        return F;
    }
    // A lane's scale: what is nearer than the houses is drawn a little larger.
    const laneScale = z => 1 + (GROUND.base - z) * 0.055;

    // ---- What a street is made of ------------------------------------------------
    const WALLS = {
        brick: ['#8a4a38', '#74402f', '#9c5a3c', '#a8845a', '#6a4a3c'],
        stucco: ['#d9cfb4', '#b9c4a8', '#a9b7c4', '#d8c07a', '#c8b89a', '#e2ddd0'],
        stone: ['#9a968c', '#7f7c76', '#a8a08c'],
        timber: ['#e0d8c4', '#d8cdb0'],
        board: ['#3f5a48', '#34435c', '#6a2f2a', '#b8923a', '#5a6a72'],
    };
    const PAINTS = ['#1f4a38', '#22335a', '#6e1f1f', '#262322', '#1f5560', '#a8802a', '#4a2e1e'];
    const DOORS = ['#9a1f1f', '#1f5a3a', '#1f3f6a', '#262322', '#c89a1f', '#5a2f1c'];
    const ROOFS = ['#4a5262', '#3d4350', '#56505a', '#6a4038', '#4f5a55'];
    const AWNINGS = [['#b3261e', '#f1ead6'], ['#1f5a3a', '#f1ead6'], ['#22335a', '#f1ead6'], ['#c89a1f', '#f1ead6'], ['#1f5560', '#f1ead6']];
    const BULBS = {
        classic: ['#ff4a3a', '#3ad06a', '#4a9aff', '#ffc83a'],
        warm: ['#ffd890', '#ffe6b0', '#ffc870'],
        ice: ['#bfe4ff', '#ffffff', '#8ac8ff'],
        candy: ['#ff4a3a', '#ffffff', '#3ad06a'],
    };
    const PRESENTS = ['#b3261e', '#1f6a3a', '#22438a', '#c89a1f', '#e9e2d0', '#1f6a70'];
    // What each shop sells: its window is dressed with it, and its board says so.
    const SHOPS = {
        bakery: { names: ['PLUM & CRUMB', 'THE HOT BUN', 'MRS CRUST · BAKER'], word: 'BAKER' },
        toys: { names: ['TUPPENCE TOYS', 'THE TIN SOLDIER', 'JACK-IN-A-BOX'], word: 'TOYS' },
        books: { names: ['QUILL & CO.', 'THE DOG-EARED PAGE', 'INKWELL BOOKS'], word: 'BOOKS' },
        sweets: { names: ['HUMBUG & SON', 'SUGARPLUM', 'THE TOFFEE TIN'], word: 'SWEETS' },
        poulterer: { names: ['THE PRIZE GOOSE', 'GIBLET & SONS', 'FEATHER & WISHBONE'], word: 'POULTERER' },
        chandler: { names: ['WICK & TALLOW', 'THE BRIGHT CANDLE'], word: 'CHANDLER' },
        clocks: { names: ['TICK & TOCK', 'THE TWELFTH CHIME'], word: 'CLOCKS' },
        hats: { names: ['BRIM & BONNET', 'THE TOP HAT'], word: 'HATTER' },
        grocer: { names: ['FIG & FILBERT', 'NUTMEG & CLOVE', 'THE ORANGE CRATE'], word: 'GROCER' },
        apothecary: { names: ['TINCTURE & TONIC', 'THE BLUE BOTTLE'], word: 'APOTHECARY' },
        music: { names: ['FIDDLE & FIFE', 'THE CAROL SHEET'], word: 'MUSIC' },
        post: { names: ['PENNY POST', 'THE ROBIN’S LETTER'], word: 'POST OFFICE' },
        tea: { names: ['THE COPPER KETTLE', 'CRUMPET & CUP'], word: 'TEA ROOMS' },
        pies: { names: ['THE PIE WINDOW', 'GRAVY & CRUST'], word: 'HOT PIES' },
        puppets: { names: ['THE TOY THEATRE', 'PUNCH & PANTOMIME', 'STRINGS & SCENERY'], word: 'PUPPETS' },
        glass: { names: ['THE GLASS BAUBLE', 'FURNACE & FLAME'], word: 'GLASSBLOWER' },
        cheese: { names: ['WHEEL & WEDGE', 'THE SNOOZING MOUSER'], word: 'CHEESEMONGER' },
        printer: { names: ['INK & IMPRESSION', 'THE BROADSHEET PRESS'], word: 'PRINTER & BINDER' },
        umbrellas: { names: ['BROLLY & CANE', 'THE RAINY DAY'], word: 'UMBRELLAS' },
        pawn: { names: ['THREE BALLS · LOANS', 'ODDS & SODS'], word: 'PAWNBROKER' },
        fish: { names: ['THE SILVER HERRING', 'KIPPER & COD'], word: 'FISHMONGER' },
        lanterns: { names: ['GLOW & GLIMMER', 'THE LANTERN MAKER'], word: 'LAMPS & LANTERNS' },
        birds: { names: ['THE SINGING CAGE', 'FINCH & LINNET'], word: 'SONGBIRDS' },
        // Bookshops, of every sort (BOOKS): how many come by is a setting of its own.
        antiquarian: { names: ['MOTH & VELLUM', 'THE DUSTY FOLIO', 'OLD QUIRE BOOKS'], word: 'RARE BOOKS' },
        childrens: { names: ['THE STORYBOOK NOOK', 'ONCE UPON A SHELF', 'THE NURSERY RHYME'], word: 'BOOKS FOR CHILDREN' },
        maps: { names: ['GLOBE & COMPASS', 'THE CARTOGRAPHER'], word: 'MAPS & CHARTS' },
        secondhand: { names: ['TWICE-TOLD TALES', 'THE BOOK BARROW', 'PENNY DREADFUL'], word: 'SECOND-HAND BOOKS' },
        tales: { names: ['MIDNIGHT TALES', 'THE CANDLELIT PAGE'], word: 'GHOST STORIES' },
        poetry: { names: ['VERSE & QUILL', 'THE RHYMING COUPLET'], word: 'POETRY' },
        stationer: { names: ['NIB & SEALING WAX', 'THE INKPOT'], word: 'STATIONER' },
        bookcat: { names: ['THE SLEEPING CAT', 'PURR & PAGE'], word: 'BOOKS & TEA' },
    };
    const BOOKS = ['books', 'antiquarian', 'childrens', 'maps', 'secondhand', 'tales', 'poetry', 'stationer', 'bookcat'];
    const PUBS = ['THE GOOSE & GARLAND', 'THE MERRY FIDDLER', 'THE HOLLY BUSH', 'THE PLUM PUDDING', 'THE JOLLY LAMPLIGHTER', 'THE CAT & CHESTNUT', 'THE THREE BELLS', 'THE SNOWED INN', 'THE WASSAIL BOWL'];
    const WORKS = ['COUNTING HOUSE', 'TEA WAREHOUSE', 'BISCUIT WORKS', 'TOY MANUFACTORY', 'WOOL & WORSTED', 'PUDDING WORKS', 'BELL FOUNDRY', 'CRACKER & BON-BON WORKS', 'CANDLE WORKS'];

    // How much trimming a house gets: `cheer` is the setting (0 to 2).
    function trimmings(r, cheer, kind) {
        const c = cheer, on = p => r.chance(Math.min(0.97, p * c));
        const shop = kind === 'shop' || kind === 'pub';
        return {
            garland: on(shop ? 0.7 : 0.45), lights: on(shop ? 0.75 : 0.55), lightsWindows: on(0.22),
            wreaths: on(0.32), doorWreath: on(0.75), candles: on(0.5), boxes: on(0.28),
            trees: on(shop ? 0.5 : 0.3), swag: on(0.3), star: on(0.1), banner: shop && on(0.2),
            icicles: r.chance(0.55), lantern: r.chance(shop ? 0.9 : 0.6), bows: on(0.5),
            bulbs: r.pick(['classic', 'classic', 'warm', 'warm', 'candy', 'ice']),
        };
    }

    // How many bays (across) and how wide each, and the door, by kind.
    const SIZES = {
        house: { bays: [2, 4], bayW: [2.3, 2.9], door: [1.1, 2.25] },
        shop: { bays: [2, 3], bayW: [2.9, 3.6], door: [1.1, 2.25] },
        pub: { bays: [3, 4], bayW: [2.9, 3.4], door: [1.5, 2.25] },
        works: { bays: [5, 8], bayW: [2.5, 3], door: [2.2, 3.1] },
    };

    // Windows, floor by floor, then the roof's; `bx` is the middle of a bay.
    function addWindows(r, b, kind, { bays, bayW, bx, doorBay, ground }) {
        const T = b.trim, floors = b.floors.length, { kind: rk, h: rh } = b.roof;
        for (let f = 0; f < floors; f++) {
            const fl = b.floors[f];
            for (let i = 0; i < bays; i++) {
                if (f === 0 && i === doorBay) continue;
                let w;
                if (f === 0 && b.shop) {
                    w = { kind: kind === 'pub' ? 'bow' : 'shop', x: bx(i) - bayW * 0.42, y: 0.55, w: bayW * 0.84, h: ground - 1.5, goods: b.shop.type, lit: true };
                    b.lights.push({ x: bx(i), y: 1.4, r: 3.6, k: 1 });
                } else if (kind === 'works') {
                    w = { kind: 'arch', x: bx(i) - 0.62, y: fl.y + 0.95, w: 1.24, h: fl.h - 1.5, lit: b.counting ? false : r.chance(0.55) };
                } else {
                    const ww = Math.min(1.25, bayW * 0.46), wh = f === 0 ? 1.85 : f === floors - 1 && floors > 2 ? 1.45 : 1.7;
                    w = { kind: 'sash', x: bx(i) - ww / 2, y: fl.y + (f === 0 ? 0.95 : 0.8), w: ww, h: wh, lit: r.chance(0.74) };
                    if (T.candles && w.lit) w.candle = true;
                    if (T.wreaths && f > 0 && (i + f) % 2 === 0) w.wreath = true;
                    if (T.boxes && f === 1) w.box = true;
                    if (T.lightsWindows) w.strung = true;
                    w.curtain = r.pick([0, 0, 1, 2]);
                }
                w.f = f; w.i = b.windows.length;
                b.windows.push(w);
                if (f < 2 && w.kind !== 'arch') b.perches.push({ x: w.x + w.w / 2, y: w.y, kind: 'sill', w: w.i });
            }
        }
        // A tree in one window, lit; a cat in another.
        const house = b.windows.filter(w => w.kind === 'sash' && w.lit);
        if (house.length && T.trees) r.pick(house).tree = true;
        if (house.length > 1 && r.chance(0.3)) { const w = r.pick(house); if (!w.tree) w.cat = true; }
        // Dormers in the roof.
        for (let d = 0; d < b.roof.dormers; d++) {
            const x = b.w * (d + 1) / (b.roof.dormers + 1);
            b.windows.push({ kind: 'dormer', x: x - 0.5, y: b.h + 0.5, w: 1, h: 1.15, lit: r.chance(0.6), f: floors, i: b.windows.length });
        }
        if (rk === 'gable' || rk === 'tudor') {
            if (rh > 2.6) b.windows.push({ kind: r.chance(0.4) ? 'round' : 'sash', x: b.w / 2 - 0.45, y: b.h + 0.5, w: 0.9, h: 1.05, lit: r.chance(0.6), f: floors, i: b.windows.length });
        }
        // The counting house keeps one candle, and no more.
        if (b.counting) { for (const w of b.windows) w.lit = false; const w = b.windows[r.int(0, Math.min(bays - 2, b.windows.length - 1))]; w.lit = true; w.candle = true; w.mean = true; }
    }
    // Chimneys: every one smokes a little.
    function addChimneys(r, b, kind) {
        const { kind: rk, h: rh } = b.roof;
        const stacks = kind === 'works' ? 0 : r.int(1, 2);
        for (let c = 0; c < stacks; c++) {
            const x = c === 0 ? r.range(0.5, b.w * 0.3) : r.range(b.w * 0.65, b.w - 1.3), cw = r.range(0.75, 1.05);
            const at = rk === 'gable' || rk === 'tudor' ? b.h + rh * (1 - Math.abs((x + cw / 2) / b.w - 0.5) * 2) : b.h + rh * (rk === 'parapet' ? 0.4 : 0.85);
            b.chimneys.push({ x, w: cw, y: at - 0.3, h: r.range(1.3, 2.1) + 0.3, pots: r.int(1, 3), smoke: true });
        }
        if (kind === 'works') {
            b.stack = { x: r.chance(0.5) ? r.range(1, 2.5) : b.w - r.range(2.6, 4), w: 1.7, h: b.top + r.range(6, 10) };
            b.chimneys.push({ x: b.stack.x + 0.25, w: 1.2, y: b.stack.h - 0.4, h: 0.4, pots: 0, smoke: true, big: true, hidden: true });
        }
    }
    // By the door: little firs in tubs, lit, and what has been left on the step.
    function leaveByTheDoor(r, b, kind, cheer) {
        const T = b.trim;
        if (T.trees && kind !== 'works') for (const s of [-1, 1]) { const x = b.door.x + b.door.w / 2 + s * (b.door.w / 2 + 0.55); if (x > 0.3 && x < b.w - 0.3) b.props.push({ kind: 'tub', x, h: r.range(1.3, 1.8), bulbs: T.bulbs }); }
        if (kind === 'pub') { b.props.push({ kind: 'barrels', x: b.sign.side < 0 ? b.w - 1.2 : 1.2 }); b.perches.push({ x: b.sign.side < 0 ? b.w - 1.2 : 1.2, y: 0.95, kind: 'barrel' }); }
        if (kind === 'shop' && r.chance(0.35)) b.props.push({ kind: 'crates', x: r.chance(0.5) ? 0.9 : b.w - 0.9, goods: b.shop.type });
        if (kind === 'house' && r.chance(0.22 * cheer)) b.props.push({ kind: 'parcels', x: b.door.x + b.door.w / 2 + r.range(-0.3, 0.3), n: r.int(2, 4) });
    }

    // One building, whole: its walls, roof, every window, the door, what it is
    // trimmed with, where a cat could sit and what light it throws on the snow.
    function building(r, kind, o = {}) {
        const cheer = o.cheer ?? 1, size = SIZES[kind];
        const b = { kind, windows: [], chimneys: [], perches: [], lights: [], props: [] };
        const mat = kind === 'works' ? r.pick(['brick', 'brick', 'stone']) : kind === 'pub' ? r.pick(['timber', 'brick', 'stucco', 'timber']) : r.pick(['brick', 'brick', 'stucco', 'stucco', 'stone', 'timber', 'board']);
        b.wall = { mat, col: r.pick(WALLS[mat]), trim: r.pick(['#e9e2d0', '#e9e2d0', '#d8cfb8', '#c9c2b0']) };
        const bays = r.int(...size.bays), bayW = r.range(...size.bayW);
        b.w = bays * bayW + 0.6;
        const floors = kind === 'works' ? r.int(3, 4) : kind === 'pub' ? r.int(2, 3) : r.pick([2, 2, 3, 3, 3, 4]);
        const ground = kind === 'shop' || kind === 'pub' ? 3.7 : kind === 'works' ? 4.2 : r.range(3.2, 3.5), upper = kind === 'works' ? 3.4 : r.range(2.85, 3.15);
        b.floors = [];
        for (let f = 0, y = 0; f < floors; f++) { const h = f === 0 ? ground : upper; b.floors.push({ y, h }); y += h; b.h = y; }
        b.h += 0.35;
        // The roof.
        const rk = kind === 'works' ? r.pick(['parapet', 'saw', 'gable']) : mat === 'timber' ? r.pick(['tudor', 'tudor', 'gable']) : r.pick(['eaves', 'eaves', 'eaves', 'gable', 'mansard', 'parapet']);
        const rh = rk === 'parapet' ? 0.7 : rk === 'saw' ? 2 : rk === 'eaves' ? r.range(2.2, 3) : rk === 'mansard' ? r.range(2.6, 3) : Math.min(5.2, b.w * r.range(0.36, 0.5));
        b.roof = { kind: rk, h: rh, col: r.pick(ROOFS), dormers: rk === 'eaves' || rk === 'mansard' ? r.int(0, Math.min(3, bays)) : 0 };
        b.top = b.h + rh;
        b.trim = trimmings(r, cheer, kind);
        const T = b.trim;
        // The door: a bay of its own on the ground floor.
        const doorBay = kind === 'pub' ? Math.floor(bays / 2) : kind === 'works' ? r.int(1, bays - 2) : r.pick([0, bays - 1, 0]);
        const bx = i => 0.3 + bayW * (i + 0.5);
        const [dw, dh] = size.door;
        b.door = { x: bx(doorBay) - dw / 2, w: dw, h: dh, col: kind === 'works' ? '#4a3626' : r.pick(DOORS), kind: kind === 'works' ? 'double' : kind === 'pub' ? 'glazed' : r.pick(['panel', 'panel', 'arch']),
            wreath: T.doorWreath, lantern: T.lantern, steps: kind === 'house' ? r.int(1, 2) : 0, bay: doorBay };
        if (T.lantern) b.lights.push({ x: b.door.x + b.door.w + 0.35, y: dh - 0.1, r: 3.2, k: 0.7 });
        b.perches.push({ x: b.door.x + b.door.w / 2, y: b.door.steps * 0.18, kind: 'step' });
        // A shop's or a pub's front, under a board with its name.
        if (kind === 'shop' || kind === 'pub') {
            const type = kind === 'pub' ? 'pub' : (o.shop || r.pick(Object.keys(SHOPS)));
            const paint = r.pick(PAINTS);
            b.shop = { type, paint, name: kind === 'pub' ? r.pick(PUBS) : r.pick(SHOPS[type].names), word: kind === 'pub' ? 'ALES & PIES' : SHOPS[type].word,
                awning: kind === 'shop' && r.chance(0.55) ? r.pick(AWNINGS) : null, fasciaY: ground - 0.75, fasciaH: 0.62 };
            if (kind === 'pub') b.sign = { x: r.chance(0.5) ? 0.2 : b.w - 0.2, y: ground + 1.4, side: 0 };
            b.sign && (b.sign.side = b.sign.x < b.w / 2 ? -1 : 1);
        } else if (kind === 'works') {
            b.name = o.name || r.pick(WORKS);
            b.counting = b.name === 'COUNTING HOUSE';
        }
        addWindows(r, b, kind, { bays, bayW, bx, doorBay, ground });
        addChimneys(r, b, kind);
        b.top = Math.max(b.top, ...b.chimneys.map(c => c.y + c.h + 0.5));
        if (!o.far) leaveByTheDoor(r, b, kind, cheer);
        b.perches.push({ x: r.range(1, b.w - 1), y: rk === 'gable' || rk === 'tudor' ? b.h : b.h + (rk === 'parapet' ? rh : 0.1), kind: 'eave' });
        return b;
    }

    // ---- Set pieces ------------------------------------------------------------------
    // Rare, and each one a place to look forward to.
    function square(r, cheer) {
        const w = r.range(24, 30), s = { kind: 'square', w, h: 0, top: 13.5, windows: [], chimneys: [], perches: [], lights: [], props: [], open: true };
        s.tree = { x: w * r.range(0.42, 0.58), h: r.range(10.5, 12.5), bulbs: r.pick(['classic', 'classic', 'warm', 'candy']) };
        s.stalls = [];
        const kinds = ['chestnuts', 'toys', 'wreaths', 'cocoa', 'gingerbread', 'lanterns'];
        for (const x of [w * 0.14, w * 0.27, w * 0.76, w * 0.89]) if (r.chance(0.8)) s.stalls.push({ x, kind: kinds.splice(r.int(0, kinds.length - 1), 1)[0], awning: r.pick(AWNINGS) });
        s.carols = { x: s.tree.x + (r.chance(0.5) ? -1 : 1) * r.range(4.6, 5.6) };
        s.lights.push({ x: s.tree.x, y: 2.5, r: 9, k: 1.2 });
        for (const st of s.stalls) { s.lights.push({ x: st.x, y: 1.6, r: 3.4, k: 0.9 }); s.perches.push({ x: st.x + 1.1, y: 0, kind: 'step' }); }
        s.presents = Math.round(8 + 8 * cheer);
        return s;
    }
    function church(r) {
        const w = r.range(17, 20), towerLeft = r.chance(0.5);
        const s = { kind: 'church', w, h: 7.5, top: 27, windows: [], chimneys: [], perches: [], lights: [], props: [] };
        s.tower = { x: towerLeft ? 0.8 : w - 5.6, w: 4.8, h: 15, spire: 10.5 };
        s.nave = { x: towerLeft ? 5.6 : 0.8, w: w - 6.4, h: 7.5, roof: 4.2 };
        const n = 3;
        for (let i = 0; i < n; i++) s.windows.push({ kind: 'stained', x: s.nave.x + s.nave.w * (i + 0.5) / n - 0.75, y: 1.9, w: 1.5, h: 4.2, lit: true, f: 0, i, hue: i });
        s.windows.push({ kind: 'belfry', x: s.tower.x + s.tower.w / 2 - 0.7, y: 11.2, w: 1.4, h: 2.4, lit: true, f: 2, i: n });
        s.clock = { x: s.tower.x + s.tower.w / 2, y: 9.2, r: 1.25 };
        s.bell = { x: s.tower.x + s.tower.w / 2, y: 12.2 };
        s.door = { x: s.tower.x + s.tower.w / 2 - 0.9, w: 1.8, h: 3, col: '#5a2f1c', kind: 'arch', wreath: true, lantern: true, steps: 2 };
        s.lights.push({ x: s.door.x + s.door.w / 2, y: 2.4, r: 4, k: 0.9 }, { x: s.nave.x + s.nave.w / 2, y: 2, r: 6, k: 0.8 });
        s.perches.push({ x: s.door.x + s.door.w / 2, y: 0.36, kind: 'step' }, { x: s.nave.x + s.nave.w * 0.3, y: 0, kind: 'step' });
        s.wall = { mat: 'stone', col: r.pick(WALLS.stone), trim: '#d8cfb8' };
        s.roof = { kind: 'gable', h: 4.2, col: r.pick(ROOFS) };
        return s;
    }
    function park(r, cheer) {
        const w = r.range(22, 28);
        const s = { kind: 'park', w, h: 0, top: 11.6, windows: [], chimneys: [], perches: [], lights: [], props: [], open: true };
        s.pond = { x: w * r.range(0.4, 0.6), y: 1.45, rx: w * 0.3, ry: 0.85 };
        s.firs = [];
        for (let x = 1.5; x < w - 1; x += r.range(2.6, 4.6)) if (Math.abs(x - s.pond.x) > s.pond.rx * 0.55 || r.chance(0.3)) s.firs.push({ x, h: r.range(4.5, 8.5), lit: r.chance(0.5 * cheer), bulbs: r.pick(['classic', 'warm', 'ice']), back: true });
        s.snowman = { x: s.pond.x + (r.chance(0.5) ? -1 : 1) * (s.pond.rx + r.range(0.8, 1.6)) };
        s.bench = { x: clamp(s.pond.x - s.pond.rx - 2.4, 1.2, w - 2.4) };
        s.skaters = r.int(3, 5);
        s.lights.push({ x: s.pond.x, y: 3, r: 7, k: 0.5 });
        s.perches.push({ x: s.bench.x + 0.8, y: 0.5, kind: 'bench' });
        return s;
    }
    function treelot(r) {
        const w = r.range(11, 15);
        const s = { kind: 'treelot', w, h: 0, top: 6.5, windows: [], chimneys: [], perches: [], lights: [], props: [], open: true };
        s.firs = [];
        for (let x = 1.2; x < w - 4; x += r.range(0.85, 1.3)) s.firs.push({ x, h: r.range(1.7, 3.1), lean: r.range(-0.12, 0.12) });
        s.hut = { x: w - 3.3, w: 2.6, h: 2.5 };
        s.bulbs = r.pick(['classic', 'warm']);
        s.lights.push({ x: w * 0.4, y: 3, r: 6, k: 0.9 }, { x: s.hut.x + 1.3, y: 1.6, r: 3, k: 0.9 });
        s.perches.push({ x: s.hut.x - 0.5, y: 0, kind: 'step' });
        return s;
    }
    // A gap between two houses: bins at the back of it, which is where the raccoon lives.
    function alley(r) {
        const w = r.range(2.2, 3.4), h = r.range(2.2, 2.9);
        return { kind: 'alley', w, h, top: h + 5.2, windows: [], chimneys: [], perches: [{ x: w * 0.5, y: 1.05, kind: 'bin' }, { x: w * 0.3, y: 0, kind: 'step' }], lights: [], props: [],
            bins: r.int(1, 2), gate: r.chance(0.4), lamp: r.chance(0.5), open: true };
    }
    // A garden wall with firs behind it: cats walk the top of it.
    function wall(r, cheer) {
        const w = r.range(6, 11), h = r.range(1.9, 2.5);
        const s = { kind: 'wall', w, h, top: 10.2, windows: [], chimneys: [], perches: [], lights: [], props: [], open: true, col: r.pick(WALLS.brick), gate: r.chance(0.5) ? r.range(1.5, w - 2.6) : null, firs: [] };
        for (let x = 1; x < w - 0.8; x += r.range(1.8, 3.2)) s.firs.push({ x, h: r.range(3.6, 6.8), lit: r.chance(0.6 * cheer), bulbs: r.pick(['classic', 'warm', 'ice']) });
        for (let x = 0.8; x < w - 0.6; x += r.range(1.6, 2.8)) if (s.gate === null || Math.abs(x - s.gate - 0.6) > 1.1) s.perches.push({ x, y: h + 0.12, kind: 'wall' });
        return s;
    }
    // ---- Halls and stations: bigger than a house, in the terrace -------------------------
    const base = (kind, w, top, o = {}) => ({ kind, w, top, windows: [], chimneys: [], perches: [], lights: [], props: [], ...o });
    const win = (s, kind, x, y, w, h, lit = true, o = {}) => { s.windows.push({ kind, x, y, w, h, lit, f: y > 4 ? 1 : 0, i: s.windows.length, ...o }); return s.windows[s.windows.length - 1]; };
    const stone = r => ({ mat: 'stone', col: r.pick(WALLS.stone), trim: '#e9e2d0' });
    // A variety theatre: a canopy of chasing bulbs, playbills, a queue in top hats.
    function musichall(r) {
        const w = r.range(14, 17), s = base('musichall', w, 15.2, { wall: { mat: 'stucco', col: r.pick(['#d8c07a', '#c8b89a', '#a9b7c4']), trim: '#f1ead6' }, name: r.pick(['THE GAIETY PALACE', 'THE JOLLY VARIETIES', 'THE STARLIGHT HALL', 'THE CRYSTAL VARIETIES']), h: 11.5 });
        s.canopy = { x0: 2.2, x1: w - 2.2, y: 3.5 };
        s.doors = [0, 1, 2].map(i => ({ x: w / 2 - 2.55 + i * 1.75, w: 1.35, h: 2.7 }));
        s.door = { x: s.doors[0].x, w: s.doors[2].x + s.doors[2].w - s.doors[0].x, h: 2.7, kind: 'none' };
        s.bills = [0.55, w - 2.05];
        for (let i = 0; i < 3; i++) win(s, 'arch', w / 2 - 4.2 + i * 3.4 - 0.75, 5.0, 1.5, 3.6);
        win(s, 'round', w / 2 - 0.6, 12.0, 1.2, 1.2);
        s.lights.push({ x: w / 2, y: 3, r: 7, k: 1.2 });
        s.perches.push({ x: 1.3, y: 0, kind: 'step' }, { x: w - 1.3, y: 0, kind: 'step' }, { x: w * 0.3, y: s.h, kind: 'eave' });
        s.queue = r.int(3, 5);
        return s;
    }
    // A railway station's front: a booking hall under a fan of glass, a clock, steam behind.
    function station(r) {
        const w = r.range(22, 26), s = base('station', w, 17.5, { wall: { mat: 'brick', col: r.pick(WALLS.brick), trim: '#e9e2d0' }, name: r.pick(['FROSTWICK STATION', 'MISTLETOE ROAD', 'HOLLY JUNCTION', 'CHESTNUT CROSS']), h: 9 });
        s.hall = { x: w / 2 - 4.5, w: 9, h: 12.5 };
        win(s, 'fan', s.hall.x + 1.2, 3.4, 6.6, 6.4);
        for (const side of [0, 1]) for (let i = 0; i < 2; i++) for (let f = 0; f < 2; f++) win(s, 'sash', (side ? s.hall.x + s.hall.w + 1 : 1.2) + i * 2.6, 1.2 + f * 3.8, 1.2, 1.9, r.chance(0.8));
        s.clock = { x: w / 2, y: 14.3, r: 1.3 };
        s.door = { x: w / 2 - 1.5, w: 3, h: 2.9, kind: 'glazed', col: '#1f3f6a', wreath: true, lantern: true };
        s.lights.push({ x: w / 2, y: 2.5, r: 8, k: 1.1 });
        s.perches.push({ x: s.hall.x - 0.6, y: 0, kind: 'step' }, { x: s.hall.x + s.hall.w + 0.6, y: 0, kind: 'step' }, { x: 3, y: s.h, kind: 'eave' }, { x: w - 3, y: s.h, kind: 'eave' });
        return s;
    }
    // The fire station: two great red doors, the pump and its horses inside, a bell on the roof.
    function firestation(r) {
        const w = r.range(9.5, 11), s = base('firestation', w, 14.6, { wall: { mat: 'brick', col: r.pick(['#8a4a38', '#9c5a3c']), trim: '#e9e2d0' }, name: `FIRE BRIGADE · No. ${r.int(2, 9)}`, h: 10.4 });
        s.bays = [0, 1].map(i => ({ x: 0.7 + i * (w / 2 - 0.35), w: w / 2 - 1.05, h: 3.9 }));
        s.door = { x: s.bays[0].x, w: s.bays[1].x + s.bays[1].w - s.bays[0].x, h: 3.9, kind: 'none' };
        for (let i = 0; i < 3; i++) for (let f = 0; f < 2; f++) win(s, 'sash', w * (i + 0.5) / 3 - 0.6, 5.2 + f * 2.7, 1.2, 1.8, r.chance(0.75));
        s.bell = { x: w / 2, y: 12.4 };
        s.lights.push({ x: w / 2, y: 2.4, r: 5, k: 0.9 });
        s.perches.push({ x: w / 2, y: 0, kind: 'step' }, { x: w * 0.25, y: s.h, kind: 'eave' });
        s.dalmatian = r.chance(0.85);
        return s;
    }
    // Ice from the lake: frost on the brick, a block on the hoist, a chute to the cart.
    function icehouse(r) {
        const w = r.range(10, 12), s = base('icehouse', w, 12.2, { wall: { mat: 'brick', col: r.pick(['#74402f', '#6a4a3c', '#7f7c76']), trim: '#dfeaff' }, name: r.pick(['ICE WORKS', 'PURE LAKE ICE', 'THE ICE HOUSE']), h: 9.2 });
        for (let i = 0; i < 2; i++) win(s, 'sash', 1 + i * 2.4, 5.6, 1.2, 1.9, r.chance(0.6));
        s.loft = { x: w - 3.6, y: 5.2, w: 2, h: 2.6 };
        s.door = { x: 1.2, w: 2.2, h: 3.1, kind: 'double', col: '#4a3626' };
        s.chute = { x0: w - 3.4, y0: 5.2, x1: w - 1.0, y1: 1.0 };
        s.lights.push({ x: w - 2, y: 2, r: 3.4, k: 0.6 });
        s.perches.push({ x: 4.6, y: 0.9, kind: 'barrel' }, { x: w * 0.4, y: s.h, kind: 'eave' });
        return s;
    }
    // A children's home, lit in every window for Christmas: paper chains, cut snowflakes, faces at the glass.
    function orphanage(r) {
        const w = r.range(14, 16), s = base('orphanage', w, 15, { wall: stone(r), name: r.pick(['THE HOLLYOAK CHILDREN’S HOME', 'THE MERRYWEATHER HOME']), h: 11.2 });
        const bays = 5;
        for (let f = 0; f < 3; f++) for (let i = 0; i < bays; i++) { if (f === 0 && i === 2) continue; win(s, 'sash', 0.6 + w / bays * (i + 0.5) - 0.65 - 0.3, 1.1 + f * 3.4, 1.3, 2, true, { chains: true, face: r.chance(0.5), flake: r.chance(0.5) }); }
        s.door = { x: w / 2 - 0.7, w: 1.4, h: 2.5, kind: 'arch', col: '#1f5a3a', wreath: true, lantern: true, steps: 2 };
        s.lights.push({ x: w / 2, y: 2, r: 6, k: 0.9 });
        s.perches.push({ x: s.door.x + 0.7, y: 0.36, kind: 'step' });
        for (const wn of s.windows) if (wn.f === 0) s.perches.push({ x: wn.x + wn.w / 2, y: wn.y, kind: 'sill', w: wn.i });
        s.kids = r.int(2, 3);
        return s;
    }
    // The public library: a portico, two stone lions in scarves, shelves to the ceiling behind the glass.
    function library(r) {
        const w = r.range(18, 22), s = base('library', w, 19.5, { wall: stone(r), name: r.pick(['THE LAMPLIGHT LIBRARY', 'THE FREE LIBRARY', 'THE ATHENAEUM']), h: 10.6 });
        const cols = 6;
        s.columns = []; for (let i = 0; i < cols; i++) s.columns.push(2.6 + (w - 5.2) * i / (cols - 1));
        for (let i = 0; i < cols - 1; i++) if (i !== 2) win(s, 'shelves', (s.columns[i] + s.columns[i + 1]) / 2 - 0.85, 2.4, 1.7, 4.6);
        s.door = { x: w / 2 - 0.9, w: 1.8, h: 3.4, kind: 'arch', col: '#4a2e1e', wreath: true, steps: 0 };
        s.steps = 4;
        s.lions = [1.1, w - 1.1];
        s.dome = { x: w / 2, y: 14.4, r: 3 };
        s.motto = r.pick(['READ · DREAM · WONDER', 'ALL ARE WELCOME', 'A BOOK FOR EVERY FIRESIDE']);
        s.lights.push({ x: w / 2, y: 3, r: 7, k: 1 });
        s.perches.push({ x: 2, y: 0.8, kind: 'step' }, { x: w - 2, y: 0.8, kind: 'step' }, { x: w * 0.35, y: s.h + 1.5, kind: 'eave' });
        return s;
    }
    // A booth the width of a door: hot chestnuts and muffins, a brazier, steam.
    function kiosk(r) {
        const w = r.range(2.8, 3.4);
        const s = base('kiosk', w, 4.6, { open: true, sells: r.pick(['HOT CHESTNUTS', 'MUFFINS & CRUMPETS', 'BAKED POTATOES', 'ROAST CHESTNUTS']), col: r.pick(['#6e1f1f', '#1f4a38', '#22335a', '#a8802a']) });
        s.lights.push({ x: w / 2, y: 1.4, r: 3.2, k: 0.9 });
        s.perches.push({ x: 0.3, y: 0, kind: 'step' });
        return s;
    }

    // ---- More places, as rare as the square ----------------------------------------------
    // The canal: the street goes over it on a hump of a bridge, and we look down it: ice, narrowboats, warehouses.
    function canal(r) {
        const w = r.range(22, 27), s = base('canal', w, 12, { open: true });
        s.vp = { x: w * r.range(0.42, 0.58), y: 5.6 };
        s.boats = [{ side: -1, d: r.range(0.25, 0.45) }, { side: 1, d: r.range(0.5, 0.75) }];
        s.pond = { x: s.vp.x, y: 1.1, rx: w * 0.2, ry: 0.35 };
        s.skaters = r.int(2, 4);
        s.lights.push({ x: w * 0.2, y: 2.4, r: 4, k: 0.9 }, { x: w * 0.8, y: 2.4, r: 4, k: 0.9 });
        for (let x = 1; x < w - 1; x += r.range(2.2, 3.6)) s.perches.push({ x, y: 1.25, kind: 'wall' });
        return s;
    }
    // A covered market: iron and glass, stalls under hanging lanterns.
    function market(r) {
        const w = r.range(20, 25), s = base('market', w, 12.5, { open: true, name: r.pick(['THE HOLLY MARKET', 'WINTERGATE MARKET', 'THE GOOSE MARKET']) });
        s.bays = Math.round(w / 4.2);
        const kinds = ['geese', 'holly', 'oranges', 'toys', 'sweets', 'lanterns', 'puddings'];
        s.stalls = [];
        for (let i = 0; i < s.bays; i++) s.stalls.push({ x: w * (i + 0.5) / s.bays, kind: kinds.splice(r.int(0, kinds.length - 1), 1)[0] || 'holly', awning: r.pick(AWNINGS) });
        for (const st of s.stalls) { s.lights.push({ x: st.x, y: 2, r: 3.6, k: 0.9 }); s.perches.push({ x: st.x + 1, y: 0, kind: 'step' }); }
        s.shoppers = r.int(3, 6);
        return s;
    }
    // Almshouses round a courtyard: little doors, tall chimneys, a pump, a tree they share.
    function almshouses(r) {
        const w = r.range(18, 22), s = base('almshouses', w, 10.5, { open: true, wall: { mat: 'brick', col: r.pick(WALLS.brick), trim: '#e9e2d0' }, name: r.pick(['THE GOODWILL ALMSHOUSES', 'THE CHARITY OF ST. HOLLY']) });
        s.homes = [];
        const n = 3;
        for (const side of [0, 1]) for (let i = 0; i < n; i++) { const x = side ? w - 1 - (i + 1) * 2.4 : 1 + i * 2.4; s.homes.push({ x, w: 2.3, side }); win(s, 'sash', x + 1.3, 1.1, 0.75, 1.1, r.chance(0.85)); s.chimneys.push({ x: x + 0.8, w: 0.6, y: 3.6, h: 2.2, pots: 2, smoke: true }); }
        s.tree = { x: w / 2, h: r.range(5, 6.5), bulbs: r.pick(['warm', 'classic']) };
        s.pump = { x: w / 2 + 2 };
        s.lights.push({ x: w / 2, y: 2, r: 6, k: 0.9 });
        for (const h of s.homes) s.perches.push({ x: h.x + 0.5, y: 0, kind: 'step' });
        s.elders = r.int(2, 4);
        return s;
    }
    // An observatory: a round tower, a dome with a slot and a telescope in it, a clock that lights on the hour.
    function observatory(r) {
        const w = r.range(10, 12), s = base('observatory', w, 21, { open: true, wall: stone(r), name: r.pick(['THE STARGAZERS’ SOCIETY', 'THE COMET CLUB']), h: 13 });
        s.tower = { x: w / 2 - 2.6, w: 5.2, h: 13 };
        s.dome = { x: w / 2, y: 13, r: 3.1 };
        s.clock = { x: w / 2, y: 9.4, r: 1.05 };
        win(s, 'arch', w / 2 - 0.55, 4.6, 1.1, 2.4); win(s, 'round', w / 2 - 0.5, 11.2, 1, 1);
        s.door = { x: w / 2 - 0.7, w: 1.4, h: 2.4, kind: 'arch', col: '#22335a', wreath: true, steps: 1 };
        s.lights.push({ x: w / 2, y: 2, r: 4, k: 0.8 });
        s.perches.push({ x: s.tower.x - 0.4, y: 0, kind: 'step' }, { x: s.tower.x + 0.6, y: s.tower.h, kind: 'eave' });
        return s;
    }
    // A ruined abbey's arch in a snowy churchyard: candles in the tracery, carollers in its shelter.
    function abbey(r) {
        const w = r.range(14, 18), s = base('abbey', w, 14.5, { open: true, wall: stone(r) });
        s.arch = { x: w / 2, w: 6.4, h: 11 };
        s.stones = []; for (let x = 0.8; x < w - 0.6; x += r.range(1.4, 2.4)) if (Math.abs(x - w / 2) > 3.8) s.stones.push({ x, h: r.range(0.7, 1.2), kind: r.pick(['round', 'cross', 'slab']) });
        s.carols = { x: w / 2 };
        s.lights.push({ x: w / 2, y: 3, r: 6, k: 0.8 });
        for (const st of s.stones) s.perches.push({ x: st.x, y: st.h, kind: 'wall' });
        return s;
    }
    // Behind the roofs only: a gasholder hung with bulbs, a winter fair's wheel, a viaduct and its train.
    function gasometer(r) { const w = r.range(12, 15); return base('gasometer', w, 14, { open: true, rings: r.int(3, 4), bulbs: r.pick(['classic', 'warm']) }); }
    function wheel(r) { const w = r.range(14, 17); return base('wheel', w, 17, { open: true, R: 7, spokes: 12, bulbs: r.pick(['classic', 'candy', 'warm']) }); }
    function viaduct(r) { const w = r.range(24, 30); return base('viaduct', w, 12, { open: true, arches: Math.round(w / 5), train: r.chance(0.7) ? r.range(0.15, 0.5) : null }); }
    const SET = { square, church, park, treelot, canal, market, almshouses, observatory, abbey, gasometer, wheel, viaduct };
    const CIVIC = { musichall, station, firestation, icehouse, orphanage, library };
    const PLACES = { front: ['square', 'church', 'park', 'treelot', 'square', 'canal', 'market', 'almshouses', 'observatory', 'abbey'], far: ['church', 'church', 'gasometer', 'wheel', 'viaduct'] };

    // ---- The street ------------------------------------------------------------------
    // Lots in order, made as they are needed and never changed afterwards.
    // `config`: cheer, shops, pubs, works, setPieces (how often), far (the
    // back street: plainer, and no set pieces but the church).
    class Street {
        constructor(seed, config = {}) {
            this.seed = seed >>> 0; this.config = config; this.r = rng(this.seed);
            this.lots = []; this.x = config.start ?? -30; this.i = 0;
            this.run = 0; this.sinceSet = 2; this.sincePub = 1; this.sinceWorks = 0; this.sinceCivic = 3; this.lastSet = null; this.lastShop = null; this.lastCivic = null;
        }
        // Make lots until the street reaches x.
        ensure(x) { while (this.x < x) this.add(); return this; }
        add() {
            const r = this.r, c = this.config, cheer = c.cheer ?? 1, far = !!c.far;
            let lot;
            const setEvery = far ? 9 : Math.round(lerp(14, 4, clamp((c.setPieces ?? 1) / 2)));
            if (this.run <= 0 && this.i > 0) {
                // The end of a terrace: a gap, or a place.
                const wantSet = (c.setPieces ?? 1) > 0 && this.sinceSet >= setEvery && r.chance(0.7);
                if (wantSet) {
                    const kinds = PLACES[far ? 'far' : 'front'].filter(k => k !== this.lastSet);
                    const kind = r.pick(kinds.length ? kinds : ['church']);
                    lot = SET[kind](r, cheer); this.lastSet = kind; this.sinceSet = 0;
                } else lot = far ? wall(r, cheer) : r.chance(0.18 * Math.min(1.5, c.shops ?? 1)) ? kiosk(r) : r.chance(0.5) ? alley(r) : wall(r, cheer);
                this.run = r.int(2, 5);
            } else {
                const p = r();
                const pubs = c.pubs ?? 1, works = c.works ?? 1, shops = c.shops ?? 1, civic = c.civic ?? 1;
                let kind = 'house';
                if (!far && civic > 0 && this.sinceCivic > 9 / civic && r.chance(0.35)) {
                    // A hall or a station: standing in the terrace like a house, only grander.
                    const kinds = Object.keys(CIVIC).filter(k => k !== this.lastCivic), ck = r.pick(kinds);
                    lot = CIVIC[ck](r); this.lastCivic = ck; this.sinceCivic = 0;
                    this.run--; this.sinceSet++; this.sincePub++; this.sinceWorks++;
                    lot.i = this.i++; lot.x = this.x; lot.seed = hash(this.seed, lot.i + 101);
                    this.x += lot.w; this.lots.push(lot);
                    return lot;
                }
                if (works > 0 && this.sinceWorks > 7 / works && this.run >= 2 && r.chance(0.5)) kind = 'works';
                else if (pubs > 0 && this.sincePub > 5 / pubs && r.chance(0.55)) kind = 'pub';
                else if (p < 0.5 * Math.min(1.6, shops)) kind = 'shop';
                if (far && kind !== 'works') kind = r.chance(0.25) ? 'shop' : 'house';
                const o = { cheer, far };
                if (kind === 'shop') {
                    // A bookshop as often as the setting says (a share of the shops), of whichever sort; never the same shop twice running.
                    const books = r.chance(clamp(0.26 * (c.books ?? 1), 0, 0.8)), pool = Object.keys(SHOPS).filter(t => BOOKS.includes(t) === books && t !== this.lastShop);
                    o.shop = r.pick(pool.length ? pool : Object.keys(SHOPS).filter(t => t !== this.lastShop)); this.lastShop = o.shop;
                }
                lot = building(r, kind, o);
                this.run--; this.sinceSet++; this.sinceCivic++;
                this.sincePub = kind === 'pub' ? 0 : this.sincePub + 1; this.sinceWorks = kind === 'works' ? 0 : this.sinceWorks + 1;
            }
            lot.i = this.i++; lot.x = this.x; lot.seed = hash(this.seed, lot.i + 101);
            this.x += lot.w;
            this.lots.push(lot);
            return lot;
        }
        // Forget what is far behind (the street is endless; memory is not).
        trim(x) { while (this.lots.length > 4 && this.lots[0].x + this.lots[0].w < x) this.lots.shift(); }
        at(x) { return this.lots.find(l => x >= l.x && x < l.x + l.w) || null; }
        // The lights that fall on the ground between two places: [x, reach, strength].
        lightsBetween(x0, x1) {
            const out = [];
            for (const l of this.lots) { if (l.x > x1 + 12 || l.x + l.w < x0 - 12) continue; for (const s of l.lights) if (l.x + s.x > x0 - s.r && l.x + s.x < x1 + s.r) out.push({ x: l.x + s.x, r: s.r, k: s.k }); }
            return out;
        }
    }

    // ---- The far layers ---------------------------------------------------------------
    // The hills: a skyline, and what stands on it, by stretches of 40 hill-metres.
    const HILL_TILE = 40, MOUNT_TILE = 60;
    function hillY(seed, x) { return ridge(seed, x / 46) * 0.8 + noise(seed + 3, x / 11) * 0.2; }       // 0 to 1 between the frame's hill.lo and hill.hi
    function hillTile(seed, i, cheer = 1) {
        const r = rng(hash(seed, i * 7 + 3)), x0 = i * HILL_TILE, things = [];
        const n = r.int(3, 6);
        for (let k = 0; k < n; k++) {
            const x = x0 + (k + r.range(0.15, 0.85)) * HILL_TILE / n, p = r();
            const kind = p < 0.42 ? 'cottage' : p < 0.62 ? 'firs' : p < 0.74 ? 'bigtree' : p < 0.82 ? 'chapel' : p < 0.9 ? 'mill' : 'bonfire';
            things.push({ kind, x, drop: r.range(0.04, 0.3), s: r.range(0.85, 1.25), seed: r.int(1, 1e6), lit: r.chance(0.5 + 0.3 * cheer), bulbs: r.pick(['classic', 'warm', 'warm', 'ice']) });
        }
        // A lane of lanterns over the hill, on some.
        const lane = r.chance(0.5) ? { x0: x0 + r.range(2, 12), x1: x0 + r.range(24, 38), drop: r.range(0.1, 0.3) } : null;
        return { i, x: x0, w: HILL_TILE, things, lane };
    }
    function mountY(seed, x) {
        const a = ridge(seed, x / 70), peak = Math.abs(noise(seed + 21, x / 33) - 0.5) * 2;
        return clamp(a * 0.75 + (1 - peak) * 0.35 - 0.05);
    }

    // ---- The pavement's lamps --------------------------------------------------------
    // One every 13 m or so, at the kerb: the same lamp for the same place however it is asked.
    const LAMP_GAP = 13;
    function lampsBetween(seed, x0, x1) {
        const out = [];
        for (let i = Math.floor(x0 / LAMP_GAP); i <= Math.ceil(x1 / LAMP_GAP); i++) {
            const x = i * LAMP_GAP + (hash(seed, i) % 1000) / 1000 * 3 - 1.5;
            if (x >= x0 && x < x1) out.push({ i, x, bow: (hash(seed, i + 5000) >>> 9) % 3 > 0, sign: (hash(seed, i + 9000) >>> 9) % 6 === 0 });
        }
        return out;
    }

    // ---- Small sums the cast and the tests share --------------------------------------
    // A swag between two points: the height it hangs to at t (0 to 1).
    const swag = (t, sag) => -sag * 4 * t * (1 - t);
    // The hands of the church clock for a Date: angles from 12, clockwise.
    function hands(date) {
        const m = date.getMinutes() + date.getSeconds() / 60, h = (date.getHours() % 12) + m / 60;
        return { hour: h / 12 * TAU, minute: m / 60 * TAU };
    }
    // A walk cycle: 0 to 1 over a stride, to the swing of a leg (−1 to 1).
    const stride = phase => Math.sin(phase * TAU);

    return { TAU, clamp, lerp, smooth, rng, hash, noise, ridge, FRAMINGS, GROUND, LAYERS, frame, laneScale, WALLS, PAINTS, DOORS, ROOFS, AWNINGS, BULBS, PRESENTS, SHOPS, BOOKS, PUBS, WORKS,
        building, square, church, park, treelot, alley, wall, kiosk, SET, CIVIC, Street, HILL_TILE, MOUNT_TILE, hillY, hillTile, mountY, lampsBetween, swag, hands, stride };
})();
