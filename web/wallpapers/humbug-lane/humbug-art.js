// Humbug Lane's art (SPEC §10.45): what a lot, a hill or a stretch of
// pavement looks like, said once, in shapes any pen can draw
// (humbug-pens.js). Metres, y up from the lot's foot.
//
// A lot is drawn in one of three modes:
//   dark    every window unlit: the sprite the frame blits
//   lit     every window lit, through a clip of the windows only: the frame
//           lays a lit window's piece of this over the dark one
//   static  windows lit as the lot says, their halos baked in: the back
//           street and the hills, where nobody taps
// So the wreath across a lit window is still across it, and a window can go
// on or off without anything being drawn again.

const HumbugArt = (() => {
    const L = HumbugLogic, { TAU, clamp, lerp, hash } = L;
    const LIT = '#ffd27a', HOT = '#fff2c8', AMBER = '#ffb24a', GLASS = '#18223e', SNOW = '#f4f7ff', SHADE = '#c4d2f0', FIR = '#1f4d36', FIRD = '#153824', GOLD = '#e8c96a', IRON = '#23252e', RED = '#b3261e', WOOD = '#5a3a24', CREAM = '#efe6d0', HOLLY = '#1f6a3a';

    // ---- Small things everything is trimmed with ---------------------------------
    // Snow lying along a level edge, in lumps.
    function snowCap(g, x, y, w, d = 0.16, k = 0) {
        const n = Math.max(2, Math.round(w / 0.42)), pts = [[x - 0.06, y - 0.03]];
        for (let i = 0; i <= n; i++) pts.push([x - 0.06 + (w + 0.12) * i / n, y + d * (0.6 + 0.4 * Math.sin(i * 2.3 + x * 3.1 + k))]);
        pts.push([x + w + 0.06, y - 0.03]);
        g.poly(pts, SNOW, { mat: 'snow', grad: 0.07, wob: 0.02 });
    }
    function icicles(g, x, y, w, r) {
        for (let ix = x + 0.15; ix < x + w - 0.1; ix += 0.16 + r() * 0.3) { const l = 0.12 + r() * r() * 0.5; g.poly([[ix - 0.035, y], [ix + 0.035, y], [ix, y - l]], '#dfeaff', { mat: 'snow', edge: false, a: 0.85, wob: 0 }); }
    }
    // A bow of ribbon.
    function bow(g, x, y, s = 0.22, col = RED) {
        g.poly([[x, y], [x - s, y + s * 0.6], [x - s, y - s * 0.5]], col, { mat: 'cloth' }); g.poly([[x, y], [x + s, y + s * 0.6], [x + s, y - s * 0.5]], col, { mat: 'cloth' });
        g.poly([[x, y], [x - s * 0.5, y - s * 1.3], [x - s * 0.1, y - s * 1.1]], col, { mat: 'cloth', edge: false }); g.poly([[x, y], [x + s * 0.5, y - s * 1.3], [x + s * 0.1, y - s * 1.1]], col, { mat: 'cloth', edge: false });
        g.dot(x, y, s * 0.28, col, { l: 1.25 });
    }
    function wreath(g, x, y, rad, r, far) {
        if (far) { g.dot(x, y, rad, HOLLY, { edge: false }); g.dot(x, y - rad * 0.8, rad * 0.35, RED, { edge: false }); return; }
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.dot(x + Math.cos(a) * rad * 0.78, y + Math.sin(a) * rad * 0.78, rad * 0.36, i % 2 ? HOLLY : FIR, { edge: false, mat: 'leaf' }); }
        for (let i = 0; i < 5; i++) { const a = (i / 5 + 0.07) * TAU; g.dot(x + Math.cos(a) * rad * 0.78, y + Math.sin(a) * rad * 0.78, rad * 0.11, RED, { edge: false, l: 1.2 }); }
        bow(g, x, y - rad * 0.82, rad * 0.5);
    }
    // A swag of greenery between two points, with a bow at each end.
    function garland(g, x0, y0, x1, y1, sag, far) {
        const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.28)), pts = [];
        for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(x0, x1, t), lerp(y0, y1, t) + L.swag(t, sag)]); }
        g.line(pts, far ? 0.22 : 0.26, FIR, { mat: 'leaf' });
        if (far) return;
        for (let i = 1; i < n; i += 2) g.dot(pts[i][0], pts[i][1] + 0.05, 0.1, HOLLY, { edge: false, mat: 'leaf' });
        for (let i = 2; i < n; i += 4) g.dot(pts[i][0], pts[i][1] - 0.06, 0.055, RED, { edge: false, l: 1.2 });
    }
    // A string of bulbs. They are lights: remembered, so a few can twinkle.
    function string(g, x0, y0, x1, y1, sag, key, far) {
        const cols = L.BULBS[key] || L.BULBS.classic, len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / (far ? 0.7 : 0.42))), pts = [];
        for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(x0, x1, t), lerp(y0, y1, t) + L.swag(t, sag)]); }
        g.line(pts, 0.03, '#1c1f24', { edge: false, wob: 0 });
        for (let i = 0; i <= n; i++) bulb(g, pts[i][0], pts[i][1] - 0.05, cols[(i + Math.round(x0 * 3)) % cols.length], far ? 0.075 : 0.065);
    }
    function bulb(g, x, y, col, rad = 0.065) {
        g.dot(x, y, rad, col, { emit: true, edge: false });
        g.glow(x, y, rad * 4.5, col, 0.5);
        if (g.rec) g.rec.bulbs.push([x, y, col, rad]);
    }
    // A fir: tiers of boughs with snow on them; lit, a star on top.
    function fir(g, x, y, h, o = {}) {
        const w = h * (o.slim ? 0.34 : 0.46), tiers = o.far ? 3 : Math.max(3, Math.round(h / 0.9)), r = L.rng(hash(o.seed || 1, Math.round(x * 31)));
        if (!o.cut) g.rect(x - h * 0.03, y, h * 0.06, h * 0.14, WOOD, { mat: 'wood' });
        for (let t = 0; t < tiers; t++) {
            const f0 = t / tiers, f1 = (t + 1.5) / tiers, yb = y + h * (0.08 + f0 * 0.86), yt = Math.min(y + h, y + h * (0.08 + f1 * 0.86)), hw = w * (1 - f0 * 0.82) * (0.92 + r() * 0.16);
            g.poly([[x - hw, yb], [x - hw * 0.5, yb - h * 0.02], [x, yb + h * 0.01], [x + hw * 0.5, yb - h * 0.02], [x + hw, yb], [x + hw * 0.25, yt], [x - hw * 0.25, yt]], t % 2 ? FIR : FIRD, { mat: 'leaf', grad: 0.12 });
            if (o.snow !== false) g.poly([[x - hw * 0.72, yb + (yt - yb) * 0.22], [x - hw * 0.2, yb + (yt - yb) * 0.34], [x + hw * 0.5, yb + (yt - yb) * 0.2], [x + hw * 0.3, yb + (yt - yb) * 0.62], [x - hw * 0.2, yb + (yt - yb) * 0.7]], SNOW, { mat: 'snow', edge: false, a: 0.92 });
        }
        if (o.bulbs) {
            const cols = L.BULBS[o.bulbs] || L.BULBS.classic, n = Math.round(h * (o.far ? 2.2 : 3.4));
            for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, hw = w * (1 - f * 0.86) * 0.86; bulb(g, x + (r() * 2 - 1) * hw, y + h * (0.12 + f * 0.8), cols[i % cols.length], o.far ? 0.09 : Math.max(0.06, h * 0.012)); }
            g.pool(x, y + h * 0.45, h * 0.75, 0.55, '#ffc070');
        }
        if (o.star) { star(g, x, y + h + h * 0.02, Math.max(0.2, h * 0.055)); g.glow(x, y + h, h * 0.22, '#ffe9a0', 0.8); }
    }
    function star(g, x, y, s, col = '#ffe58a') {
        const pts = [];
        for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, rr = i % 2 ? s * 0.42 : s; pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
        g.poly(pts, col, { emit: true, wob: 0 });
    }
    function present(g, x, y, w, h, col, rib = GOLD) {
        g.rect(x - w / 2, y, w, h, col, { mat: 'cloth' });
        g.rect(x - w * 0.09, y, w * 0.18, h, rib, { edge: false }); g.rect(x - w / 2, y + h * 0.42, w, h * 0.16, rib, { edge: false });
        bow(g, x, y + h + w * 0.06, w * 0.24, rib);
    }
    // A heap of them: a back row, then a front row before it.
    function presents(g, x, y, n, r, spread = 1) {
        const back = n > 5 ? Math.ceil(n / 2) : 0;
        for (let i = 0; i < n; i++) {
            const row = i < back ? 0 : 1, m = row ? n - back : back, j = row ? i - back : i, w = (0.3 + r() * 0.4) * (n > 8 ? 1.5 : 1);
            present(g, x + (j - (m - 1) / 2) * 0.5 * spread * (n > 8 ? 1.5 : 1) + (r() - 0.5) * 0.2, y + (row ? 0 : 0.12), w, (0.24 + r() * 0.36) * (n > 8 ? 1.5 : 1) + (row ? 0 : 0.3), r.pick(L.PRESENTS), r.chance(0.5) ? GOLD : CREAM);
        }
    }
    function lantern(g, x, y, s = 1, lit = true) {
        g.line([[x - 0.3 * s, y + 0.34 * s], [x, y + 0.34 * s], [x, y + 0.2 * s]], 0.05 * s, IRON, { edge: false });
        g.poly([[x - 0.13 * s, y - 0.18 * s], [x + 0.13 * s, y - 0.18 * s], [x + 0.17 * s, y + 0.12 * s], [x - 0.17 * s, y + 0.12 * s]], lit ? HOT : GLASS, { emit: lit });
        g.poly([[x - 0.2 * s, y + 0.12 * s], [x + 0.2 * s, y + 0.12 * s], [x, y + 0.27 * s]], IRON, {}); g.rect(x - 0.15 * s, y - 0.23 * s, 0.3 * s, 0.05 * s, IRON, { edge: false });
        snowCap(g, x - 0.16 * s, y + 0.2 * s, 0.32 * s, 0.07);
        if (lit) g.glow(x, y, 1.5 * s, '#ffc878', 0.85);
    }
    function barrel(g, x, y, s = 1) {
        g.poly([[x - 0.3 * s, y], [x + 0.3 * s, y], [x + 0.36 * s, y + 0.45 * s], [x + 0.3 * s, y + 0.9 * s], [x - 0.3 * s, y + 0.9 * s], [x - 0.36 * s, y + 0.45 * s]], '#7a4e2c', { mat: 'wood' });
        for (const f of [0.18, 0.72]) g.rect(x - 0.34 * s, y + f * s, 0.68 * s, 0.07 * s, IRON, { edge: false });
        snowCap(g, x - 0.3 * s, y + 0.9 * s, 0.6 * s, 0.1);
    }

    // ---- Things in a shop's window --------------------------------------------------
    const GOODS = {
        bakery: ['loaf', 'cake', 'pudding', 'loaf', 'bun', 'cake'], toys: ['teddy', 'drum', 'soldier', 'ball', 'horse', 'soldier'], books: ['books', 'books', 'books', 'globe'],
        sweets: ['jar', 'cane', 'jar', 'jar', 'cane'], poulterer: ['goose', 'goose', 'turkey', 'goose'], chandler: ['candle', 'candle', 'lamp', 'candle', 'candle'],
        clocks: ['clock', 'tallclock', 'clock', 'clock'], hats: ['tophat', 'bonnet', 'tophat', 'bonnet'], grocer: ['oranges', 'crate', 'apples', 'jar'],
        apothecary: ['bottle', 'bottle', 'bottle', 'jar', 'bottle'], music: ['fiddle', 'horn', 'drum', 'fiddle'], post: ['parcel', 'parcel', 'letters', 'parcel'],
        tea: ['teapot', 'cake', 'cup', 'teapot', 'bun'], pies: ['pie', 'pie', 'pudding', 'pie'], pub: [],
        puppets: ['theatre', 'puppet', 'marionette', 'theatre'], glass: ['bauble', 'vase', 'bauble', 'bauble'], cheese: ['wheel', 'wedge', 'wheel', 'wheel'],
        printer: ['press', 'sheets', 'books', 'sheets'], umbrellas: ['brolly', 'walkingcane', 'brolly', 'brolly'], pawn: ['clock', 'fiddle', 'ring', 'teapot', 'lamp'],
        fish: ['fish', 'fish', 'crab', 'fish'], lanterns: ['lantern', 'lantern', 'lantern'], birds: ['cage', 'cage', 'cage'],
        antiquarian: ['folio', 'books', 'hourglass', 'folio'], childrens: ['picturebook', 'rocking', 'picturebook', 'kite'], maps: ['globe', 'chart', 'compass', 'chart'],
        secondhand: ['stack', 'books', 'stack', 'books'], tales: ['folio', 'raven', 'candle', 'crystal'], poetry: ['quill', 'scroll', 'books', 'quill'],
        stationer: ['inkpot', 'quill', 'letters', 'sealwax'], bookcat: ['stack', 'catbook', 'teapot', 'stack'],
    };
    const SPINES = [RED, '#1f5a3a', '#22438a', '#8a5a34', '#c89a1f', '#3a2a5a', '#1f5560'];
    function goods(g, kind, x, y, s, r) {
        const D = { emit: true, edge: false }, c = (col, k = 0.9) => ({ ...D, l: k });        // behind lit glass: its own colour, a little dimmed
        switch (kind) {
            case 'loaf': g.ell(x, y + 0.12 * s, 0.26 * s, 0.13 * s, '#c88a3a', c()); g.line([[x - 0.12 * s, y + 0.18 * s], [x - 0.06 * s, y + 0.1 * s]], 0.03 * s, '#8a5a24', D); g.line([[x + 0.04 * s, y + 0.2 * s], [x + 0.1 * s, y + 0.1 * s]], 0.03 * s, '#8a5a24', D); break;
            case 'bun': for (const dx of [-0.14, 0.02, 0.17]) g.dot(x + dx * s, y + 0.08 * s, 0.085 * s, '#b87830', c()); break;
            case 'cake': g.rect(x - 0.2 * s, y, 0.4 * s, 0.2 * s, '#f1ead6', c()); g.rect(x - 0.14 * s, y + 0.2 * s, 0.28 * s, 0.15 * s, '#f6f0e0', c()); g.dot(x, y + 0.4 * s, 0.05 * s, RED, D); g.rect(x - 0.2 * s, y + 0.08 * s, 0.4 * s, 0.04 * s, RED, D); break;
            case 'pudding': g.ell(x, y + 0.16 * s, 0.2 * s, 0.17 * s, '#4a2a1c', c(1.1)); g.ell(x, y + 0.27 * s, 0.14 * s, 0.07 * s, '#f6f0e0', D); g.dot(x, y + 0.36 * s, 0.04 * s, RED, D); g.dot(x - 0.06 * s, y + 0.36 * s, 0.045 * s, HOLLY, D); break;
            case 'teddy': g.ell(x, y + 0.15 * s, 0.14 * s, 0.16 * s, '#a8743a', c()); g.dot(x, y + 0.37 * s, 0.11 * s, '#a8743a', c()); g.dot(x - 0.09 * s, y + 0.46 * s, 0.045 * s, '#a8743a', D); g.dot(x + 0.09 * s, y + 0.46 * s, 0.045 * s, '#a8743a', D); g.rect(x - 0.07 * s, y + 0.26 * s, 0.14 * s, 0.035 * s, RED, D); break;
            case 'drum': g.rect(x - 0.17 * s, y, 0.34 * s, 0.26 * s, RED, c()); g.rect(x - 0.17 * s, y, 0.34 * s, 0.05 * s, GOLD, D); g.rect(x - 0.17 * s, y + 0.21 * s, 0.34 * s, 0.05 * s, GOLD, D); break;
            case 'soldier': g.rect(x - 0.06 * s, y, 0.12 * s, 0.2 * s, '#22335a', c()); g.rect(x - 0.07 * s, y + 0.2 * s, 0.14 * s, 0.17 * s, RED, c()); g.dot(x, y + 0.42 * s, 0.05 * s, '#e8b890', D); g.rect(x - 0.055 * s, y + 0.46 * s, 0.11 * s, 0.14 * s, '#1c1f24', D); break;
            case 'ball': g.dot(x, y + 0.14 * s, 0.14 * s, '#22438a', c()); g.line([[x - 0.13 * s, y + 0.14 * s], [x + 0.13 * s, y + 0.14 * s]], 0.045 * s, '#ffc83a', D); break;
            case 'horse': g.ell(x, y + 0.22 * s, 0.2 * s, 0.1 * s, '#e9e2d0', c()); g.poly([[x + 0.12 * s, y + 0.26 * s], [x + 0.26 * s, y + 0.44 * s], [x + 0.3 * s, y + 0.36 * s], [x + 0.2 * s, y + 0.22 * s]], '#e9e2d0', c()); g.line([[x - 0.26 * s, y + 0.06 * s], [x, y - 0.0 * s], [x + 0.26 * s, y + 0.06 * s]], 0.04 * s, RED, D); g.line([[x - 0.12 * s, y + 0.2 * s], [x - 0.14 * s, y + 0.04 * s]], 0.035 * s, '#e9e2d0', D); g.line([[x + 0.1 * s, y + 0.2 * s], [x + 0.12 * s, y + 0.04 * s]], 0.035 * s, '#e9e2d0', D); break;
            case 'books': { let yy = y; for (let i = 0; i < 4; i++) { const w = (0.3 + r() * 0.14) * s, h = (0.06 + r() * 0.03) * s; g.rect(x - w / 2 + (r() - 0.5) * 0.06 * s, yy, w, h, r.pick([RED, '#1f5a3a', '#22438a', '#8a5a34', '#c89a1f']), c()); yy += h; } break; }
            case 'globe': g.dot(x, y + 0.24 * s, 0.15 * s, '#3a7a9a', c()); g.ell(x - 0.03 * s, y + 0.27 * s, 0.07 * s, 0.05 * s, '#6a9a4a', D); g.rect(x - 0.02 * s, y, 0.04 * s, 0.1 * s, '#6a4a2a', D); break;
            case 'jar': g.rect(x - 0.1 * s, y, 0.2 * s, 0.3 * s, '#fff6dc', { ...D, a: 0.5 }); for (let i = 0; i < 7; i++) g.dot(x + (r() - 0.5) * 0.14 * s, y + (0.03 + r() * 0.2) * s, 0.03 * s, r.pick([RED, '#3ad06a', '#ffc83a', '#f6f0e0', '#e0732a']), D); g.rect(x - 0.11 * s, y + 0.3 * s, 0.22 * s, 0.05 * s, '#8a5a34', D); break;
            case 'cane': g.line([[x, y], [x, y + 0.34 * s], [x + 0.05 * s, y + 0.4 * s], [x + 0.11 * s, y + 0.34 * s]], 0.05 * s, '#f6f0e0', D); for (let i = 0; i < 4; i++) g.line([[x - 0.022 * s, y + (0.03 + i * 0.085) * s], [x + 0.022 * s, y + (0.07 + i * 0.085) * s]], 0.03 * s, RED, D); break;
            case 'goose': g.line([[x, y + 0.62 * s], [x, y + 0.5 * s]], 0.025 * s, '#3a2a20', D); g.ell(x, y + 0.3 * s, 0.11 * s, 0.2 * s, '#f1ead6', c()); g.line([[x, y + 0.12 * s], [x + 0.03 * s, y]], 0.05 * s, '#f1ead6', D); g.dot(x + 0.03 * s, y - 0.02 * s, 0.035 * s, '#e0a03a', D); break;
            case 'turkey': g.line([[x, y + 0.66 * s], [x, y + 0.56 * s]], 0.03 * s, '#3a2a20', D); g.ell(x, y + 0.3 * s, 0.2 * s, 0.27 * s, '#c89a6a', c()); g.ell(x, y + 0.36 * s, 0.13 * s, 0.16 * s, '#e0b888', D); g.line([[x, y + 0.04 * s], [x + 0.03 * s, y - 0.08 * s]], 0.06 * s, '#c89a6a', D); bow(g, x, y + 0.56 * s, 0.09 * s, RED); break;
            case 'candle': g.rect(x - 0.035 * s, y, 0.07 * s, (0.18 + r() * 0.2) * s, '#f6f0e0', D); flame(g, x, y + 0.42 * s, 0.07 * s); break;
            case 'lamp': g.rect(x - 0.09 * s, y, 0.18 * s, 0.07 * s, '#8a6a2a', D); g.ell(x, y + 0.2 * s, 0.1 * s, 0.14 * s, '#fff0c0', D); g.glow(x, y + 0.2 * s, 0.4 * s, '#ffe090', 0.5); break;
            case 'clock': g.dot(x, y + 0.2 * s, 0.17 * s, '#8a5a34', c()); g.dot(x, y + 0.2 * s, 0.12 * s, '#fff6dc', D); g.line([[x, y + 0.2 * s], [x, y + 0.29 * s]], 0.02 * s, '#1c1f24', D); g.line([[x, y + 0.2 * s], [x + 0.06 * s, y + 0.17 * s]], 0.02 * s, '#1c1f24', D); break;
            case 'tallclock': g.rect(x - 0.1 * s, y, 0.2 * s, 0.62 * s, '#6a3f24', c()); g.dot(x, y + 0.5 * s, 0.075 * s, '#fff6dc', D); g.dot(x, y + 0.2 * s, 0.045 * s, GOLD, D); break;
            case 'tophat': g.rect(x - 0.02 * s, y, 0.04 * s, 0.14 * s, '#8a6a4a', D); g.rect(x - 0.11 * s, y + 0.16 * s, 0.22 * s, 0.24 * s, '#1c1f24', c(1.3)); g.rect(x - 0.18 * s, y + 0.14 * s, 0.36 * s, 0.04 * s, '#1c1f24', c(1.3)); g.rect(x - 0.11 * s, y + 0.18 * s, 0.22 * s, 0.045 * s, RED, D); break;
            case 'bonnet': g.rect(x - 0.02 * s, y, 0.04 * s, 0.14 * s, '#8a6a4a', D); g.ell(x, y + 0.24 * s, 0.16 * s, 0.12 * s, r.pick(['#22438a', '#1f5a3a', '#c89a1f']), c()); g.line([[x - 0.14 * s, y + 0.2 * s], [x + 0.14 * s, y + 0.2 * s]], 0.035 * s, CREAM, D); break;
            case 'oranges': for (const [dx, dy] of [[-0.12, 0], [0, 0], [0.12, 0], [-0.06, 0.1], [0.06, 0.1], [0, 0.2]]) g.dot(x + dx * s, y + (dy + 0.06) * s, 0.065 * s, '#f08a1c', D); break;
            case 'apples': for (const [dx, dy] of [[-0.12, 0], [0, 0], [0.12, 0], [-0.06, 0.1], [0.06, 0.1]]) g.dot(x + dx * s, y + (dy + 0.06) * s, 0.065 * s, r.chance(0.5) ? '#b3261e' : '#6a9a3a', D); break;
            case 'crate': g.rect(x - 0.2 * s, y, 0.4 * s, 0.2 * s, '#a8804a', c()); for (const dx of [-0.12, 0, 0.12]) g.dot(x + dx * s, y + 0.22 * s, 0.06 * s, '#f08a1c', D); break;
            case 'bottle': { const col = r.pick(['#d83a2a', '#2aa0d8', '#3ac06a', '#e0a020', '#8a4ad0']); g.poly([[x - 0.08 * s, y], [x + 0.08 * s, y], [x + 0.09 * s, y + 0.2 * s], [x + 0.03 * s, y + 0.28 * s], [x + 0.03 * s, y + 0.4 * s], [x - 0.03 * s, y + 0.4 * s], [x - 0.03 * s, y + 0.28 * s], [x - 0.09 * s, y + 0.2 * s]], col, { ...D, l: 1.15 }); g.glow(x, y + 0.15 * s, 0.34 * s, col, 0.45); break; }
            case 'fiddle': g.ell(x, y + 0.12 * s, 0.1 * s, 0.12 * s, '#a85a2a', c()); g.ell(x, y + 0.3 * s, 0.08 * s, 0.09 * s, '#a85a2a', c()); g.line([[x, y + 0.36 * s], [x, y + 0.62 * s]], 0.035 * s, '#3a2418', D); break;
            case 'horn': g.poly([[x - 0.2 * s, y + 0.1 * s], [x + 0.14 * s, y + 0.18 * s], [x + 0.26 * s, y + 0.34 * s], [x + 0.26 * s, y + 0.02 * s], [x + 0.14 * s, y + 0.12 * s]], '#e0b040', c(1.1)); break;
            case 'parcel': present(g, x, y, 0.3 * s, 0.24 * s, '#b08a5a', '#8a2a1e'); break;
            case 'letters': for (let i = 0; i < 3; i++) g.rect(x - 0.16 * s + i * 0.05 * s, y + i * 0.05 * s, 0.26 * s, 0.16 * s, '#f6f0e0', c(1 - i * 0.06)); g.dot(x + 0.06 * s, y + 0.19 * s, 0.03 * s, RED, D); break;
            case 'teapot': g.ell(x, y + 0.14 * s, 0.16 * s, 0.13 * s, '#b06a3a', c(1.1)); g.line([[x + 0.14 * s, y + 0.14 * s], [x + 0.26 * s, y + 0.24 * s]], 0.045 * s, '#b06a3a', D); g.dot(x, y + 0.29 * s, 0.035 * s, '#b06a3a', D); break;
            case 'cup': g.rect(x - 0.07 * s, y, 0.14 * s, 0.11 * s, '#f6f0e0', c()); g.rect(x - 0.11 * s, y - 0.02 * s, 0.22 * s, 0.025 * s, '#f6f0e0', D); break;
            case 'pie': g.ell(x, y + 0.08 * s, 0.2 * s, 0.09 * s, '#c88a3a', c()); g.ell(x, y + 0.11 * s, 0.15 * s, 0.05 * s, '#e0a85a', D); g.line([[x - 0.04 * s, y + 0.2 * s], [x - 0.01 * s, y + 0.28 * s], [x - 0.05 * s, y + 0.36 * s]], 0.02 * s, '#fff6dc', { ...D, a: 0.6 }); break;
            // The toy theatre: a proscenium, red curtains drawn back, a painted backcloth.
            case 'theatre': g.rect(x - 0.24 * s, y, 0.48 * s, 0.5 * s, '#8a2a1e', c()); g.rect(x - 0.18 * s, y + 0.06 * s, 0.36 * s, 0.32 * s, '#2a5a8a', c(1.1)); g.ell(x, y + 0.1 * s, 0.16 * s, 0.05 * s, '#f1ead6', D); g.poly([[x - 0.18 * s, y + 0.38 * s], [x - 0.08 * s, y + 0.38 * s], [x - 0.18 * s, y + 0.12 * s]], RED, D); g.poly([[x + 0.18 * s, y + 0.38 * s], [x + 0.08 * s, y + 0.38 * s], [x + 0.18 * s, y + 0.12 * s]], RED, D); g.poly([[x - 0.26 * s, y + 0.5 * s], [x + 0.26 * s, y + 0.5 * s], [x, y + 0.66 * s]], GOLD, D); break;
            case 'puppet': g.line([[x, y + 0.7 * s], [x, y + 0.42 * s]], 0.012 * s, '#3a2a20', D); g.line([[x - 0.12 * s, y + 0.7 * s], [x + 0.12 * s, y + 0.7 * s]], 0.03 * s, '#6a4a2a', D); g.poly([[x - 0.1 * s, y + 0.06 * s], [x + 0.1 * s, y + 0.06 * s], [x + 0.06 * s, y + 0.3 * s], [x - 0.06 * s, y + 0.3 * s]], r.pick([RED, '#22438a', '#1f5a3a']), c()); g.dot(x, y + 0.36 * s, 0.065 * s, '#f0c8a0', D); g.poly([[x - 0.07 * s, y + 0.4 * s], [x + 0.07 * s, y + 0.4 * s], [x + 0.1 * s, y + 0.5 * s]], '#c89a1f', D); break;
            case 'marionette': for (const dx of [-0.1, 0, 0.1]) g.line([[x + dx * s, y + 0.72 * s], [x + dx * 0.6 * s, y + 0.3 * s]], 0.01 * s, '#3a2a20', D); g.ell(x, y + 0.2 * s, 0.07 * s, 0.12 * s, '#e9e2d0', c()); g.dot(x, y + 0.38 * s, 0.06 * s, '#f0c8a0', D); g.line([[x - 0.05 * s, y + 0.08 * s], [x - 0.08 * s, y - 0.06 * s]], 0.03 * s, '#22335a', D); g.line([[x + 0.05 * s, y + 0.08 * s], [x + 0.1 * s, y - 0.04 * s]], 0.03 * s, '#22335a', D); break;
            case 'bauble': { const col = r.pick(['#d83a2a', '#2aa0d8', '#e0a020', '#3ac06a', '#c0c8d8']); g.line([[x, y + 0.7 * s], [x, y + 0.42 * s]], 0.012 * s, '#c89a1f', D); g.dot(x, y + 0.3 * s, 0.12 * s, col, { ...D, l: 1.15 }); g.dot(x - 0.04 * s, y + 0.34 * s, 0.035 * s, '#ffffff', { ...D, a: 0.7 }); g.rect(x - 0.03 * s, y + 0.41 * s, 0.06 * s, 0.04 * s, GOLD, D); break; }
            case 'vase': { const col = r.pick(['#2aa0d8', '#3ac06a', '#e0a020']); g.poly([[x - 0.07 * s, y], [x + 0.07 * s, y], [x + 0.13 * s, y + 0.22 * s], [x + 0.05 * s, y + 0.4 * s], [x + 0.08 * s, y + 0.46 * s], [x - 0.08 * s, y + 0.46 * s], [x - 0.05 * s, y + 0.4 * s], [x - 0.13 * s, y + 0.22 * s]], col, { ...D, a: 0.8, l: 1.15 }); g.glow(x, y + 0.2 * s, 0.3 * s, col, 0.4); break; }
            case 'wheel': g.rect(x - 0.24 * s, y, 0.48 * s, 0.2 * s, '#e8c14a', c()); g.ell(x, y + 0.2 * s, 0.24 * s, 0.05 * s, '#f0d070', D); g.ell(x, y, 0.24 * s, 0.05 * s, '#c8a03a', D); g.rect(x - 0.24 * s, y + 0.06 * s, 0.48 * s, 0.04 * s, '#c8a03a', D); break;
            case 'wedge': g.poly([[x - 0.18 * s, y], [x + 0.2 * s, y], [x + 0.2 * s, y + 0.22 * s]], '#f0d070', c()); for (const [dx, dy] of [[0.06, 0.05], [0.12, 0.1], [0.02, 0.03]]) g.dot(x + dx * s, y + dy * s, 0.018 * s, '#c8a03a', D); break;
            case 'press': g.rect(x - 0.2 * s, y, 0.4 * s, 0.1 * s, '#3a3a44', c()); g.rect(x - 0.16 * s, y + 0.1 * s, 0.05 * s, 0.4 * s, '#3a3a44', D); g.rect(x + 0.11 * s, y + 0.1 * s, 0.05 * s, 0.4 * s, '#3a3a44', D); g.rect(x - 0.18 * s, y + 0.46 * s, 0.36 * s, 0.07 * s, '#3a3a44', D); g.rect(x - 0.12 * s, y + 0.12 * s, 0.24 * s, 0.03 * s, '#f6f0e0', D); break;
            case 'sheets': for (let i = 0; i < 2; i++) { const sx = x - 0.13 * s + i * 0.15 * s; g.rect(sx - 0.06 * s, y + 0.2 * s, 0.13 * s, 0.4 * s, '#f6f0e0', c(1 - i * 0.05)); for (let j = 0; j < 4; j++) g.rect(sx - 0.04 * s, y + (0.48 - j * 0.07) * s, 0.09 * s, 0.015 * s, '#2a2420', D); } g.line([[x - 0.28 * s, y + 0.62 * s], [x + 0.28 * s, y + 0.62 * s]], 0.012 * s, '#6a4a2a', D); break;
            case 'brolly': { const col = r.pick([RED, '#1f5a3a', '#22335a', '#1c1f24']); g.line([[x, y], [x, y + 0.5 * s]], 0.025 * s, '#3a2a20', D); g.line([[x, y], [x + 0.05 * s, y - 0.04 * s], [x + 0.09 * s, y]], 0.025 * s, '#3a2a20', D); g.poly([[x - 0.06 * s, y + 0.18 * s], [x + 0.06 * s, y + 0.18 * s], [x + 0.03 * s, y + 0.56 * s], [x - 0.03 * s, y + 0.56 * s]], col, c()); break; }
            case 'walkingcane': g.line([[x, y], [x, y + 0.5 * s], [x + 0.04 * s, y + 0.58 * s], [x + 0.1 * s, y + 0.55 * s]], 0.035 * s, '#6a3f24', D); g.rect(x - 0.025 * s, y + 0.44 * s, 0.05 * s, 0.03 * s, GOLD, D); break;
            case 'ring': g.rect(x - 0.12 * s, y, 0.24 * s, 0.14 * s, '#22335a', c()); g.dot(x, y + 0.2 * s, 0.07 * s, GOLD, D); g.dot(x, y + 0.2 * s, 0.04 * s, '#22335a', D); g.dot(x, y + 0.28 * s, 0.03 * s, '#bfe4ff', { ...D, l: 1.3 }); break;
            case 'fish': g.ell(x, y + 0.1 * s, 0.2 * s, 0.07 * s, '#a8b4c8', c(1.1)); g.poly([[x + 0.18 * s, y + 0.1 * s], [x + 0.3 * s, y + 0.18 * s], [x + 0.3 * s, y + 0.02 * s]], '#a8b4c8', D); g.dot(x - 0.13 * s, y + 0.12 * s, 0.018 * s, '#1c1f24', D); g.ell(x, y + 0.02 * s, 0.26 * s, 0.03 * s, '#dfeaff', { ...D, a: 0.7 }); break;
            case 'crab': g.ell(x, y + 0.08 * s, 0.14 * s, 0.08 * s, '#d8502a', c()); for (const sd of [-1, 1]) { g.line([[x + sd * 0.12 * s, y + 0.1 * s], [x + sd * 0.22 * s, y + 0.2 * s]], 0.025 * s, '#d8502a', D); g.dot(x + sd * 0.23 * s, y + 0.22 * s, 0.035 * s, '#d8502a', D); } break;
            case 'lantern': { const col = r.pick(['#ffd27a', '#ff8a5a', '#8ae0ff', '#a0ff9a', '#ffe9a0']); g.line([[x, y + 0.7 * s], [x, y + 0.5 * s]], 0.012 * s, IRON, D); g.rect(x - 0.08 * s, y + 0.2 * s, 0.16 * s, 0.26 * s, col, { ...D, l: 1.2 }); g.poly([[x - 0.11 * s, y + 0.46 * s], [x + 0.11 * s, y + 0.46 * s], [x, y + 0.54 * s]], IRON, D); g.rect(x - 0.09 * s, y + 0.16 * s, 0.18 * s, 0.04 * s, IRON, D); g.glow(x, y + 0.33 * s, 0.45 * s, col, 0.6); break; }
            case 'cage': g.line([[x, y + 0.7 * s], [x, y + 0.52 * s]], 0.012 * s, IRON, D); g.ell(x, y + 0.42 * s, 0.14 * s, 0.1 * s, GOLD, { ...D, a: 0.9 }); for (const dx of [-0.12, -0.06, 0, 0.06, 0.12]) g.line([[x + dx * s, y + 0.1 * s], [x + dx * 0.9 * s, y + 0.45 * s]], 0.008 * s, GOLD, D); g.rect(x - 0.14 * s, y + 0.08 * s, 0.28 * s, 0.03 * s, GOLD, D); g.dot(x + 0.02 * s, y + 0.2 * s, 0.05 * s, r.pick(['#ffd23a', '#e0562a', '#5ac06a']), D); break;
            case 'folio': g.rect(x - 0.2 * s, y, 0.4 * s, 0.07 * s, '#5a2a1c', c()); g.rect(x - 0.17 * s, y + 0.07 * s, 0.34 * s, 0.06 * s, '#3a2a1c', c()); g.poly([[x - 0.2 * s, y + 0.15 * s], [x, y + 0.2 * s], [x + 0.2 * s, y + 0.15 * s], [x + 0.2 * s, y + 0.35 * s], [x, y + 0.4 * s], [x - 0.2 * s, y + 0.35 * s]], '#efe0b8', c()); g.line([[x, y + 0.2 * s], [x, y + 0.4 * s]], 0.012 * s, '#8a6a3a', D); break;
            case 'hourglass': g.rect(x - 0.1 * s, y, 0.2 * s, 0.04 * s, '#6a3f24', D); g.rect(x - 0.1 * s, y + 0.42 * s, 0.2 * s, 0.04 * s, '#6a3f24', D); g.poly([[x - 0.08 * s, y + 0.04 * s], [x + 0.08 * s, y + 0.04 * s], [x, y + 0.23 * s], [x + 0.08 * s, y + 0.42 * s], [x - 0.08 * s, y + 0.42 * s], [x, y + 0.23 * s]], '#fff6dc', { ...D, a: 0.6 }); g.poly([[x - 0.06 * s, y + 0.04 * s], [x + 0.06 * s, y + 0.04 * s], [x, y + 0.14 * s]], '#e0b060', D); break;
            case 'picturebook': g.poly([[x - 0.2 * s, y], [x + 0.2 * s, y], [x + 0.17 * s, y + 0.36 * s], [x - 0.17 * s, y + 0.36 * s]], r.pick(['#e0a020', '#2a8ad0', '#d83a2a', '#3ac06a']), c(1.1)); g.dot(x, y + 0.2 * s, 0.08 * s, '#f6f0e0', D); g.dot(x - 0.02 * s, y + 0.22 * s, 0.035 * s, r.pick(['#8a5a34', '#1c1f24', '#d8842a']), D); g.rect(x - 0.1 * s, y + 0.05 * s, 0.2 * s, 0.03 * s, '#f6f0e0', D); break;
            case 'rocking': g.line([[x - 0.24 * s, y + 0.04 * s], [x, y], [x + 0.24 * s, y + 0.04 * s]], 0.035 * s, RED, D); g.ell(x, y + 0.2 * s, 0.17 * s, 0.08 * s, '#d8b07a', c()); g.ell(x + 0.17 * s, y + 0.32 * s, 0.07 * s, 0.09 * s, '#d8b07a', c()); g.line([[x - 0.1 * s, y + 0.15 * s], [x - 0.12 * s, y + 0.03 * s]], 0.03 * s, '#d8b07a', D); g.line([[x + 0.1 * s, y + 0.15 * s], [x + 0.12 * s, y + 0.03 * s]], 0.03 * s, '#d8b07a', D); g.line([[x + 0.12 * s, y + 0.36 * s], [x + 0.06 * s, y + 0.26 * s]], 0.03 * s, '#5a3a24', D); break;
            case 'kite': g.poly([[x, y + 0.66 * s], [x + 0.14 * s, y + 0.44 * s], [x, y + 0.2 * s], [x - 0.14 * s, y + 0.44 * s]], r.pick(['#d83a2a', '#e0a020', '#2a8ad0']), c(1.1)); g.line([[x, y + 0.2 * s], [x - 0.04 * s, y + 0.08 * s], [x + 0.03 * s, y]], 0.012 * s, '#3a2a20', D); for (const dy of [0.12, 0.04]) bow(g, x, y + dy * s, 0.04 * s, GOLD); break;
            case 'chart': g.rect(x - 0.22 * s, y + 0.06 * s, 0.44 * s, 0.38 * s, '#efe0b8', c()); g.poly([[x - 0.12 * s, y + 0.12 * s], [x - 0.02 * s, y + 0.3 * s], [x + 0.1 * s, y + 0.26 * s], [x + 0.14 * s, y + 0.12 * s]], '#7aa05a', D); g.line([[x - 0.2 * s, y + 0.38 * s], [x + 0.2 * s, y + 0.14 * s]], 0.01 * s, '#8a2a1e', D); g.dot(x + 0.15 * s, y + 0.36 * s, 0.03 * s, '#22438a', D); break;
            case 'compass': g.dot(x, y + 0.18 * s, 0.15 * s, '#c89a1f', c()); g.dot(x, y + 0.18 * s, 0.12 * s, '#f6f0e0', D); g.poly([[x, y + 0.29 * s], [x + 0.03 * s, y + 0.18 * s], [x, y + 0.07 * s], [x - 0.03 * s, y + 0.18 * s]], RED, D); break;
            case 'stack': { let yy = y; for (let i = 0; i < 6; i++) { const w = (0.26 + r() * 0.16) * s, h = (0.05 + r() * 0.04) * s; g.rect(x - w / 2 + (r() - 0.5) * 0.08 * s, yy, w, h, r.pick(SPINES), c()); yy += h; } break; }
            case 'raven': g.ell(x, y + 0.16 * s, 0.11 * s, 0.14 * s, '#1c1a24', c(1.4)); g.dot(x + 0.06 * s, y + 0.33 * s, 0.07 * s, '#1c1a24', c(1.4)); g.poly([[x + 0.11 * s, y + 0.34 * s], [x + 0.2 * s, y + 0.32 * s], [x + 0.11 * s, y + 0.3 * s]], '#3a3a44', D); g.dot(x + 0.08 * s, y + 0.35 * s, 0.015 * s, '#e8d84a', D); g.line([[x - 0.08 * s, y + 0.04 * s], [x - 0.2 * s, y]], 0.04 * s, '#1c1a24', D); break;
            case 'crystal': g.rect(x - 0.08 * s, y, 0.16 * s, 0.06 * s, '#6a3f24', D); g.dot(x, y + 0.17 * s, 0.12 * s, '#a8c0f0', { ...D, a: 0.75, l: 1.2 }); g.glow(x, y + 0.17 * s, 0.35 * s, '#a0b8ff', 0.5); break;
            case 'quill': g.poly([[x - 0.02 * s, y], [x + 0.02 * s, y], [x + 0.16 * s, y + 0.5 * s], [x + 0.06 * s, y + 0.56 * s]], '#f6f0e0', c()); g.line([[x, y], [x + 0.11 * s, y + 0.52 * s]], 0.01 * s, '#c8b89a', D); g.rect(x - 0.08 * s, y - 0.02 * s, 0.16 * s, 0.1 * s, '#1c1f24', D); break;
            case 'scroll': g.rect(x - 0.18 * s, y + 0.08 * s, 0.36 * s, 0.36 * s, '#efe0b8', c()); for (const yy of [0.08, 0.44]) g.ell(x, y + yy * s, 0.2 * s, 0.035 * s, '#d8c08a', D); for (let j = 0; j < 4; j++) g.rect(x - 0.12 * s, y + (0.36 - j * 0.07) * s, 0.24 * s, 0.012 * s, '#5a3a24', D); bow(g, x, y + 0.08 * s, 0.05 * s, RED); break;
            case 'inkpot': g.poly([[x - 0.09 * s, y], [x + 0.09 * s, y], [x + 0.07 * s, y + 0.14 * s], [x - 0.07 * s, y + 0.14 * s]], '#1c2440', c(1.3)); g.rect(x - 0.04 * s, y + 0.14 * s, 0.08 * s, 0.04 * s, '#1c2440', D); g.line([[x, y + 0.16 * s], [x + 0.14 * s, y + 0.5 * s]], 0.02 * s, '#f6f0e0', D); break;
            case 'sealwax': for (let i = 0; i < 3; i++) g.rect(x - 0.16 * s + i * 0.1 * s, y, 0.06 * s, 0.32 * s, [RED, '#22438a', '#1f5a3a'][i], c()); g.dot(x + 0.16 * s, y + 0.06 * s, 0.06 * s, RED, D); break;
            case 'catbook': goods(g, 'stack', x, y, s, r); g.ell(x, y + 0.42 * s, 0.17 * s, 0.07 * s, '#d8842a', c(1.1)); g.dot(x + 0.13 * s, y + 0.46 * s, 0.06 * s, '#d8842a', c(1.1)); g.poly([[x + 0.1 * s, y + 0.5 * s], [x + 0.12 * s, y + 0.56 * s], [x + 0.15 * s, y + 0.51 * s]], '#d8842a', D); g.line([[x - 0.15 * s, y + 0.4 * s], [x - 0.2 * s, y + 0.3 * s]], 0.03 * s, '#d8842a', D); break;
        }
    }
    function flame(g, x, y, s) {
        g.poly([[x - s * 0.5, y], [x, y - s * 0.5], [x + s * 0.5, y], [x, y + s * 1.5]], '#ffb030', { emit: true, edge: false, wob: 0 });
        g.dot(x, y + s * 0.1, s * 0.3, '#fff6c8', { emit: true, edge: false });
        g.glow(x, y + s * 0.4, s * 6, '#ffc060', 0.7);
    }

    // ---- Windows --------------------------------------------------------------------
    // lit: is the light on behind it. glow: bake its halo (static mode).
    // Windows by their shape: each at w.x, w.y, lit or not.
    const E = { emit: true }, paneOf = (w, lit) => lit ? (w.mean ? '#8a6a3a' : LIT) : GLASS;
    function roundWindow(g, b, w, lit, r, far) {
        const { x, y, h } = w, ww = w.w, trim = b.wall.trim, glass = paneOf(w, lit);
        g.dot(x + ww / 2, y + h / 2, ww * 0.62, trim, {}); g.dot(x + ww / 2, y + h / 2, ww * 0.5, glass, lit ? E : {});
        if (!far) { g.line([[x, y + h / 2], [x + ww, y + h / 2]], 0.05, trim, { edge: false }); g.line([[x + ww / 2, y + h / 2 - ww / 2], [x + ww / 2, y + h / 2 + ww / 2]], 0.05, trim, { edge: false }); }
    }
    // Round-topped: a works', a church's stained glass, a belfry's louvres.
    function archWindow(g, b, w, lit, r, far) {
        const { x, y, h } = w, ww = w.w, trim = b.wall.trim, glass = paneOf(w, lit);
        const a = [], n = 8, top = y + h - ww / 2;
        for (let i = 0; i <= n; i++) { const t = i / n * Math.PI; a.push([x + ww / 2 + Math.cos(t) * ww / 2, top + Math.sin(t) * ww / 2]); }
        const out = [[x + ww + 0.1, y - 0.1], ...a.map(p => [x + ww / 2 + (p[0] - x - ww / 2) * 1.14, top + (p[1] - top) * 1.14]), [x - 0.1, y - 0.1]];
        g.poly(out, trim, {});
        if (w.kind === 'belfry') {
            g.poly([[x + ww, y], ...a, [x, y]], lit ? '#c8903a' : '#141a2c', lit ? E : {});
            for (let i = 1; i < 5; i++) g.rect(x, y + h * i / 6, ww, 0.09, trim, { edge: false });
        } else if (w.kind === 'stained') {
            g.poly([[x + ww, y], ...a, [x, y]], lit ? LIT : GLASS, lit ? E : {});
            const cols = [['#d83a2a', '#2a6ad8', '#e0a020'], ['#2aa06a', '#d83a2a', '#3a8ad8'], ['#e0a020', '#2aa06a', '#d83a2a']][w.hue % 3];
            if (lit) for (let j = 0; j < 5; j++) for (let i = 0; i < 2; i++) { const py = y + 0.15 + j * (h - ww * 0.3) / 5, hh = (h - ww * 0.3) / 5 - 0.08; if (py + hh < top + ww * 0.2) g.rect(x + 0.1 + i * (ww / 2 - 0.05), py, ww / 2 - 0.15, hh, cols[(i + j) % 3], { emit: true, edge: false, l: 1.1 }); }
            g.line([[x + ww / 2, y], [x + ww / 2, y + h]], 0.07, trim, { edge: false });
        } else {
            g.poly([[x + ww, y], ...a, [x, y]], glass, lit ? E : {});
            if (!far) { g.line([[x + ww / 2, y], [x + ww / 2, y + h]], 0.06, trim, { edge: false }); for (let i = 1; i < 3; i++) g.line([[x, y + (h - ww / 2) * i / 2.2], [x + ww, y + (h - ww / 2) * i / 2.2]], 0.05, trim, { edge: false }); }
        }
        if (lit && w.candle) flame(g, x + ww / 2, y + 0.3, 0.09);
        if (!far) snowCap(g, x - 0.1, y - 0.1, ww + 0.2, 0.12);
    }
    function dormer(g, b, w, lit, r, far) {
        const { x, y, h } = w, ww = w.w, trim = b.wall.trim, glass = paneOf(w, lit);
        g.poly([[x - 0.18, y - 0.1], [x + ww + 0.18, y - 0.1], [x + ww + 0.18, y + h], [x + ww / 2, y + h + 0.55], [x - 0.18, y + h]], b.wall.col, { l: 0.9 });
        g.rect(x, y, ww, h, glass, lit ? E : {});
        if (!far) { g.line([[x + ww / 2, y], [x + ww / 2, y + h]], 0.05, trim, { edge: false }); g.line([[x, y + h / 2], [x + ww, y + h / 2]], 0.05, trim, { edge: false }); }
        g.poly([[x - 0.3, y + h - 0.02], [x + ww / 2, y + h + 0.66], [x + ww + 0.3, y + h - 0.02], [x + ww + 0.2, y + h + 0.1], [x + ww / 2, y + h + 0.86], [x - 0.2, y + h + 0.1]], SNOW, { mat: 'snow' });
    }
    // A sash window: stone round it, two lights, the snow on its sill.
    function sash(g, b, w, lit, r, far) {
        const { x, y, h } = w, ww = w.w, trim = b.wall.trim, glass = paneOf(w, lit);
        g.rect(x - 0.12, y - 0.14, ww + 0.24, h + 0.3, trim, {});
        g.rect(x, y, ww, h, glass, lit ? E : {});
        if (lit && !w.mean) g.ell(x + ww / 2, y + h * 0.42, ww * 0.4, h * 0.36, HOT, { emit: true, edge: false, a: 0.5 });
        if (lit && !far) {
            if (w.curtain === 1) { g.poly([[x, y + h], [x + ww * 0.42, y + h], [x + ww * 0.12, y + h * 0.35], [x, y + h * 0.3]], '#b0563a', { emit: true, edge: false, l: 1.05 }); g.poly([[x + ww, y + h], [x + ww * 0.58, y + h], [x + ww * 0.88, y + h * 0.35], [x + ww, y + h * 0.3]], '#b0563a', { emit: true, edge: false, l: 1.05 }); }
            if (w.curtain === 2) g.rect(x, y + h * 0.62, ww, h * 0.38, '#e8d8a8', { emit: true, edge: false });
            if (w.tree) { const tx = x + ww * 0.5; g.poly([[tx - ww * 0.36, y + 0.12], [tx + ww * 0.36, y + 0.12], [tx, y + h * 0.9]], '#2a6a3a', { emit: true, edge: false }); const cols = L.BULBS.classic; for (let i = 0; i < 8; i++) { const f = (i + 0.5) / 8; g.dot(tx + (r() - 0.5) * ww * 0.6 * (1 - f), y + 0.18 + f * h * 0.66, 0.05, cols[i % 4], { emit: true, edge: false, l: 1.2 }); } star(g, tx, y + h * 0.9, 0.1); }
            if (w.cat) { const cx = x + ww * 0.5; g.ell(cx, y + 0.2, 0.2, 0.2, '#2a1e1c', { emit: true, edge: false }); g.dot(cx + 0.02, y + 0.46, 0.12, '#2a1e1c', { emit: true, edge: false }); g.poly([[cx - 0.08, y + 0.52], [cx - 0.05, y + 0.66], [cx, y + 0.55]], '#2a1e1c', { emit: true, edge: false, wob: 0 }); g.poly([[cx + 0.04, y + 0.55], [cx + 0.09, y + 0.66], [cx + 0.12, y + 0.52]], '#2a1e1c', { emit: true, edge: false, wob: 0 }); }
            if (w.candle) flame(g, x + ww * (w.tree || w.cat ? 0.84 : 0.5), y + 0.22, 0.075);
        }
        if (!far) { g.line([[x, y + h * 0.5], [x + ww, y + h * 0.5]], 0.07, trim, { edge: false, wob: 0 }); g.line([[x + ww / 2, y], [x + ww / 2, y + h]], 0.045, trim, { edge: false, wob: 0 }); }
        if (!lit && !far) g.line([[x + ww * 0.12, y + h * 0.62], [x + ww * 0.34, y + h * 0.9]], 0.05, '#5a6a9a', { edge: false, a: 0.5 });
        if (!far) snowCap(g, x - 0.14, y - 0.14, ww + 0.28, 0.13, w.i);
        if (w.box && !far) { g.rect(x - 0.1, y - 0.42, ww + 0.2, 0.26, '#4a3020', { mat: 'wood' }); for (let i = 0; i < 5; i++) g.dot(x + ww * (i + 0.5) / 5, y - 0.12, 0.13, i % 2 ? HOLLY : FIR, { edge: false, mat: 'leaf' }); for (let i = 0; i < 4; i++) g.dot(x + ww * (i + 0.8) / 5, y - 0.1, 0.045, RED, { edge: false, l: 1.2 }); }
        if (w.strung && !far) { string(g, x - 0.16, y + h + 0.2, x + ww + 0.16, y + h + 0.2, 0.06, b.trim.bulbs); string(g, x - 0.17, y + h + 0.2, x - 0.17, y - 0.1, 0, b.trim.bulbs); string(g, x + ww + 0.17, y + h + 0.2, x + ww + 0.17, y - 0.1, 0, b.trim.bulbs); }
        if (w.wreath) wreath(g, x + ww / 2, y + h * 0.5, far ? 0.2 : 0.3, r, far);
    }
    const WINDOWS = { round: roundWindow, arch: archWindow, stained: archWindow, belfry: archWindow, dormer };
    function window(g, b, w, lit, glow, far) {
        const { x, y, h } = w, ww = w.w, r = L.rng(hash(b.seed || 1, w.i * 13 + 5));
        g.seed && g.seed(w.i + 1);
        if (w.kind === 'shop' || w.kind === 'bow') shopWindow(g, b, w, lit, r, far);
        else (WINDOWS[w.kind] || sash)(g, b, w, lit, r, far);
        if (lit && glow) { g.glow(x + ww / 2, y + h / 2, Math.max(ww, h) * (w.kind === 'shop' || w.kind === 'bow' ? 1.1 : 1.35), w.kind === 'stained' ? '#ffc890' : '#ffc070', w.mean ? 0.25 : 0.6); g.pool(x + ww / 2, y + h * 0.4, Math.max(ww, h) * 1.3, w.mean ? 0.15 : 0.45); }
        g.seed && g.seed(0);
    }
    // A shop's window, dressed; or a tavern's, small panes and whoever is inside.
    function shopWindow(g, b, w, lit, r, far) {
        const { x, y, h } = w, ww = w.w, paint = b.shop.paint;
        g.rect(x - 0.14, y - 0.5, ww + 0.28, 0.5, paint, { mat: 'wood' });                          // the stall riser
        if (!far) g.rect(x + 0.1, y - 0.4, ww - 0.2, 0.28, paint, { l: 1.25, mat: 'wood' });
        g.rect(x - 0.14, y, ww + 0.28, h + 0.1, paint, { mat: 'wood' });
        if (w.kind === 'bow') {
            g.rect(x, y, ww, h, lit ? AMBER : GLASS, lit ? { emit: true, l: 1.05 } : {});
            if (lit && !far) { g.rect(x, y, ww, h * 0.34, '#c87a2a', { emit: true, edge: false }); for (let i = 0; i < 3; i++) g.dot(x + ww * (0.2 + i * 0.3), y + h * 0.36, 0.05, '#fff2c8', { emit: true, edge: false }); }
            if (!far) { for (let i = 1; i < 5; i++) g.line([[x + ww * i / 5, y], [x + ww * i / 5, y + h]], 0.045, paint, { edge: false, wob: 0 }); for (let i = 1; i < 4; i++) g.line([[x, y + h * i / 4], [x + ww, y + h * i / 4]], 0.045, paint, { edge: false, wob: 0 }); }
        } else {
            g.rect(x, y, ww, h, lit ? LIT : GLASS, lit ? E : {});
            if (lit && !far) {
                g.rect(x, y, ww, 0.1, '#8a5a34', { emit: true, edge: false }); g.rect(x, y + h * 0.5, ww, 0.06, '#8a5a34', { emit: true, edge: false });
                const list = GOODS[w.goods] || [], n = Math.max(3, Math.round(ww / 0.62));
                for (let i = 0; i < n; i++) goods(g, list[(i + w.i) % list.length], x + ww * (i + 0.5) / n, y + 0.1, 0.9, r);
                for (let i = 0; i < n - 1; i++) goods(g, list[(i + w.i + 2) % list.length], x + ww * (i + 1) / n, y + h * 0.5 + 0.06, 0.8, r);
            }
            if (!far) { for (let i = 1; i < 3; i++) g.line([[x + ww * i / 3, y], [x + ww * i / 3, y + h]], 0.05, paint, { edge: false, wob: 0 }); g.line([[x, y + h * 0.8], [x + ww, y + h * 0.8]], 0.05, paint, { edge: false, wob: 0 }); }
            if (!lit && !far) g.line([[x + ww * 0.1, y + h * 0.5], [x + ww * 0.3, y + h * 0.9]], 0.07, '#5a6a9a', { edge: false, a: 0.45 });
        }
        if (!far) snowCap(g, x - 0.16, y - 0.02, ww + 0.32, 0.1, w.i);
    }

    // ---- Walls and roofs -----------------------------------------------------------
    function wallFace(g, x, y, w, h, wall, r, far) {
        const { mat, col } = wall;
        g.rect(x, y, w, h, col, { mat: 'wall', grad: 0.1 });
        if (far) return;
        if (mat === 'brick') {
            const n = Math.round(w * h * 0.9);
            for (let i = 0; i < n; i++) { const bx = x + 0.1 + r() * (w - 0.6), by = y + 0.1 + Math.floor(r() * (h - 0.3) / 0.16) * 0.16; g.rect(bx, by, 0.3 + r() * 0.12, 0.11, col, { l: 0.82 + r() * 0.4, edge: false, wob: 0 }); }
        } else if (mat === 'stone') {
            const n = Math.round(w * h * 0.45);
            for (let i = 0; i < n; i++) { const bx = x + 0.1 + r() * (w - 0.9), by = y + 0.1 + Math.floor(r() * (h - 0.5) / 0.4) * 0.4; g.rect(bx, by, 0.5 + r() * 0.4, 0.34, col, { l: 0.86 + r() * 0.3, edge: false, wob: 0.02 }); }
        } else if (mat === 'board') {
            for (let by = y + 0.3; by < y + h - 0.1; by += 0.3) g.line([[x + 0.05, by], [x + w - 0.05, by]], 0.03, col, { l: 0.7, edge: false, wob: 0.01 });
        } else if (mat === 'stucco') {
            for (let by = y + 0.2; by < y + h - 0.3; by += 0.62) for (const sx of [x, x + w - 0.36]) g.rect(sx, by, 0.36, 0.4, wall.trim, { l: 0.96, edge: false, wob: 0.01 });
        }
    }
    function timbers(g, b) {
        const D = '#33241c', w = b.w;
        for (const f of b.floors) g.rect(0, f.y + f.h - 0.16, w, 0.2, D, { mat: 'wood', edge: false });
        const n = Math.round(w / 1.5);
        for (let i = 0; i <= n; i++) g.rect(clamp(w * i / n - 0.09, 0, w - 0.18), b.floors[0].h, 0.18, b.h - b.floors[0].h, D, { mat: 'wood', edge: false });
        for (let f = 1; f < b.floors.length; f++) for (let i = 0; i < n; i += 2) { const x0 = w * i / n, x1 = w * (i + 1) / n, y0 = b.floors[f].y, y1 = y0 + 0.75; g.line([[x0 + 0.1, y0 + 0.05], [x1 - 0.1, y1]], 0.13, D, { edge: false, mat: 'wood' }); }
    }
    function chimney(g, c, b, far) {
        if (c.hidden) return;
        g.rect(c.x, c.y, c.w, c.h, b.wall.mat === 'timber' || b.wall.mat === 'board' || b.wall.mat === 'stucco' ? '#7a4638' : b.wall.col, { mat: 'wall', l: 0.92 });
        g.rect(c.x - 0.08, c.y + c.h - 0.2, c.w + 0.16, 0.2, '#5a3a30', {});
        for (let p = 0; p < c.pots; p++) { const px = c.x + c.w * (p + 0.5) / c.pots; g.rect(px - 0.1, c.y + c.h, 0.2, 0.34, '#a05a3a', { edge: far ? false : undefined }); }
        snowCap(g, c.x - 0.08, c.y + c.h, c.w + 0.16, 0.14);
        if (g.rec) g.rec.smokes.push([c.x + c.w / 2, c.y + c.h + 0.4, 0]);
    }
    function roof(g, b, r, far) {
        const { w, h } = b, R = b.roof, rh = R.h, col = R.col, snowy = { mat: 'snow', grad: 0.09 };
        if (R.kind === 'eaves' || R.kind === 'mansard') {
            const inset = R.kind === 'mansard' ? 0.5 : 0.25;
            g.poly([[-0.22, h], [w + 0.22, h], [w - inset, h + rh], [inset, h + rh]], col, { mat: 'roof' });
            if (!far) for (let i = 1; i < 5; i++) g.line([[-0.2 + inset * i / 5, h + rh * i / 5], [w + 0.2 - inset * i / 5, h + rh * i / 5]], 0.03, col, { l: 0.7, edge: false, wob: 0.01 });
            // Snow: all of the top, coming down the slates in tongues.
            const pts = [[inset - 0.05, h + rh + 0.16], [w - inset + 0.05, h + rh + 0.16]], n = Math.max(4, Math.round(w / 0.8));
            for (let i = n; i >= 0; i--) { const t = i / n, d = 0.3 + 0.36 * L.noise(b.seed || 1, i * 0.9); pts.push([lerp(inset - 0.1, w - inset + 0.1, t) + (t - 0.5) * 0.3 * d, h + rh * (1 - d)]); }
            g.poly(pts, SNOW, snowy);
            g.rect(-0.26, h - 0.1, w + 0.52, 0.2, b.wall.trim, { l: 0.9 });
            snowCap(g, -0.26, h + 0.1, w + 0.52, 0.16, 3);
        } else if (R.kind === 'gable' || R.kind === 'tudor') {
            const ov = R.kind === 'tudor' ? 0.4 : 0.25;
            g.poly([[0, h - 0.02], [w, h - 0.02], [w / 2, h + rh]], b.wall.col, { mat: 'wall', l: R.kind === 'tudor' ? 1 : 0.96 });
            if (R.kind === 'tudor' && !far) { const D = '#33241c'; g.line([[w / 2, h], [w / 2, h + rh * 0.92]], 0.16, D, { edge: false }); g.line([[w * 0.25, h], [w * 0.36, h + rh * 0.6]], 0.13, D, { edge: false }); g.line([[w * 0.75, h], [w * 0.64, h + rh * 0.6]], 0.13, D, { edge: false }); g.rect(0, h - 0.12, w, 0.2, D, { edge: false }); }
            const k = rh / (w / 2);
            g.poly([[-ov, h - ov * k], [w / 2, h + rh], [w + ov, h - ov * k], [w + ov, h - ov * k + 0.3], [w / 2, h + rh + 0.34], [-ov, h - ov * k + 0.3]], col, { mat: 'roof' });
            g.poly([[-ov - 0.04, h - ov * k + 0.22], [w / 2, h + rh + 0.3], [w + ov + 0.04, h - ov * k + 0.22], [w + ov, h - ov * k + 0.52], [w * 0.75, h + rh * 0.5 + 0.62], [w / 2, h + rh + 0.66], [w * 0.25, h + rh * 0.5 + 0.6], [-ov, h - ov * k + 0.5]], SNOW, snowy);
        } else if (R.kind === 'parapet') {
            g.rect(-0.1, h, w + 0.2, rh, b.wall.col, { mat: 'wall', l: 1.06 });
            g.rect(-0.2, h - 0.12, w + 0.4, 0.22, b.wall.trim, {}); g.rect(-0.16, h + rh - 0.1, w + 0.32, 0.18, b.wall.trim, {});
            snowCap(g, -0.16, h + rh + 0.08, w + 0.32, 0.2, 1);
        } else if (R.kind === 'saw') {
            const n = Math.max(2, Math.round(w / 4.5));
            for (let i = 0; i < n; i++) { const x0 = w * i / n, x1 = w * (i + 1) / n; g.poly([[x0, h], [x1, h], [x0 + 0.3, h + rh]], col, { mat: 'roof' }); g.poly([[x0 + 0.25, h + rh + 0.12], [x1 - 0.4, h + 0.34], [x1, h + 0.1], [x0 + 0.6, h + rh * 0.7], [x0 + 0.15, h + rh]], SNOW, snowy); }
            g.rect(-0.14, h - 0.1, w + 0.28, 0.2, b.wall.trim, { l: 0.85 });
        }
    }
    function door(g, d, b, r, far, lit) {
        const { x, w, h } = d, y = (d.steps || 0) * 0.18, trim = b.wall.trim;
        for (let s = 0; s < (d.steps || 0); s++) { g.rect(x - 0.3 + s * 0.12, s * 0.18, w + 0.6 - s * 0.24, 0.18, '#8d8a84', { mat: 'stone' }); }
        if (d.steps) snowCap(g, x - 0.3, 0.02, 0.28, 0.14);
        if (d.kind === 'arch') {
            const a = [];
            for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI; a.push([x + w / 2 + Math.cos(t) * (w / 2 + 0.14), y + h + Math.sin(t) * (w / 2 + 0.14)]); }
            g.poly([[x + w + 0.14, y], ...a, [x - 0.14, y]], trim, {});
            const f = [];
            for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI; f.push([x + w / 2 + Math.cos(t) * w / 2, y + h + Math.sin(t) * w / 2]); }
            g.poly(f, lit ? LIT : GLASS, lit ? { emit: true } : {});                       // the fanlight
            if (!far) for (const t of [0.25, 0.5, 0.75]) g.line([[x + w / 2, y + h], [x + w / 2 + Math.cos(t * Math.PI) * w / 2, y + h + Math.sin(t * Math.PI) * w / 2]], 0.035, trim, { edge: false, wob: 0 });
        } else g.rect(x - 0.14, y, w + 0.28, h + 0.16, d.kind === 'double' ? '#3a2a20' : trim, {});
        g.rect(x, y, w, h, d.col, { mat: 'wood' });
        if (!far) {
            if (d.kind === 'double') { g.line([[x + w / 2, y], [x + w / 2, y + h]], 0.05, '#1c1410', { edge: false }); for (const s of [0.25, 0.75]) g.line([[x + w * s - w * 0.2, y + 0.2], [x + w * s + w * 0.2, y + h - 0.2]], 0.07, d.col, { l: 0.7, edge: false }); }
            else if (d.kind === 'glazed') { g.rect(x + 0.18, y + h * 0.42, w - 0.36, h * 0.46, lit ? AMBER : GLASS, lit ? { emit: true } : {}); g.line([[x + w / 2, y + h * 0.42], [x + w / 2, y + h * 0.88]], 0.04, d.col, { edge: false }); g.rect(x + 0.18, y + 0.2, w - 0.36, h * 0.16, d.col, { l: 1.3, edge: false }); }
            else { for (const [px, py, pw, ph] of [[0.14, 0.2, 0.36, 0.42], [0.58, 0.2, 0.36, 0.42], [0.14, 0.72, 0.36, 0.5], [0.58, 0.72, 0.36, 0.5]]) g.rect(x + w * px * 0.9, y + h * py * 0.72, w * pw * 0.86, h * ph * 0.62, d.col, { l: 1.28, edge: false, wob: 0.01 }); }
            g.dot(x + w * (d.kind === 'double' ? 0.44 : 0.84), y + h * 0.48, 0.05, GOLD, { edge: false, l: 1.3 });
        }
        if (d.wreath) wreath(g, x + w / 2, y + h * 0.66, far ? 0.24 : 0.32, r, far);
        if (d.lantern && !far) lantern(g, x + w + 0.48, y + h - 0.1, 1, true);
    }
    // A stretch of trimming along a level line: garland, a string of bulbs, both.
    function trimLine(g, b, x0, x1, y, far) {
        const T = b.trim, n = Math.max(1, Math.round((x1 - x0) / 2.3));
        for (let i = 0; i < n; i++) {
            const a = lerp(x0, x1, i / n), c = lerp(x0, x1, (i + 1) / n);
            if (T.garland) garland(g, a, y, c, y, 0.34, far);
            if (T.lights) string(g, a, y - (T.garland ? 0.05 : 0), c, y - (T.garland ? 0.05 : 0), T.garland ? 0.5 : 0.3, T.bulbs, far);
        }
        if (T.garland && T.bows && !far) for (let i = 0; i <= n; i++) bow(g, lerp(x0, x1, i / n), y - 0.04, 0.2);
    }

    // ---- A building --------------------------------------------------------------------
    function factoryStack(g, b) {
        const s = b.stack;
        g.poly([[s.x, 0], [s.x + s.w, 0], [s.x + s.w - 0.25, s.h], [s.x + 0.25, s.h]], b.wall.col, { mat: 'wall', l: 0.9 });
        for (const f of [0.55, 0.8, 0.97]) g.rect(s.x + 0.1, s.h * f, s.w - 0.2, 0.25, b.wall.col, { l: 0.72, edge: false });
        snowCap(g, s.x + 0.2, s.h, s.w - 0.4, 0.2);
        if (g.rec) g.rec.smokes.push([s.x + s.w / 2, s.h + 0.3, 1]);
    }
    // A shop's or a pub's front: the board with its name, the awning, the sign.
    function shopfront(g, b, r, far, mode) {
        const w = b.w, T = b.trim, S = b.shop, y = S.fasciaY;
        g.rect(0.08, y, w - 0.16, S.fasciaH, S.paint, { mat: 'wood' });
        g.rect(0, y + S.fasciaH, w, 0.14, S.paint, { l: 1.35 });
        g.text(S.name, w / 2, y + 0.15, 0.44, GOLD, { maxW: w - 0.8, emit: true });
        snowCap(g, 0, y + S.fasciaH + 0.14, w, 0.13, 2);
        for (const px of [0.05, w - 0.33]) g.rect(px, 0, 0.28, y, S.paint, { mat: 'wood', l: 0.92 });
        if (S.awning && !far) {
            const [c1, c2] = S.awning, ay = y - 0.05, d = 1.0, n = Math.round((w - 0.6) / 0.42);
            for (let i = 0; i < n; i++) { const x0 = 0.3 + (w - 0.6) * i / n, x1 = 0.3 + (w - 0.6) * (i + 1) / n; g.poly([[x0, ay], [x1, ay], [x1, ay - d * 0.62], [(x0 + x1) / 2, ay - d * 0.78], [x0, ay - d * 0.62]], i % 2 ? c1 : c2, { mat: 'cloth', edge: i % 2 ? undefined : false }); }
            snowCap(g, 0.3, ay - 0.04, w - 0.6, 0.12, 4);
        }
        if (b.sign && !far) hanging(g, b, r);
        if (T.banner && !far) { const by = b.floors[1].y + 0.12; g.rect(w * 0.14, by, w * 0.72, 0.5, '#f1ead6', { mat: 'cloth' }); g.text('MERRY CHRISTMAS', w / 2, by + 0.13, 0.3, RED, { maxW: w * 0.64 }); }
        if (EXTRA[S.type] && !far) EXTRA[S.type](g, b, r, mode);          // what a shop of its sort has outside (humbug-places.js)
    }
    // Garlands, lights, a star, icicles.
    function trimHouse(g, b, r, far) {
        const w = b.w, T = b.trim, gab = b.roof.kind === 'gable' || b.roof.kind === 'tudor';
        const eave = gab ? null : b.h - 0.14;
        if (eave !== null && (T.garland || T.lights)) trimLine(g, b, 0.1, w - 0.1, eave, far);
        if (gab && T.lights) { const k = b.roof.h; string(g, 0, b.h - 0.05, w / 2, b.h + k - 0.1, 0.12, T.bulbs, far); string(g, w / 2, b.h + k - 0.1, w, b.h - 0.05, 0.12, T.bulbs, far); }
        if (b.shop && (T.garland || T.lights) && !b.shop.awning) trimLine(g, b, 0.2, w - 0.2, b.shop.fasciaY - 0.04, far);
        if (T.swag && !far && !b.shop) { const d = b.door, y = (d.steps || 0) * 0.18 + d.h + (d.kind === 'arch' ? d.w / 2 + 0.2 : 0.3); garland(g, d.x - 0.3, y, d.x + d.w + 0.3, y, 0.12, far); garland(g, d.x - 0.28, y, d.x - 0.3, y - 1.4, 0, far); garland(g, d.x + d.w + 0.28, y, d.x + d.w + 0.3, y - 1.4, 0, far); }
        if (T.star && gab) { star(g, w / 2, b.h + b.roof.h * 0.62, 0.42); g.glow(w / 2, b.h + b.roof.h * 0.62, 1.6, '#ffe9a0', 0.8); }
        if (T.icicles && !far && eave !== null) icicles(g, -0.2, b.h - 0.1, w + 0.4, r);
    }
    function building(g, b, mode) {
        const far = g.far, r = L.rng(b.seed || 1), w = b.w, T = b.trim, lit = mode === 'lit', isLit = win => mode === 'static' ? win.lit : lit;
        if (b.stack) factoryStack(g, b);
        const gab = b.roof.kind === 'gable' || b.roof.kind === 'tudor';
        if (!gab) for (const c of b.chimneys) chimney(g, c, b, far);
        wallFace(g, 0, 0, w, b.h, b.wall, r, far);
        if (b.wall.mat === 'timber' && !far) timbers(g, b);
        else if (!far) for (let f = 1; f < b.floors.length; f++) g.rect(0, b.floors[f].y - 0.08, w, 0.14, b.wall.trim, { l: 0.95, edge: false });
        // The shade under the eaves.
        if (!far) for (const [d, a] of [[1.5, 0.1], [0.8, 0.12], [0.35, 0.14]]) g.rect(0, b.h - d, w, d, '#0c1434', { edge: false, a, wob: 0, smooth: true });
        roof(g, b, r, far);
        if (gab) for (const c of b.chimneys) chimney(g, c, b, far);
        // A works says what it makes, in letters a storey high.
        if (b.name) { const y = b.floors[b.floors.length - 1].y - 0.62; g.rect(0.4, y, w - 0.8, 0.82, '#e9e2d0', { l: 0.92 }); g.text(b.name, w / 2, y + 0.2, 0.56, '#2a2420', { maxW: w - 1.4 }); if (T.garland) garland(g, 0.4, y + 0.82, w - 0.4, y + 0.82, 0.3, far); }
        for (const win of b.windows) window(g, b, win, isLit(win), mode === 'static', far);
        if (b.shop) shopfront(g, b, r, far, mode);
        door(g, b.door, b, r, far, mode === 'static' || lit);
        trimHouse(g, b, r, far);
        // Lamplight on the wall, from the door's lantern.
        for (const s of b.lights) if (s.k < 1) g.pool(s.x, s.y, s.r * 0.7, 0.7);
        if (far) return;
        // The snow against the wall, and what stands at the door.
        const drift = [[-0.05, -0.05]];
        for (let i = 0; i <= 10; i++) drift.push([w * i / 10, 0.1 + 0.22 * L.noise(b.seed || 1, i * 0.8 + 40)]);
        drift.push([w + 0.05, -0.05]);
        g.poly(drift, SNOW, { mat: 'snow', grad: 0.06 });
        for (const p of b.props) prop(g, p, b, r);
    }
    function hanging(g, b, r) {
        const s = b.sign, x = s.x, y = s.y, d = s.side;
        g.line([[x, y + 0.9], [x + d * 1.25, y + 0.9]], 0.07, IRON, { edge: false }); g.line([[x, y + 0.45], [x + d * 0.7, y + 0.9]], 0.05, IRON, { edge: false });
        const cx = x + d * 0.75;
        g.rect(cx - 0.42, y - 0.15, 0.84, 0.95, '#2a3a2a', { mat: 'wood' }); g.rect(cx - 0.34, y - 0.07, 0.68, 0.79, '#e9dcb0', { l: 1 });
        const n = hash(b.seed || 1, 9) % 4;
        if (n === 0) { g.ell(cx, y + 0.24, 0.17, 0.13, '#f6f0e0', {}); g.line([[cx + 0.1, y + 0.3], [cx + 0.18, y + 0.5]], 0.07, '#f6f0e0', {}); g.dot(cx + 0.2, y + 0.53, 0.05, '#e0a03a', { edge: false }); }                 // a goose
        else if (n === 1) { g.poly([[cx - 0.18, y + 0.5], [cx + 0.18, y + 0.5], [cx + 0.24, y + 0.14], [cx - 0.24, y + 0.14]], '#c89a1f', {}); g.dot(cx, y + 0.08, 0.06, '#c89a1f', {}); }                                      // a bell
        else if (n === 2) { for (const a of [-0.5, 0, 0.5]) g.ell(cx + a * 0.3, y + 0.34, 0.1, 0.2, HOLLY, {}); for (const dx of [-0.05, 0.05, 0]) g.dot(cx + dx, y + 0.16 + Math.abs(dx), 0.05, RED, { edge: false }); }            // holly
        else { g.rect(cx - 0.14, y + 0.08, 0.28, 0.34, '#8a5a34', {}); g.rect(cx - 0.17, y + 0.4, 0.34, 0.12, '#f6f0e0', {}); g.line([[cx + 0.14, y + 0.34], [cx + 0.25, y + 0.3], [cx + 0.14, y + 0.16]], 0.04, '#8a5a34', { edge: false }); }   // a mug
        snowCap(g, cx - 0.44, y + 0.8, 0.88, 0.1);
        lantern(g, x + d * 1.2, y + 0.42, 0.85, true);
    }
    function prop(g, p, b, r) {
        if (p.kind === 'tub') { g.poly([[p.x - 0.26, 0.08], [p.x + 0.26, 0.08], [p.x + 0.32, 0.5], [p.x - 0.32, 0.5]], '#6a3a26', { mat: 'wood' }); fir(g, p.x, 0.45, p.h, { bulbs: p.bulbs, seed: b.seed, slim: true, cut: true }); }
        else if (p.kind === 'barrels') { barrel(g, p.x - 0.36, 0.08); barrel(g, p.x + 0.34, 0.08, 0.9); }
        else if (p.kind === 'crates') { g.rect(p.x - 0.4, 0.08, 0.8, 0.5, '#a8804a', { mat: 'wood' }); g.line([[p.x - 0.4, 0.33], [p.x + 0.4, 0.33]], 0.03, '#6a4a2a', { edge: false }); const k = GOODS[p.goods] || []; if (k.length) goods(g, k[0], p.x, 0.58, 1, r); }
        else if (p.kind === 'parcels') presents(g, p.x, (b.door.steps || 0) * 0.18 + 0.04, p.n, r, 0.8);
    }

    // ---- Set pieces -----------------------------------------------------------------
    function stall(g, s, r) {
        const x = s.x, [c1, c2] = s.awning;
        g.rect(x - 1.1, 0.05, 2.2, 0.95, '#7a5030', { mat: 'wood' }); g.rect(x - 1.2, 0.98, 2.4, 0.1, '#5a3a24', {});
        for (const sx of [-1.05, 1.05]) g.rect(x + sx - 0.05, 1, 0.1, 1.5, '#5a3a24', { edge: false });
        for (let i = 0; i < 6; i++) g.poly([[x - 1.35 + i * 0.45, 2.5], [x - 0.9 + i * 0.45, 2.5], [x - 0.95 + i * 0.45, 3.0], [x - 1.25 + i * 0.45, 3.0]], i % 2 ? c1 : c2, { mat: 'cloth' });
        snowCap(g, x - 1.25, 3.0, 2.5, 0.2);
        string(g, x - 1.3, 2.5, x + 1.3, 2.5, 0.25, 'warm');
        const kinds = { chestnuts: ['bun', 'bun', 'bun'], toys: ['teddy', 'drum', 'soldier'], wreaths: [], cocoa: ['cup', 'teapot', 'cup'], gingerbread: ['cake', 'bun', 'cake'], lanterns: ['lamp', 'lamp', 'lamp'] }[s.kind] || [];
        kinds.forEach((k, i) => goods(g, k, x - 0.66 + i * 0.66, 1.08, 0.9, r));
        if (s.kind === 'wreaths') for (let i = 0; i < 3; i++) wreath(g, x - 0.66 + i * 0.66, 1.9, 0.26, r);
        if (s.kind === 'chestnuts') { g.rect(x + 1.35, 0.05, 0.5, 0.6, IRON, {}); g.rect(x + 1.38, 0.55, 0.44, 0.12, '#ff7a2a', { emit: true, edge: false }); g.glow(x + 1.6, 0.6, 1.5, '#ff8a3a', 0.9); g.pool(x + 1.6, 0.4, 2.2, 0.8, '#ff8a3a'); if (g.rec) g.rec.smokes.push([x + 1.6, 0.8, 2]); }
        g.pool(x, 1.6, 2.6, 0.6);
    }
    function square(g, s, mode) {
        const r = L.rng(s.seed || 1), w = s.w;
        // A low wall at the back, and railings on it, garlanded.
        g.rect(0, 0, w, 0.7, '#8d8a84', { mat: 'stone' });
        for (let x = 0.4; x < w; x += 0.5) g.line([[x, 0.7], [x, 1.55]], 0.05, IRON, { edge: false, wob: 0 });
        g.line([[0, 1.5], [w, 1.5]], 0.07, IRON, { edge: false });
        snowCap(g, 0, 0.7, w, 0.14);
        for (let x = 0; x < w - 2; x += 3) { garland(g, x, 1.56, Math.min(w, x + 3), 1.56, 0.4); bow(g, x, 1.52, 0.2); }
        for (const st of s.stalls) stall(g, st, r);
        // The tree.
        const t = s.tree;
        g.poly([[t.x - 1.3, 0.04], [t.x + 1.3, 0.04], [t.x + 1.1, 0.55], [t.x - 1.1, 0.55]], '#6a3a26', { mat: 'wood' });
        fir(g, t.x, 0.5, t.h, { bulbs: t.bulbs, star: true, seed: s.seed, cut: true });
        for (let i = 0; i < 4; i++) { const y = 0.5 + t.h * (0.2 + i * 0.17), hw = t.h * 0.46 * (1 - (0.2 + i * 0.17) * 0.82) * 0.8; garland(g, t.x - hw, y + 0.3, t.x + hw, y - 0.1, 0.25); }
        presents(g, t.x, 0.06, s.presents, r, 0.62);
        g.pool(t.x, 1, 5, 0.7, '#ffc070');
        drift(g, s, w);
    }
    function drift(g, s, w) {
        const pts = [[-0.05, -0.05]];
        for (let i = 0; i <= 14; i++) pts.push([w * i / 14, 0.08 + 0.2 * L.noise(s.seed || 1, i * 0.8 + 40)]);
        pts.push([w + 0.05, -0.05]);
        g.poly(pts, SNOW, { mat: 'snow', grad: 0.06 });
    }
    function church(g, s, mode) {
        const r = L.rng(s.seed || 1), far = g.far, T = s.tower, N = s.nave, lit = mode !== 'dark', wall = s.wall;
        // The nave and its roof.
        wallFace(g, N.x, 0, N.w, N.h, wall, r, far);
        g.poly([[N.x - 0.3, N.h], [N.x + N.w + 0.3, N.h], [N.x + N.w - 0.2, N.h + N.roof], [N.x + 0.2, N.h + N.roof]], s.roof.col, { mat: 'roof' });
        const pts = [[N.x + 0.15, N.h + N.roof + 0.18], [N.x + N.w - 0.15, N.h + N.roof + 0.18]];
        for (let i = 8; i >= 0; i--) pts.push([N.x + N.w * i / 8, N.h + N.roof * (0.45 + 0.3 * L.noise(s.seed || 1, i))]);
        g.poly(pts, SNOW, { mat: 'snow', grad: 0.08 });
        for (let i = 0; i <= 3; i++) g.rect(N.x + N.w * i / 3 - 0.25, 0, 0.5, N.h * 0.8, wall.col, { l: 1.08, mat: 'stone' });       // buttresses
        // The tower, the clock and the spire.
        wallFace(g, T.x, 0, T.w, T.h, wall, r, far);
        for (const f of [0.52, 0.72]) g.rect(T.x - 0.1, T.h * f, T.w + 0.2, 0.22, wall.trim, { l: 0.9 });
        for (let i = 0; i < 4; i++) g.rect(T.x + T.w * i / 4 + 0.1, T.h, T.w / 4 - 0.5, 0.6, wall.col, { l: 1.05 });
        g.poly([[T.x + 0.4, T.h], [T.x + T.w - 0.4, T.h], [T.x + T.w / 2, T.h + T.spire]], s.roof.col, { mat: 'roof' });
        g.poly([[T.x + 0.5, T.h + 0.1], [T.x + T.w * 0.42, T.h + 0.5], [T.x + T.w / 2 - 0.25, T.h + T.spire * 0.86], [T.x + T.w / 2, T.h + T.spire + 0.1], [T.x + T.w * 0.44, T.h + T.spire * 0.5]], SNOW, { mat: 'snow', edge: false });
        g.line([[T.x + T.w / 2, T.h + T.spire], [T.x + T.w / 2, T.h + T.spire + 0.9]], 0.06, GOLD, { edge: false }); g.line([[T.x + T.w / 2 - 0.3, T.h + T.spire + 0.55], [T.x + T.w / 2 + 0.3, T.h + T.spire + 0.55]], 0.06, GOLD, { edge: false });
        snowCap(g, T.x - 0.1, T.h + 0.5, T.w + 0.2, 0.2);
        const c = s.clock;
        g.dot(c.x, c.y, c.r + 0.16, wall.trim, {}); g.dot(c.x, c.y, c.r, lit ? '#fff2c8' : '#c9c2b0', lit ? { emit: true } : {});
        if (!far) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.line([[c.x + Math.cos(a) * c.r * 0.8, c.y + Math.sin(a) * c.r * 0.8], [c.x + Math.cos(a) * c.r * 0.93, c.y + Math.sin(a) * c.r * 0.93]], 0.05, '#2a2420', { edge: false, emit: lit, wob: 0 }); }
        if (lit && mode === 'static') g.glow(c.x, c.y, c.r * 2.4, '#ffe9b0', 0.5);
        for (const win of s.windows) window(g, s, win, lit, mode === 'static', far);
        door(g, s.door, s, r, far, lit);
        if (!far) { garland(g, T.x, T.h * 0.52 - 0.1, T.x + T.w, T.h * 0.52 - 0.1, 0.5); wreath(g, c.x, c.y - c.r - 1.0, 0.5, r); trimLine(g, { trim: { garland: true, lights: true, bows: true, bulbs: 'warm' } }, N.x, N.x + N.w, N.h - 0.1, far); }
        for (const l of s.lights) g.pool(l.x, l.y, l.r * 0.6, 0.6);
        if (!far) { drift(g, s, s.w); fir(g, N.x + N.w - 1.2, 0.1, 3.4, { bulbs: 'warm', seed: s.seed }); }
    }
    function park(g, s) {
        const r = L.rng(s.seed || 1), w = s.w, p = s.pond;
        // Firs at the back, railings before them, and the ground rising to them.
        for (const f of s.firs) fir(g, f.x, 1.9, f.h, { bulbs: f.lit ? f.bulbs : null, star: f.lit && f.h > 7, seed: s.seed });
        for (let x = 0.3; x < w; x += 0.45) g.line([[x, 1.9], [x, 3.0]], 0.045, IRON, { edge: false, wob: 0 });
        g.line([[0, 2.92], [w, 2.92]], 0.06, IRON, { edge: false });
        const ground = [[0, -0.05], [0, 2.0]];
        for (let i = 1; i < 12; i++) ground.push([w * i / 12, 2.0 + 0.16 * L.noise(s.seed || 1, i * 0.7)]);
        ground.push([w, 2.0], [w, -0.05]);
        g.poly(ground, SNOW, { mat: 'snow', grad: 0.1 });
        // The pond: ice, the sky in it, the marks of skates.
        g.ell(p.x, p.y, p.rx + 0.3, p.ry + 0.14, SHADE, { mat: 'snow', l: 0.95 });
        g.ell(p.x, p.y, p.rx, p.ry, '#8fb0d8', { mat: 'ice', grad: 0.14 });
        for (let i = 0; i < 9; i++) { const a = r() * TAU, k = 0.3 + r() * 0.6; g.line([[p.x + Math.cos(a) * p.rx * k, p.y + Math.sin(a) * p.ry * k], [p.x + Math.cos(a + 0.7) * p.rx * k, p.y + Math.sin(a + 0.7) * p.ry * k]], 0.03, '#dfeaff', { edge: false, a: 0.6 }); }
        // A bench and the snowman.
        const b = s.bench;
        g.rect(b.x, 0.5, 1.6, 0.1, WOOD, { mat: 'wood' }); g.rect(b.x, 0.75, 1.6, 0.34, WOOD, { mat: 'wood' }); for (const lx of [0.1, 1.4]) g.rect(b.x + lx, 0.05, 0.1, 1.04, IRON, { edge: false }); snowCap(g, b.x, 0.6, 1.6, 0.1); snowCap(g, b.x, 1.09, 1.6, 0.1);
        snowman(g, s.snowman.x, 0.5);
        lampPost(g, clamp(p.x + p.rx + 1.2, 1, w - 1), 2.0, 0.85, true);
    }
    function snowman(g, x, y, s = 1) {
        g.dot(x, y + 0.42 * s, 0.46 * s, SNOW, { mat: 'snow', grad: 0.12 }); g.dot(x, y + 1.05 * s, 0.33 * s, SNOW, { mat: 'snow', grad: 0.12 }); g.dot(x, y + 1.52 * s, 0.24 * s, SNOW, { mat: 'snow', grad: 0.12 });
        g.rect(x - 0.16 * s, y + 1.7 * s, 0.32 * s, 0.3 * s, '#1c1f24', {}); g.rect(x - 0.27 * s, y + 1.68 * s, 0.54 * s, 0.06 * s, '#1c1f24', {});
        g.line([[x - 0.26 * s, y + 1.3 * s], [x + 0.26 * s, y + 1.3 * s]], 0.1 * s, RED, { mat: 'cloth' }); g.line([[x + 0.18 * s, y + 1.3 * s], [x + 0.24 * s, y + 0.95 * s]], 0.09 * s, RED, { mat: 'cloth' });
        g.poly([[x, y + 1.5 * s], [x + 0.26 * s, y + 1.46 * s], [x, y + 1.44 * s]], '#f08a1c', { wob: 0 });
        for (const dx of [-0.08, 0.08]) g.dot(x + dx * s, y + 1.58 * s, 0.03 * s, '#1c1f24', { edge: false });
        for (const dy of [0.9, 1.05, 1.18]) g.dot(x, y + dy * s, 0.03 * s, '#1c1f24', { edge: false });
        g.line([[x - 0.3 * s, y + 1.1 * s], [x - 0.75 * s, y + 1.4 * s]], 0.035 * s, WOOD, { edge: false }); g.line([[x + 0.3 * s, y + 1.1 * s], [x + 0.72 * s, y + 1.36 * s]], 0.035 * s, WOOD, { edge: false });
    }
    function treelot(g, s) {
        const r = L.rng(s.seed || 1), w = s.w, h = s.hut;
        // A fence, a rack of firs leaning on it, bulbs strung overhead on poles.
        for (let x = 0.2; x < w - 3.6; x += 0.34) g.rect(x, 0, 0.24, 1.25 + 0.08 * Math.sin(x * 5), '#7a5a3a', { mat: 'wood', edge: false, l: 0.9 + 0.15 * Math.sin(x * 9) });
        g.rect(0.2, 0.8, w - 3.9, 0.1, '#5a3a24', { edge: false });
        for (const px of [0.3, w * 0.36, w - 3.9]) g.rect(px - 0.06, 0, 0.12, 4.3, '#5a3a24', { mat: 'wood' });
        string(g, 0.3, 4.25, w * 0.36, 4.25, 0.7, s.bulbs); string(g, w * 0.36, 4.25, w - 3.9, 4.25, 0.7, s.bulbs);
        for (const f of s.firs) fir(g, f.x, 0.08, f.h, { seed: s.seed, slim: true, cut: true });
        g.rect(1.2, 2.5, 2.3, 0.7, '#e9dcb0', { mat: 'wood' }); g.text('TREES', 2.35, 2.66, 0.44, '#1f5a3a', { maxW: 2 }); snowCap(g, 1.2, 3.2, 2.3, 0.12);
        // The seller's hut.
        g.rect(h.x, 0, h.w, h.h, '#6a2f2a', { mat: 'wood' });
        g.poly([[h.x - 0.3, h.h], [h.x + h.w + 0.3, h.h], [h.x + h.w / 2, h.h + 1.1]], '#4a5262', { mat: 'roof' });
        g.poly([[h.x - 0.34, h.h + 0.12], [h.x + h.w / 2, h.h + 1.3], [h.x + h.w + 0.34, h.h + 0.12], [h.x + h.w * 0.7, h.h + 0.9], [h.x + h.w / 2, h.h + 1.02], [h.x + h.w * 0.3, h.h + 0.88]], SNOW, { mat: 'snow' });
        g.rect(h.x + 0.5, 1.05, h.w - 1, 0.95, LIT, { emit: true }); g.rect(h.x + 0.4, 0.95, h.w - 0.8, 0.12, '#e9dcb0', {});
        g.glow(h.x + h.w / 2, 1.5, 2, '#ffc070', 0.6);
        wreath(g, h.x + h.w / 2, h.h + 0.3, 0.3, r);
        for (const l of s.lights) g.pool(l.x, l.y, l.r * 0.7, 0.6);
        drift(g, s, w);
    }
    function alley(g, s) {
        const w = s.w;
        g.rect(0, 0, w, s.h + 5, '#141a2c', { edge: false, a: 0.55 });                     // the dark of it
        g.rect(0, 0, w, s.h, '#5a4038', { mat: 'wall', l: 0.8 }); snowCap(g, 0, s.h, w, 0.16);
        if (s.gate) { g.rect(w * 0.2, 0, w * 0.6, s.h - 0.4, '#3a4a3a', { mat: 'wood' }); for (let i = 1; i < 4; i++) g.line([[w * 0.2 + w * 0.6 * i / 4, 0.1], [w * 0.2 + w * 0.6 * i / 4, s.h - 0.5]], 0.03, '#1c241c', { edge: false }); }
        for (let i = 0; i < s.bins; i++) bin(g, w * (i + 0.6) / (s.bins + 0.4), 0.05);
        if (s.lamp) { lantern(g, w - 0.3, s.h + 1.2, 0.9, true); g.pool(w - 0.5, s.h, 2.6, 0.6); }
        drift(g, s, w);
    }
    function bin(g, x, y) {
        g.poly([[x - 0.3, y], [x + 0.3, y], [x + 0.34, y + 0.9], [x - 0.34, y + 0.9]], '#6a7078', { mat: 'metal' });
        for (const dx of [-0.16, 0, 0.16]) g.line([[x + dx, y + 0.08], [x + dx * 1.1, y + 0.84]], 0.03, '#4a5058', { edge: false });
        g.ell(x, y + 0.94, 0.38, 0.09, '#7a8088', { mat: 'metal' }); snowCap(g, x - 0.3, y + 0.98, 0.6, 0.12);
    }
    function wall(g, s, mode) {
        const r = L.rng(s.seed || 1), w = s.w, far = g.far;
        for (const f of s.firs) fir(g, f.x, s.h - 0.6, f.h, { bulbs: f.lit ? f.bulbs : null, star: f.lit && f.h > 5.5, seed: s.seed, far });
        wallFace(g, 0, 0, w, s.h, { mat: 'brick', col: s.col, trim: '#d8cfb8' }, r, far);
        for (let x = 0; x < w; x += 2.6) g.rect(x, 0, 0.4, s.h + 0.18, s.col, { l: 1.1, mat: 'wall' });
        g.rect(-0.05, s.h, w + 0.1, 0.14, '#8d8a84', {});
        snowCap(g, 0, s.h + 0.14, w, 0.2);
        if (s.gate !== null) { const x = s.gate; g.rect(x, 0, 1.2, s.h - 0.25, '#1f4a38', { mat: 'wood' }); if (!far) wreath(g, x + 0.6, s.h * 0.6, 0.28, r); }
        if (!far) { garland(g, 0.2, s.h + 0.05, w / 2, s.h + 0.05, 0.4); garland(g, w / 2, s.h + 0.05, w - 0.2, s.h + 0.05, 0.4); drift(g, s, w); }
    }

    // ---- A lot, whichever it is -------------------------------------------------------
    const LOTS = { house: building, shop: building, pub: building, works: building, square, church, park, treelot, alley, wall };       // humbug-places.js adds the rest
    function lot(g, s, mode) {
        // Behind the back street: the bank it stands on, down to the front street's roofs.
        if (g.far) { g.rect(-0.1, -9, s.w + 0.2, 9.05, '#dfe6f6', { mat: 'snow', grad: 0.1, edge: false }); for (let x = 1.2; x < s.w - 0.5; x += 1.7 + (hash(s.seed || 1, Math.round(x * 3)) % 100) / 80) fir(g, x, -1.4 - (hash(s.seed || 1, Math.round(x * 7)) % 100) / 60, 2.2 + (hash(s.seed || 1, Math.round(x)) % 100) / 50, { seed: s.seed, far: true, slim: true }); }
        LOTS[s.kind](g, s, mode);
        // The kerb's lamps light the fronts they stand before.
        if (s.lamps) for (const x of s.lamps) g.pool(x, 2.6, 5.2, 0.75, '#ffb868');
    }
    // The room a lot's sprite needs round it, in metres: [left, below, right, above].
    function lotPad(s, far) {
        let l = s.kind === 'pub' ? 1.9 : 1.2, r = s.kind === 'pub' ? 1.9 : 1.4;
        if (s.shop && EXTRA[s.shop.type]) { l = Math.max(l, 1.5); r = Math.max(r, 1.5); }      // a sign of its sort hangs out over the pavement
        // A fir by the edge of a lot spreads over the next.
        for (const f of s.firs || []) if (f.h) { const hw = f.h * 0.5 + 0.2; l = Math.max(l, hw - f.x); r = Math.max(r, f.x + hw - s.w); }
        return [l, far ? 8 : 0.5, r, 1.2];
    }
    // The pieces of the lit sprite the frame may lay over the dark one: a window and the stone round it.
    function windowRect(w) {
        if (w.kind === 'shop' || w.kind === 'bow') return [w.x - 0.02, w.y - 0.02, w.w + 0.04, w.h + 0.04];
        if (w.kind === 'round') return [w.x - 0.1, w.y - 0.1, w.w + 0.2, w.h + 0.2];
        return [w.x - 0.02, w.y - 0.02, w.w + 0.04, w.h + 0.04];
    }
    function litRects(s) {
        const rects = s.windows.map(windowRect);
        if (s.door && (s.door.kind === 'arch' || s.door.kind === 'glazed')) { const d = s.door, y = (d.steps || 0) * 0.18; rects.push(d.kind === 'arch' ? [d.x, y + d.h, d.w, d.w / 2 + 0.02] : [d.x + 0.16, y + d.h * 0.4, d.w - 0.32, d.h * 0.5]); }
        if (s.clock) rects.push([s.clock.x - s.clock.r, s.clock.y - s.clock.r, s.clock.r * 2, s.clock.r * 2]);
        return rects;
    }

    // ---- The pavement, the road, the kerb's lamps ----------------------------------
    function lampPost(g, x, y, s = 1, lit = true) {
        g.poly([[x - 0.16 * s, y], [x + 0.16 * s, y], [x + 0.1 * s, y + 0.5 * s], [x - 0.1 * s, y + 0.5 * s]], IRON, { mat: 'metal' });
        g.rect(x - 0.055 * s, y + 0.5 * s, 0.11 * s, 2.7 * s, IRON, { mat: 'metal' });
        g.line([[x - 0.34 * s, y + 2.9 * s], [x + 0.34 * s, y + 2.9 * s]], 0.06 * s, IRON, { edge: false });
        const ly = y + 3.2 * s;
        g.poly([[x - 0.16 * s, ly], [x + 0.16 * s, ly], [x + 0.26 * s, ly + 0.5 * s], [x - 0.26 * s, ly + 0.5 * s]], lit ? HOT : GLASS, { emit: lit });
        g.poly([[x - 0.3 * s, ly + 0.5 * s], [x + 0.3 * s, ly + 0.5 * s], [x, ly + 0.78 * s]], IRON, {}); g.dot(x, ly + 0.82 * s, 0.05 * s, IRON, { edge: false });
        g.line([[x - 0.16 * s, ly], [x - 0.26 * s, ly + 0.5 * s]], 0.035 * s, IRON, { edge: false, wob: 0 }); g.line([[x + 0.16 * s, ly], [x + 0.26 * s, ly + 0.5 * s]], 0.035 * s, IRON, { edge: false, wob: 0 });
        snowCap(g, x - 0.26 * s, ly + 0.6 * s, 0.52 * s, 0.1); snowCap(g, x - 0.34 * s, y + 2.93 * s, 0.68 * s, 0.07);
    }
    // A kerb's lamp, as a sprite of its own: whoever walks the pavement passes behind it.
    function lamp(g, l) {
        lampPost(g, 0, 0, 1, true);
        if (l.bow) { garland(g, -0.07, 2.6, 0.07, 1.2, 0); bow(g, 0, 2.7, 0.24); wreath(g, 0, 2.2, 0.3, g.r); }
        if (l.sign) { g.rect(0.1, 2.25, 1.5, 0.42, '#1c2a4a', {}); g.text('HUMBUG LANE', 0.85, 2.36, 0.2, '#f1ead6', { maxW: 1.36 }); }
        g.pool(0, 3.3, 1.6, 0.8);
    }
    // 12 m of street: flags, the kerb, the road with its ruts, and the lamplight lying on all of it.
    const GROUND_TILE = 12;
    function ground(g, t) {
        const G = L.GROUND, w = t.w, r = L.rng(t.seed || 1);
        g.rect(0, -0.6, w, G.base + 0.75, '#e6ecfa', { mat: 'snow', grad: 0.0, edge: false, wob: 0 });
        // The road: packed, greyer, two ruts and the marks of hooves.
        g.rect(0, G.road0, w, G.road1 - G.road0, '#c9d2e6', { mat: 'snow', edge: false, wob: 0 });
        for (const y of [G.road0 + 0.55, G.road1 - 0.55]) { const pts = []; for (let i = 0; i <= 12; i++) pts.push([w * i / 12, y + 0.05 * Math.sin((t.x + w * i / 12) * 0.6)]); g.line(pts, 0.13, '#a9b4d0', { edge: false, a: 0.8, wob: 0 }); }
        for (let i = 0; i < 16; i++) g.ell(0.1 + r() * (w - 0.2), G.road0 + 0.8 + r() * (G.road1 - G.road0 - 1.6), 0.09, 0.04, '#aab6d2', { edge: false, a: 0.7 });
        for (let i = 0; i < 9; i++) { const rx = 1.2 + r() * 2.2; g.ell(rx + r() * (w - 2 * rx), 0.4 + r() * (G.base - 0.9), rx, 0.16 + r() * 0.3, i % 3 ? SHADE : '#ffffff', { edge: false, a: 0.3, smooth: true }); }
        // The kerb and the flags showing through where it has been swept.
        g.rect(0, G.kerb - 0.07, w, 0.14, '#8f97ac', { edge: false, wob: 0 });
        for (let i = 0; i < 10; i++) { const x = r() * (w - 1.3); g.rect(x, G.pave0 + r() * 0.3, 0.7 + r() * 0.5, 0.16, '#a8b0c4', { edge: false, a: 0.55, wob: 0.03 }); }
        // Footprints along the pavement.
        for (let i = 0; i < 26; i++) g.ell(0.1 + r() * (w - 0.2), G.pave0 + 0.05 + r() * 0.5, 0.07, 0.035, '#b9c4dc', { edge: false, a: 0.8 });
        // Drifts at the front of the picture.
        const pts = [[0, -0.6]];
        for (let i = 0; i <= 12; i++) pts.push([w * i / 12, G.fore + 0.12 * Math.sin((t.x + w * i / 12) * 0.9) + 0.1 * Math.sin((t.x + w * i / 12) * 2.3)]);
        pts.push([w, -0.6]);
        g.poly(pts, SNOW, { mat: 'snow', edge: false, wob: 0 });
        for (const l of t.lights) g.pool(l.x - t.x, G.base - 0.5, l.r * 1.25, l.k * 0.8);
        for (const l of t.lamps) g.pool(l.x - t.x, G.kerb, 4.6, 1.05, '#ffb868');
    }

    // ---- The far country ----------------------------------------------------------------
    // Drawn in px (the pen's metre is a px here): F is the frame, x0 the tile's left in px.
    function hills(g, t, F, seed) {
        const k = F.layers.hill.ppm, wpx = t.w * k, n = 40, yAt = xm => lerp(F.hill.lo, F.hill.hi, L.hillY(seed, xm)) * F.ppm;
        const pts = [[0, 0]];
        for (let i = 0; i <= n; i++) pts.push([wpx * i / n, yAt(t.x + t.w * i / n)]);
        pts.push([wpx, 0]);
        g.poly(pts, '#dbe4f6', { mat: 'snow', grad: 0.16, wob: 0, edge: false });
        if (g.S.edge) g.line(pts.slice(1, -1), g.S.edge, g.S.edgeCol, { edge: false, wob: 0 });
        const u = k;                                                   // a hill-metre in px
        const scaled = (x, y, s, fn) => { g.ctx.save(); g.ctx.translate(x, y); g.ctx.scale(u * s, u * s); const p = g.ppm; g.ppm = p * u * s; fn(); g.ppm = p; g.ctx.restore(); };
        if (t.lane) { const pts2 = []; for (let i = 0; i <= 10; i++) { const xm = lerp(t.lane.x0, t.lane.x1, i / 10); pts2.push([(xm - t.x) * k, yAt(xm) - (t.lane.drop + 0.1 * Math.sin(i)) * (F.hill.hi - F.hill.lo) * F.ppm * 0.6]); } g.line(pts2, u * 0.5, '#c6d2ec', { edge: false, wob: 0 }); for (let i = 0; i <= 10; i += 2) { g.dot(pts2[i][0], pts2[i][1] + u * 0.9, u * 0.22, '#ffd27a', { emit: true, edge: false }); g.glow(pts2[i][0], pts2[i][1] + u * 0.9, u * 2.4, '#ffc070', 0.6); } }
        for (const th of t.things) {
            const x = (th.x - t.x) * k, y = yAt(th.x) - th.drop * (F.hill.hi - F.hill.lo) * F.ppm * 0.5;
            scaled(x, y, th.s, () => hillThing(g, th));
        }
    }
    function hillThing(g, th) {
        const r = L.rng(th.seed);
        if (th.kind === 'cottage') {
            const w = 5 + r() * 2.5, h = 2.8 + r() * 0.8, col = r.pick(['#8a4a38', '#d9cfb4', '#9a968c', '#6a2f2a', '#3f5a48']);
            g.rect(-w / 2, 0, w, h, col, { mat: 'wall' });
            g.poly([[-w / 2 - 0.4, h], [w / 2 + 0.4, h], [w * 0.15, h + 2.4], [-w * 0.15, h + 2.4]], SNOW, { mat: 'snow' });
            g.rect(w * 0.2, h + 1.2, 0.8, 2, '#7a4638', {});
            for (const wx of [-w * 0.3, 0, w * 0.3]) { g.rect(wx - 0.45, 0.9, 0.9, 1.2, LIT, { emit: true }); g.glow(wx, 1.5, 2.6, '#ffc070', 0.7); }
            if (th.lit) for (let i = 0; i <= 8; i++) bulb(g, -w / 2 + w * i / 8, h - 0.15, L.BULBS[th.bulbs][i % L.BULBS[th.bulbs].length], 0.16);
            fir(g, -w / 2 - 1.6, 0, 4 + r() * 2, { seed: th.seed, far: true, bulbs: th.lit && r.chance(0.5) ? th.bulbs : null });
        } else if (th.kind === 'firs') {
            for (let i = 0; i < 5; i++) fir(g, (i - 2) * 1.9 + r(), -r() * 0.6, 4 + r() * 4, { seed: th.seed + i, far: true });
        } else if (th.kind === 'bigtree') {
            fir(g, 0, 0, 9, { seed: th.seed, far: true, bulbs: th.bulbs, star: true });
        } else if (th.kind === 'chapel') {
            g.rect(-3, 0, 6, 3.4, '#b8b4aa', { mat: 'wall' }); g.poly([[-3.3, 3.4], [3.3, 3.4], [0, 6]], SNOW, { mat: 'snow' });
            g.rect(-4.6, 0, 2, 6, '#b8b4aa', { mat: 'wall' }); g.poly([[-4.9, 6], [-2.3, 6], [-3.6, 10.5]], '#4a5262', { mat: 'roof' });
            g.rect(-4.1, 3.6, 1, 1.5, LIT, { emit: true }); for (const wx of [-1.4, 0.4, 2]) g.rect(wx - 0.4, 1, 0.8, 1.7, '#ffc890', { emit: true });
            g.glow(-0.5, 2, 5, '#ffc070', 0.6);
        } else if (th.kind === 'mill') {
            g.poly([[-1.8, 0], [1.8, 0], [1.1, 7], [-1.1, 7]], '#c9c2b0', { mat: 'wall' }); g.poly([[-1.5, 7], [1.5, 7], [0, 8.8]], SNOW, { mat: 'snow' });
            g.rect(-0.4, 3.4, 0.8, 1.1, LIT, { emit: true }); g.glow(0, 4, 2.6, '#ffc070', 0.6);
            for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5; g.line([[0, 7], [Math.cos(a) * 6, 7 + Math.sin(a) * 6]], 0.3, '#5a3a24', {}); if (th.lit) for (let j = 1; j <= 4; j++) bulb(g, Math.cos(a) * j * 1.4, 7 + Math.sin(a) * j * 1.4, '#ffd890', 0.16); }
        } else if (th.kind === 'bonfire') {
            g.poly([[-0.9, 0], [0.9, 0], [0, 1.2]], '#3a2418', {}); flame(g, 0, 0.5, 0.9);
            for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 1.5; g.rect(x - 0.2, 0, 0.4, 1.3, '#2a2c3a', { edge: false }); g.dot(x, 1.5, 0.26, '#2a2c3a', { edge: false }); }
            g.glow(0, 1, 7, '#ff9a4a', 0.7);
        }
    }
    function mountains(g, t, F, seed) {
        const k = F.layers.mount.ppm, wpx = t.w * k, n = 56;
        // Two ranges: a far one, tall and pale, and a nearer, lower, darker one before it.
        for (const [sd, lo, hi, col, snow, air] of [[seed, F.mount.lo + (F.mount.hi - F.mount.lo) * 0.25, F.mount.hi, '#9aa8d6', 0.42, 1], [seed + 50, F.mount.lo - 1, F.mount.lo + (F.mount.hi - F.mount.lo) * 0.62, '#6f7fb4', 0.6, 0]]) {
            const yAt = xm => lerp(lo, hi, L.mountY(sd, xm * (air ? 1 : 1.5))) * F.ppm, pts = [[0, 0]], top = [];
            for (let i = 0; i <= n; i++) { const p = [wpx * i / n, yAt(t.x + t.w * i / n)]; pts.push(p); top.push(p); }
            pts.push([wpx, 0]);
            g.poly(pts, col, { mat: 'stone', grad: 0.22, wob: 0, edge: false });
            // Each peak's far side is in shade.
            for (let i = 1; i < n; i++) {
                if (!(top[i][1] > top[i - 1][1] && top[i][1] >= top[i + 1][1])) continue;
                let j = i + 1; while (j < n && top[j + 1][1] < top[j][1]) j++;
                const pk = top[i], v = top[j], drop = pk[1] - v[1];
                if (drop < 6) continue;
                g.poly([pk, ...top.slice(i + 1, j + 1), [pk[0] + (v[0] - pk[0]) * 0.3, v[1]]], '#2a3a78', { edge: false, wob: 0, a: 0.22, smooth: true });
            }
            // Snow on whatever is high: one cap a summit, its lower edge ragged.
            const line = lerp(lo, hi, snow) * F.ppm;
            for (let i = 0; i <= n; i++) {
                if (top[i][1] < line) continue;
                let j = i; while (j < n && top[j + 1][1] >= line) j++;
                const cap = top.slice(i, j + 1);
                for (let k = j; k >= i; k--) { const xm = t.x + t.w * k / n, d = 0.35 + 0.5 * L.noise(sd + 3, xm / 2.2); cap.push([top[k][0], top[k][1] - (top[k][1] - line) * d - 1]); }
                if (cap.length >= 4) g.poly(cap, '#f4f7ff', { mat: 'snow', edge: false, wob: 0, a: 0.95, smooth: true });
                i = j;
            }
            if (g.S.edge) g.line(top, g.S.edge, g.S.edgeCol, { edge: false, wob: 0 });
        }
    }
    // The front of the picture: a bank of snow, a bollard or a sapling now and then.
    function fore(g, t) {
        const w = t.w, pts = [[0, -1]];
        for (let i = 0; i <= 12; i++) pts.push([w * i / 12, 0.42 + 0.16 * Math.sin((t.x + w * i / 12) * 0.7) + 0.1 * Math.sin((t.x + w * i / 12) * 1.9)]);
        pts.push([w, -1]);
        g.poly(pts, SNOW, { mat: 'snow', grad: 0.05, edge: false, wob: 0 });
        for (const th of t.things) {
            if (th.kind === 'bollard') { g.rect(th.x - 0.14, 0.3, 0.28, 0.75, IRON, { mat: 'metal' }); g.dot(th.x, 1.08, 0.17, IRON, {}); snowCap(g, th.x - 0.15, 1.16, 0.3, 0.12); bow(g, th.x, 0.8, 0.16); }
            else if (th.kind === 'sapling') fir(g, th.x, 0.3, th.h, { seed: t.seed, bulbs: th.bulbs, slim: true });
            else if (th.kind === 'pillar') { g.rect(th.x - 0.26, 0.3, 0.52, 1.25, '#a3201a', { mat: 'metal' }); g.ell(th.x, 1.55, 0.3, 0.14, '#a3201a', {}); g.rect(th.x - 0.16, 1.15, 0.32, 0.06, '#1c1f24', { edge: false }); snowCap(g, th.x - 0.26, 1.64, 0.52, 0.14); }
        }
    }
    const FORE_TILE = 12;
    function foreTile(seed, i) {
        const r = L.rng(hash(seed, i * 5 + 1)), things = [];
        if (r.chance(0.5)) things.push({ kind: r.pick(['bollard', 'bollard', 'sapling', 'pillar']), x: r.range(1.5, FORE_TILE - 1.5), h: r.range(1.2, 1.9), bulbs: r.pick(['classic', 'warm']) });
        return { i, x: i * FORE_TILE, w: FORE_TILE, things, seed: hash(seed, i + 77) };
    }

    const EXTRA = {};
    return { snowCap, icicles, bow, wreath, garland, string, bulb, fir, star, present, presents, lantern, barrel, goods, flame, window, building, lot, lotPad, litRects, lamp, lampPost, ground, GROUND_TILE, hills, mountains, fore, FORE_TILE, foreTile, snowman, bin, GOODS,
        LOTS, EXTRA, stall, drift, wallFace, roof, door, trimLine, chimney, shopWindow,
        LIT, HOT, AMBER, SNOW, FIR, RED, GOLD, IRON, WOOD, CREAM, HOLLY, GLASS };
})();
