// Humbug Lane's grander and stranger places (SPEC §10.45.8): a variety
// theatre, a railway station, the fire station, the ice works, a children's
// home, the public library and a chestnut kiosk in the terrace; a frozen
// canal, a covered market, almshouses, an observatory and a ruined abbey
// as places to look forward to; a gasholder, a fair's wheel and a viaduct
// behind the roofs; and twenty-odd shops' signs, with a bookshop of every
// sort among them.
//
// Each place is said three ways, as the rest of the street is:
//   art      what it looks like, through any pen, drawn once into its sprite
//            (registered with HumbugArt.LOTS, and HumbugArt.EXTRA for shops)
//   live     what moves in it, drawn each frame over the sprite by the cast
//   tap      what a tap does to it, and who lives there (populate)
// Metres throughout, y up from the lot's foot.

const HumbugPlaces = (() => {
    const L = HumbugLogic, A = HumbugArt, { TAU, clamp, lerp } = L, G = L.GROUND;
    const { LIT, HOT, AMBER, SNOW, FIR, RED, GOLD, IRON, WOOD, CREAM, HOLLY, GLASS } = A;
    const BRASS = '#d8b048', STONE = '#b8b2a4', DARK = '#1c1f24', COPPER = '#5a8a7a', ICE = '#cfe6ff';

    // ---- Small things -----------------------------------------------------------------
    const arc = (x, y, rx, ry, a0, a1, n = 12) => { const p = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); p.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]); } return p; };
    // A gothic arch, w wide and h to its point: two arcs, each struck from the other's springing.
    function gothic(x, y, w, h) {
        const ys = y + h - w * Math.sqrt(3) / 2, p = [[x, y]];
        for (let i = 0; i <= 10; i++) { const a = Math.PI - i / 10 * Math.PI / 3; p.push([x + w + Math.cos(a) * w, ys + Math.sin(a) * w]); }
        for (let i = 0; i <= 10; i++) { const a = Math.PI / 3 - i / 10 * Math.PI / 3; p.push([x + Math.cos(a) * w, ys + Math.sin(a) * w]); }
        p.push([x + w, y]);
        return p;
    }
    // A hanging sign on an iron bracket, on the side away from the door, and what is painted on it.
    function bracketSign(g, b, emblem, col = '#1f3a2a') {
        const d = b.door, side = d.x + d.w / 2 < b.w / 2 ? 1 : -1, x = side > 0 ? b.w - 0.2 : 0.2, y = b.floors[1].y + 0.7;
        g.line([[x, y + 0.9], [x + side * 1.0, y + 0.9]], 0.07, IRON, { edge: false }); g.line([[x, y + 0.4], [x + side * 0.6, y + 0.9]], 0.05, IRON, { edge: false });
        const cx = x + side * 0.62;
        g.line([[cx - 0.22, y + 0.9], [cx - 0.22, y + 0.72]], 0.03, IRON, { edge: false }); g.line([[cx + 0.22, y + 0.9], [cx + 0.22, y + 0.72]], 0.03, IRON, { edge: false });
        g.rect(cx - 0.32, y, 0.64, 0.74, col, { mat: 'wood' }); g.rect(cx - 0.26, y + 0.06, 0.52, 0.62, '#e9dcb0', {});
        emblem(cx, y + 0.37);
        A.snowCap(g, cx - 0.34, y + 0.74, 0.68, 0.08);
    }
    const books = (g, x, y, w, h, r, o = {}) => { let xx = x; while (xx < x + w - 0.05) { const bw = 0.05 + r() * 0.06, bh = h * (0.7 + r() * 0.3); g.rect(xx, y, bw, bh, r.pick(['#b3261e', '#1f5a3a', '#22438a', '#8a5a34', '#c89a1f', '#3a2a5a', '#1f5560']), { edge: false, ...o }); xx += bw + 0.01; } };
    // Shelves of books, a green lamp and a ladder: what a lit library or bookshop window shows.
    function shelves(g, x, y, w, h, r, far) {
        g.rect(x, y, w, h, '#5a3a24', { emit: true, l: 1.25 });
        if (far) return;
        const n = Math.max(3, Math.round(h / 0.62));
        for (let i = 0; i < n; i++) { const sy = y + 0.08 + i * (h - 0.1) / n; books(g, x + 0.06, sy, w - 0.12, (h - 0.1) / n - 0.1, r, { emit: true, l: 1.1 }); g.rect(x, sy - 0.04, w, 0.04, '#3a2418', { emit: true, edge: false }); }
        g.line([[x + w * 0.62, y], [x + w * 0.8, y + h * 0.82]], 0.03, '#8a6a3a', { emit: true, edge: false }); g.line([[x + w * 0.78, y], [x + w * 0.96, y + h * 0.82]], 0.03, '#8a6a3a', { emit: true, edge: false });
        for (let i = 1; i < 6; i++) { const t = i / 6; g.line([[x + w * (0.62 + 0.18 * t), y + h * 0.82 * t], [x + w * (0.78 + 0.18 * t), y + h * 0.82 * t]], 0.025, '#8a6a3a', { emit: true, edge: false }); }
        g.rect(x + w * 0.2, y + 0.06, 0.04, 0.32, BRASS, { emit: true, edge: false }); g.ell(x + w * 0.22, y + 0.42, 0.16, 0.08, '#2a8a4a', { emit: true, l: 1.2 });
        g.glow(x + w * 0.22, y + 0.36, 0.7, '#9aff9a', 0.4);
    }
    // A window of this file's own kinds, or the street's.
    function pane(g, s, w, lit, glow, far) {
        const r = L.rng(L.hash(s.seed || 1, w.i * 13 + 5));
        if (w.kind === 'fan') {
            const { x, y, h } = w, ww = w.w, top = y + h - ww / 2;
            g.poly([[x - 0.25, y - 0.15], [x + ww + 0.25, y - 0.15], ...arc(x + ww / 2, top, ww / 2 + 0.25, ww / 2 + 0.25, 0, Math.PI, 16)], s.wall.trim, {});
            const glass = [[x + ww, y], ...arc(x + ww / 2, top, ww / 2, ww / 2, 0, Math.PI, 16), [x, y]];
            g.poly(glass, lit ? LIT : GLASS, lit ? { emit: true } : {});
            if (lit && !far) for (let i = 0; i < 5; i++) g.rect(x + 0.3 + i * (ww - 0.6) / 5, y + 0.1, 0.35, 0.9 + r() * 0.4, '#3a2a30', { emit: true, edge: false, a: 0.6 });   // travellers in the hall
            if (!far) {
                for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; g.line([[x + ww / 2, top], [x + ww / 2 + Math.cos(a) * ww / 2, top + Math.sin(a) * ww / 2]], 0.06, s.wall.trim, { edge: false, wob: 0 }); }
                g.line(arc(x + ww / 2, top, ww * 0.22, ww * 0.22, 0, Math.PI, 8), 0.07, s.wall.trim, { edge: false, wob: 0 });
                for (let i = 1; i < 4; i++) g.line([[x + ww * i / 4, y], [x + ww * i / 4, top]], 0.07, s.wall.trim, { edge: false, wob: 0 });
                g.line([[x, top], [x + ww, top]], 0.08, s.wall.trim, { edge: false, wob: 0 });
            }
            if (lit && glow) g.glow(x + ww / 2, y + h / 2, h, '#ffc070', 0.6);
            return;
        }
        if (w.kind === 'shelves') {
            const { x, y, h } = w, ww = w.w, top = y + h - ww / 2;
            g.poly([[x - 0.14, y - 0.14], [x + ww + 0.14, y - 0.14], ...arc(x + ww / 2, top, ww / 2 + 0.14, ww / 2 + 0.14, 0, Math.PI, 10), [x - 0.14, y - 0.14]], s.wall.trim, {});
            g.poly([[x + ww, y], ...arc(x + ww / 2, top, ww / 2, ww / 2, 0, Math.PI, 10), [x, y]], lit ? '#ffd890' : GLASS, lit ? { emit: true } : {});
            if (lit) shelves(g, x + 0.08, y + 0.08, ww - 0.16, h - ww / 2 - 0.12, r, far);
            if (!far) { g.line([[x + ww / 2, top], [x + ww / 2, top + ww / 2]], 0.05, s.wall.trim, { edge: false }); g.line([[x, top], [x + ww, top]], 0.06, s.wall.trim, { edge: false }); A.snowCap(g, x - 0.14, y - 0.14, ww + 0.28, 0.12); }
            if (lit && glow) g.glow(x + ww / 2, y + h / 2, h * 0.9, '#ffd890', 0.55);
            return;
        }
        A.window(g, s, w, lit, glow, far);
        // A children's home's windows, lit: paper chains, a cut-out snowflake, a face at the glass.
        if (lit && !far && w.chains) {
            const { x, y, h } = w, ww = w.w, cols = ['#d83a2a', '#e0a020', '#3ac06a', '#2a8ad0'];
            for (let i = 0; i < 6; i++) g.line([[x + ww * i / 6, y + h - 0.08 - (i % 2) * 0.1], [x + ww * (i + 1) / 6, y + h - 0.08 - ((i + 1) % 2) * 0.1]], 0.05, cols[i % 4], { emit: true, edge: false, wob: 0 });
            if (w.flake) { const fx = x + ww * 0.72, fy = y + h * 0.62; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI; g.line([[fx - Math.cos(a) * 0.16, fy - Math.sin(a) * 0.16], [fx + Math.cos(a) * 0.16, fy + Math.sin(a) * 0.16]], 0.035, '#ffffff', { emit: true, edge: false, wob: 0 }); } }
            if (w.face) { const fx = x + ww * 0.32; g.dot(fx, y + 0.42, 0.15, r.pick(['#e8b890', '#d9a47a', '#a8724a', '#f0c8a0']), { emit: true, edge: false }); g.ell(fx, y + 0.53, 0.16, 0.08, r.pick(['#3a2418', '#c88a3a', '#1c1816']), { emit: true, edge: false }); g.rect(fx - 0.2, y + 0.05, 0.4, 0.22, r.pick(['#b3261e', '#22438a', '#1f5a3a']), { emit: true, edge: false }); }
        }
    }
    const panes = (g, s, mode) => { for (const w of s.windows) pane(g, s, w, mode === 'static' ? w.lit : mode === 'lit', mode === 'static', g.far); };
    const lamps = (g, s) => { for (const l of s.lights) g.pool(l.x, l.y, l.r * 0.7, 0.6); };

    // ---- The terrace's grander buildings ----------------------------------------------
    function musichall(g, s, mode) {
        const r = L.rng(s.seed || 1), far = g.far, w = s.w, h = s.h, lit = mode !== 'dark', T = s.wall.trim;
        A.wallFace(g, 0, 0, w, h, s.wall, r, far);
        for (const x of [0.15, w / 2 - 3.25, w / 2 + 2.7, w - 0.7]) g.rect(x, 0, 0.55, h, T, { mat: 'wall', l: 0.94 });
        g.rect(-0.25, h - 0.15, w + 0.5, 0.4, T, {});
        g.poly([[w / 2 - 5, h + 0.25], [w / 2 + 5, h + 0.25], [w / 2, h + 3.1]], s.wall.col, { mat: 'wall', l: 1.05 });
        g.line([[w / 2 - 5.1, h + 0.2], [w / 2, h + 3.2], [w / 2 + 5.1, h + 0.2]], 0.22, T, { edge: false });
        g.poly([[w / 2 - 5.2, h + 0.36], [w / 2, h + 3.36], [w / 2 + 5.2, h + 0.36], [w / 2 + 4.6, h + 0.5], [w / 2, h + 3.0], [w / 2 - 4.6, h + 0.5]], SNOW, { mat: 'snow' });
        A.snowCap(g, -0.25, h + 0.25, w + 0.5, 0.18);
        panes(g, s, mode);
        // Its name in lights between the floors.
        const ny = 9.0;
        g.rect(w / 2 - 5, ny, 10, 1.1, '#1c2440', { mat: 'wood' });
        g.text(s.name, w / 2, ny + 0.25, 0.6, '#ffe9a0', { maxW: 9.2, emit: true });
        if (!far) for (let i = 0; i <= 20; i++) { const t = i / 20, px = w / 2 - 5 + 10 * t; A.bulb(g, px, ny + 1.18, '#ffd890', 0.06); A.bulb(g, px, ny - 0.07, '#ffd890', 0.06); }
        // The doors under the canopy, and the playbills either side.
        for (const d of s.doors) { g.rect(d.x - 0.12, 0, d.w + 0.24, d.h + 0.18, T, {}); g.rect(d.x, 0, d.w, d.h, '#5a1f1f', { mat: 'wood' }); g.rect(d.x + 0.15, d.h * 0.38, d.w - 0.3, d.h * 0.5, lit ? AMBER : GLASS, lit ? { emit: true } : {}); g.dot(d.x + d.w * 0.85, d.h * 0.45, 0.05, GOLD, { edge: false }); }
        for (const bx of s.bills) {
            g.rect(bx - 0.08, 0.9, 1.66, 2.3, GOLD, {}); g.rect(bx, 0.98, 1.5, 2.14, '#efe0b8', {});
            if (!far) { g.text('TONIGHT', bx + 0.75, 2.75, 0.22, RED, { maxW: 1.3 }); g.dot(bx + 0.75, 2.1, 0.32, r.pick(['#2a8ad0', '#3ac06a', '#e0a020']), { edge: false }); g.dot(bx + 0.75, 2.3, 0.12, '#f0c8a0', { edge: false }); g.text(r.pick(['PANTO!', 'JUGGLERS', 'THE AMAZING', 'SING-SONG']), bx + 0.75, 1.25, 0.18, '#1c2440', { maxW: 1.3 }); }
        }
        // The canopy: glass on iron, its edge strung with bulbs (the cast sets them chasing).
        const C = s.canopy;
        for (const x of [C.x0 + 0.3, C.x1 - 0.3]) g.line([[x, C.y], [x, C.y + 1.6]], 0.07, IRON, { edge: false });
        g.poly([[C.x0, C.y], [C.x1, C.y], [C.x1 + 0.2, C.y + 0.45], [C.x0 - 0.2, C.y + 0.45]], '#3a3a44', { mat: 'metal' });
        g.rect(C.x0 - 0.2, C.y + 0.45, C.x1 - C.x0 + 0.4, 0.12, GOLD, {});
        A.snowCap(g, C.x0 - 0.2, C.y + 0.57, C.x1 - C.x0 + 0.4, 0.16);
        if (!far) for (let x = C.x0; x <= C.x1 + 1e-6; x += 0.42) A.bulb(g, x, C.y - 0.04, '#ffe9a0', 0.07);
        g.pool(w / 2, 2, 5, 0.8, '#ffd27a');
        A.garland(g, 0.4, h - 0.2, w / 2, h - 0.2, 0.4, far); A.garland(g, w / 2, h - 0.2, w - 0.4, h - 0.2, 0.4, far);
        if (!far) A.drift(g, s, w);
    }
    function station(g, s, mode) {
        const r = L.rng(s.seed || 1), far = g.far, w = s.w, h = s.h, H = s.hall, T = s.wall.trim, lit = mode !== 'dark';
        // The train shed's arch, over the right wing, behind everything.
        g.poly(arc(w * 0.78, h, w * 0.2, 5.6, 0, Math.PI, 14), '#5a6680', { mat: 'metal' });
        g.poly(arc(w * 0.78, h, w * 0.2 - 0.5, 5.0, 0, Math.PI, 14), '#ffe6b0', { emit: true, a: 0.3 });      // glass, lit from the platforms under it
        if (!far) for (let i = 1; i < 9; i++) { const a = i / 9 * Math.PI; g.line([[w * 0.78, h], [w * 0.78 + Math.cos(a) * w * 0.2, h + Math.sin(a) * 5.6]], 0.07, '#3a3e4c', { edge: false, wob: 0 }); }
        if (!far) for (const k of [0.45, 0.75]) g.line(arc(w * 0.78, h, w * 0.2 * k, 5.6 * k, 0, Math.PI, 10), 0.06, '#3a3e4c', { edge: false, wob: 0 });
        g.poly([...arc(w * 0.78, h + 0.1, w * 0.2 + 0.1, 5.75, 0, Math.PI, 14).slice(3, 12), ...arc(w * 0.78, h, w * 0.18, 5.2, 0, Math.PI, 14).slice(3, 12).reverse()], SNOW, { mat: 'snow' });
        if (g.rec) { g.rec.smokes.push([w * 0.7, h + 5.4, 1]); g.rec.smokes.push([w * 0.86, h + 4.6, 1]); }
        // The wings, then the hall standing up between them.
        A.wallFace(g, 0, 0, w, h, s.wall, r, far);
        g.poly([[-0.25, h], [w + 0.25, h], [w - 0.4, h + 1.4], [0.4, h + 1.4]], '#4a5262', { mat: 'roof' });
        A.snowCap(g, 0.3, h + 1.4, w - 0.6, 0.3);
        g.rect(-0.25, h - 0.12, w + 0.5, 0.24, T, {});
        A.wallFace(g, H.x, 0, H.w, H.h, { ...s.wall, col: s.wall.col }, r, far);
        for (const x of [H.x, H.x + H.w - 0.6]) g.rect(x, 0, 0.6, H.h, STONE, { mat: 'stone' });
        g.poly([[H.x - 0.3, H.h], [H.x + H.w + 0.3, H.h], [H.x + H.w / 2, H.h + 3.6]], STONE, { mat: 'stone' });
        g.poly([[H.x - 0.4, H.h + 0.15], [H.x + H.w / 2, H.h + 3.8], [H.x + H.w + 0.4, H.h + 0.15], [H.x + H.w - 0.4, H.h + 0.3], [H.x + H.w / 2, H.h + 3.4], [H.x + 0.4, H.h + 0.3]], SNOW, { mat: 'snow' });
        const c = s.clock;
        g.dot(c.x, c.y, c.r + 0.18, T, {}); g.dot(c.x, c.y, c.r, lit ? '#fff2c8' : '#c9c2b0', lit ? { emit: true } : {});
        if (!far) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.line([[c.x + Math.cos(a) * c.r * 0.8, c.y + Math.sin(a) * c.r * 0.8], [c.x + Math.cos(a) * c.r * 0.93, c.y + Math.sin(a) * c.r * 0.93]], 0.05, '#2a2420', { edge: false, emit: lit, wob: 0 }); }
        if (lit && mode === 'static') g.glow(c.x, c.y, c.r * 2.4, '#ffe9b0', 0.5);
        g.rect(H.x + 0.7, 10.3, H.w - 1.4, 0.9, '#22335a', { mat: 'wood' }); g.text(s.name, H.x + H.w / 2, 10.5, 0.5, GOLD, { maxW: H.w - 1.8, emit: true });
        panes(g, s, mode);
        A.door(g, s.door, s, r, far, lit);
        // An iron and glass porch over the door, strung with bulbs.
        g.poly([[H.x - 0.5, 3.4], [H.x + H.w + 0.5, 3.4], [H.x + H.w + 0.8, 3.75], [H.x - 0.8, 3.75]], '#3a3a44', { mat: 'metal' }); A.snowCap(g, H.x - 0.8, 3.75, H.w + 1.6, 0.16);
        for (const x of [H.x - 0.3, H.x + H.w + 0.3]) g.line([[x, 0], [x, 3.4]], 0.09, IRON, { edge: false });
        if (!far) A.string(g, H.x - 0.6, 3.38, H.x + H.w + 0.6, 3.38, 0.25, 'warm');
        A.garland(g, H.x, H.h - 0.6, H.x + H.w, H.h - 0.6, 0.6, far); A.wreath(g, c.x, c.y - c.r - 0.8, 0.5, r, far);
        lamps(g, s);
        if (!far) A.drift(g, s, w);
    }
    function firestation(g, s, mode) {
        const r = L.rng(s.seed || 1), far = g.far, w = s.w, h = s.h, T = s.wall.trim;
        // The bell turret.
        const bx = s.bell.x;
        g.rect(bx - 0.9, h, 1.8, 2.6, T, { mat: 'wall' }); g.rect(bx - 0.6, h + 0.6, 1.2, 1.6, '#141a2c', {});
        g.poly([[bx - 1.15, h + 2.6], [bx + 1.15, h + 2.6], [bx, h + 3.9]], '#6e1f1f', { mat: 'roof' }); g.poly([[bx - 1.2, h + 2.72], [bx, h + 4.05], [bx + 1.2, h + 2.72], [bx + 0.7, h + 2.9], [bx, h + 3.7], [bx - 0.7, h + 2.9]], SNOW, { mat: 'snow' });
        g.poly([[bx - 0.32, h + 0.7], [bx + 0.32, h + 0.7], [bx + 0.22, h + 1.4], [bx - 0.22, h + 1.4]], BRASS, {});
        A.wallFace(g, 0, 0, w, h, s.wall, r, far);
        g.rect(-0.15, h - 0.1, w + 0.3, 0.5, T, {}); A.snowCap(g, -0.15, h + 0.4, w + 0.3, 0.2);
        g.rect(0, 4.2, w, 0.75, STONE, { mat: 'stone' }); g.text(s.name, w / 2, 4.38, 0.38, '#8a1f1a', { maxW: w - 0.8 });
        for (const b of s.bays) {
            g.poly([[b.x - 0.2, 0], [b.x + b.w + 0.2, 0], [b.x + b.w + 0.2, b.h - 0.4], ...arc(b.x + b.w / 2, b.h - 0.4, b.w / 2 + 0.2, 0.6, 0, Math.PI, 8), [b.x - 0.2, b.h - 0.4]], T, {});
            g.poly([[b.x, 0], [b.x + b.w, 0], [b.x + b.w, b.h - 0.4], ...arc(b.x + b.w / 2, b.h - 0.4, b.w / 2, 0.45, 0, Math.PI, 8), [b.x, b.h - 0.4]], '#b3261e', { mat: 'wood' });
            if (!far) { g.line([[b.x + b.w / 2, 0], [b.x + b.w / 2, b.h - 0.2]], 0.06, '#5a1210', { edge: false }); for (const f of [0.3, 0.6]) g.rect(b.x + 0.15, b.h * f, b.w - 0.3, 0.06, GOLD, { edge: false }); for (const sx of [0.25, 0.75]) g.rect(b.x + b.w * sx - 0.3, b.h * 0.66, 0.6, 0.5, LIT, { emit: mode !== 'dark', a: mode !== 'dark' ? 1 : 0.4 }); }
        }
        panes(g, s, mode);
        A.lantern(g, w / 2, 3.3, 1.1, true);
        A.wreath(g, w / 2, 7.9, 0.4, r, far);
        A.trimLine(g, { trim: { garland: true, lights: true, bows: true, bulbs: 'classic' } }, 0.2, w - 0.2, h - 0.15, far);
        lamps(g, s);
        if (!far) { A.drift(g, s, w); for (const x of [0.35, w - 0.35]) { g.rect(x - 0.12, 0, 0.24, 0.8, '#8a1f1a', { mat: 'metal' }); g.dot(x, 0.85, 0.15, '#8a1f1a', {}); } }
    }
    function icehouse(g, s, mode) {
        const r = L.rng(s.seed || 1), far = g.far, w = s.w, h = s.h;
        A.wallFace(g, 0, 0, w, h, s.wall, r, far);
        g.poly([[-0.25, h], [w + 0.25, h], [w / 2, h + 2.6]], '#4a5262', { mat: 'roof' }); g.poly([[-0.3, h + 0.12], [w / 2, h + 2.8], [w + 0.3, h + 0.12], [w - 0.6, h + 0.5], [w / 2, h + 2.3], [0.6, h + 0.5]], SNOW, { mat: 'snow' });
        // Frost on the brick, top and bottom.
        if (!far) for (let i = 0; i < 14; i++) { const x = r() * (w - 0.8); g.rect(x, h - 0.2 - r() * 0.5, 0.5 + r() * 0.8, 0.2, ICE, { edge: false, a: 0.5 }); g.rect(x, 0.05, 0.4 + r() * 0.6, 0.15 + r() * 0.3, ICE, { edge: false, a: 0.45 }); }
        g.rect(0.6, 4.1, w - 1.2, 0.8, '#e9f2ff', {}); g.text(s.name, w / 2, 4.28, 0.42, '#22438a', { maxW: w - 1.6 });
        panes(g, s, mode);
        A.door(g, s.door, s, r, far, mode !== 'dark');
        // The loft door, the hoist beam over it, and the chute down to the cart.
        const F = s.loft;
        g.rect(F.x - 0.12, F.y - 0.1, F.w + 0.24, F.h + 0.2, '#e9e2d0', {}); g.rect(F.x, F.y, F.w, F.h, '#8aa8d0', { emit: true, l: 0.8 });
        if (!far) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) g.rect(F.x + 0.15 + j * 0.9, F.y + 0.15 + i * 0.55, 0.8, 0.5, ICE, { emit: true, l: 1.1 });
        if (!far) for (const dx of [0.35, F.w - 0.35]) g.line([[F.x + dx, F.y + 1.3], [F.x + dx, F.y + F.h - 0.1]], 0.05, '#5a3a24', { edge: false });
        g.rect(F.x + F.w / 2 - 0.08, F.y + F.h + 0.1, 0.16, 1.2, WOOD, { mat: 'wood' }); g.rect(F.x + F.w / 2 - 0.08, F.y + F.h + 1.2, 1.4, 0.16, WOOD, { mat: 'wood' });
        const C = s.chute;
        g.poly([[C.x0, C.y0], [C.x0 + 0.5, C.y0], [C.x1 + 0.5, C.y1], [C.x1, C.y1]], '#7a5a3a', { mat: 'wood' });
        g.line([[C.x0, C.y0 + 0.08], [C.x1, C.y1 + 0.08]], 0.06, '#5a3a24', { edge: false });
        // The cart at the foot of it, loaded with blocks, and more stacked by the door.
        if (!far) {
            g.rect(C.x1 - 0.7, 0.55, 2.0, 0.4, '#6a4a2a', { mat: 'wood' });
            for (const dx of [0, 0.55, 1.1]) g.rect(C.x1 - 0.6 + dx, 0.95, 0.5, 0.42, ICE, { l: 1.05 });
            g.rect(C.x1 - 0.3, 1.37, 0.5, 0.4, ICE, { l: 1.08 });
            for (const wx of [C.x1 - 0.4, C.x1 + 1.0]) { g.dot(wx, 0.38, 0.38, '#3a2418', {}); g.dot(wx, 0.38, 0.08, BRASS, { edge: false }); }
            for (let i = 0; i < 3; i++) g.rect(3.7 + i * 0.52, 0.05, 0.48, 0.4, ICE, { l: 1.02 }); for (let i = 0; i < 2; i++) g.rect(3.95 + i * 0.52, 0.45, 0.48, 0.4, ICE, { l: 1.05 });
            A.icicles(g, -0.2, h - 0.1, w + 0.4, r);
        }
        A.wreath(g, s.door.x + s.door.w / 2, s.door.h + 0.5, 0.32, r, far);
        lamps(g, s);
        if (!far) A.drift(g, s, w);
    }
    function orphanage(g, s, mode) {
        const r = L.rng(s.seed || 1), far = g.far, w = s.w, h = s.h, T = s.wall.trim;
        A.wallFace(g, 0, 0, w, h, s.wall, r, far);
        for (const y of [4.25, 7.65]) g.rect(0, y, w, 0.14, T, { edge: false });
        // The parapet, and a gable in the middle that says whose home it is.
        g.rect(-0.15, h - 0.1, w + 0.3, 0.6, T, {}); A.snowCap(g, -0.15, h + 0.5, w + 0.3, 0.2);
        g.poly([[w / 2 - 3, h + 0.5], [w / 2 + 3, h + 0.5], [w / 2, h + 2.9]], s.wall.col, { mat: 'wall', l: 1.04 });
        g.poly([[w / 2 - 3.2, h + 0.62], [w / 2, h + 3.1], [w / 2 + 3.2, h + 0.62], [w / 2 + 2.6, h + 0.75], [w / 2, h + 2.7], [w / 2 - 2.6, h + 0.75]], SNOW, { mat: 'snow' });
        g.dot(w / 2, h + 1.85, 0.36, mode === 'dark' ? GLASS : LIT, mode === 'dark' ? {} : { emit: true });
        g.rect(w / 2 - 2.5, h + 0.62, 5, 0.5, '#e9e2d0', {}); g.text(s.name, w / 2, h + 0.7, 0.26, '#2a2420', { maxW: 4.7 });
        for (const c of [{ x: 1, w: 0.9, y: h + 0.5, h: 1.8, pots: 2 }, { x: w - 1.9, w: 0.9, y: h + 0.5, h: 1.8, pots: 2 }]) A.chimney(g, c, s, far);
        panes(g, s, mode);
        A.door(g, s.door, s, r, far, mode !== 'dark');
        A.trimLine(g, { trim: { garland: true, lights: true, bows: true, bulbs: 'candy' } }, 0.2, w - 0.2, h - 0.15, far);
        lamps(g, s);
        if (!far) A.drift(g, s, w);
    }
    function library(g, s, mode) {
        const r = L.rng(s.seed || 1), far = g.far, w = s.w, h = s.h, T = s.wall.trim, base = s.steps * 0.2, lit = mode !== 'dark';
        // The dome over all.
        const D = s.dome;
        g.rect(D.x - 3.2, 13.0, 6.4, 1.4, s.wall.col, { mat: 'stone' }); for (let i = 0; i < 6; i++) g.rect(D.x - 2.8 + i * 1.05, 13.2, 0.45, 0.9, lit ? '#ffd890' : GLASS, lit ? { emit: true, edge: false } : { edge: false });
        g.poly(arc(D.x, 14.4, D.r, D.r, Math.PI, 0, 16), COPPER, { mat: 'roof', grad: 0.2 });
        if (!far) for (const k of [-0.6, -0.25, 0.25, 0.6]) g.line(arc(D.x, 14.4, Math.abs(k) * D.r, D.r, k < 0 ? Math.PI : 0, Math.PI / 2, 6), 0.06, '#3a6a5a', { edge: false });
        g.poly(arc(D.x, 14.45, D.r + 0.1, D.r + 0.12, Math.PI * 0.3, Math.PI * 0.7, 8).concat(arc(D.x, 14.45, D.r * 0.8, D.r * 0.92, Math.PI * 0.7, Math.PI * 0.3, 8)), SNOW, { mat: 'snow' });
        g.rect(D.x - 0.5, 17.3, 1, 1.3, T, {}); g.rect(D.x - 0.28, 17.5, 0.56, 0.8, lit ? LIT : GLASS, lit ? { emit: true } : {}); g.poly([[D.x - 0.65, 18.6], [D.x + 0.65, 18.6], [D.x, 19.3]], COPPER, {});
        A.star(g, D.x, 19.55, 0.26);
        // The steps.
        for (let i = 0; i < s.steps; i++) g.rect(0.3 + i * 0.3, i * 0.2, w - 0.6 - i * 0.6, 0.21, '#a8a296', { mat: 'stone', l: 1 - i * 0.03 });
        A.snowCap(g, 0.3, 0.02, 0.5, 0.12);
        // The building behind the columns, its windows of shelves, its door.
        A.wallFace(g, 1.6, base, w - 3.2, h - base, s.wall, r, far);
        panes(g, s, mode);
        A.door(g, { ...s.door, steps: 0 }, s, r, far, lit);
        // The entablature, the pediment, the motto.
        g.rect(1.2, h - 0.2, w - 2.4, 1.4, T, { mat: 'stone' });
        g.text(s.name, w / 2, h + 0.15, 0.62, '#3a3430', { maxW: w - 3.4 });
        g.poly([[1.0, h + 1.2], [w - 1.0, h + 1.2], [w / 2, h + 3.4]], s.wall.col, { mat: 'stone', l: 1.06 });
        g.line([[0.9, h + 1.15], [w / 2, h + 3.5], [w - 0.9, h + 1.15]], 0.2, T, { edge: false });
        g.poly([[0.8, h + 1.3], [w / 2, h + 3.62], [w - 0.8, h + 1.3], [w - 2, h + 1.45], [w / 2, h + 3.2], [2, h + 1.45]], SNOW, { mat: 'snow' });
        if (!far) g.text(s.motto, w / 2, h + 1.55, 0.24, '#5a5048', { maxW: w * 0.4 });
        A.wreath(g, w / 2, h + 2.3, 0.42, r, far);
        // The columns.
        for (const x of s.columns) {
            g.rect(x - 0.32, base, 0.64, 0.25, T, {}); g.rect(x - 0.26, base + 0.25, 0.52, h - base - 0.7, T, { mat: 'stone', grad: 0.2 });
            if (!far) for (const dx of [-0.13, 0, 0.13]) g.line([[x + dx, base + 0.35], [x + dx, h - 0.55]], 0.025, '#c9c2b0', { edge: false, wob: 0 });
            g.rect(x - 0.38, h - 0.45, 0.76, 0.25, T, {}); g.ell(x - 0.3, h - 0.45, 0.12, 0.1, T, { edge: false }); g.ell(x + 0.3, h - 0.45, 0.12, 0.1, T, { edge: false });
        }
        for (let i = 0; i < s.columns.length - 1; i++) A.garland(g, s.columns[i], h - 0.7, s.columns[i + 1], h - 0.7, 0.45, far);
        if (!far) A.string(g, s.columns[0], h - 0.85, s.columns[s.columns.length - 1], h - 0.85, 0.5, 'warm');
        // Two stone lions on their plinths, in scarves and wreaths.
        for (const [k, lx] of s.lions.entries()) lion(g, lx, k ? -1 : 1, far);
        lamps(g, s);
    }
    function lion(g, x, face, far, yawn = 0) {
        g.ctx.save(); g.ctx.translate(x, 0); g.ctx.scale(1.6, 1.6); x = 0;
        const C = '#cdc6b4', D = '#a8a296', M = '#7a7264';
        g.rect(x - 0.75, 0, 1.5, 1.3, D, { mat: 'stone' }); g.rect(x - 0.85, 1.25, 1.7, 0.14, C, {}); A.snowCap(g, x - 0.85, 1.39, 1.7, 0.1);
        const y = 1.39;
        g.ell(x - face * 0.15, y + 0.32, 0.62, 0.3, C, { mat: 'stone', grad: 0.15 });
        g.line([[x - face * 0.7, y + 0.35], [x - face * 0.95, y + 0.15], [x - face * 0.9, y + 0.05]], 0.08, C, {});
        g.line([[x + face * 0.1, y + 0.08], [x + face * 0.62, y + 0.06]], 0.13, C, {}); g.line([[x + face * 0.05, y + 0.14], [x + face * 0.55, y + 0.12]], 0.12, D, {});    // paws, forward
        for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.dot(x + face * 0.42 + Math.cos(a) * 0.3, y + 0.7 + Math.sin(a) * 0.32, 0.16, M, { mat: 'stone', edge: false }); }   // the mane
        g.dot(x + face * 0.42, y + 0.7, 0.3, D, { mat: 'stone' });
        g.dot(x + face * 0.22, y + 0.98, 0.08, M, {}); g.dot(x + face * 0.62, y + 0.98, 0.08, M, {});
        g.dot(x + face * 0.52, y + 0.64, 0.22, C, { mat: 'stone' });
        if (!far) { g.dot(x + face * 0.6, y + 0.72, 0.035, '#5a5048', { edge: false }); g.ell(x + face * 0.68, y + 0.56 - yawn * 0.05, 0.08, 0.04 + yawn * 0.07, yawn ? '#5a2a2a' : '#8a8478', { edge: false }); }
        g.rect(x + face * 0.42 - 0.3, y + 0.38, 0.6, 0.12, RED, { mat: 'cloth' }); g.line([[x + face * 0.2, y + 0.42], [x + face * 0.05, y + 0.12]], 0.1, RED, { mat: 'cloth' });
        A.wreath(g, x + face * 0.42, y + 0.32, 0.22, L.rng(7), far);
        A.snowCap(g, x - face * 0.6 - 0.2, y + 0.58, 0.9, 0.08);
        g.ctx.restore();
    }
    function kiosk(g, s) {
        const w = s.w, x0 = 0.25, x1 = w - 0.25, bw = x1 - x0, r = L.rng(s.seed || 1);
        g.rect(x0, 0, bw, 2.5, s.col, { mat: 'wood' });
        g.poly([[x0 - 0.25, 2.5], [x1 + 0.25, 2.5], [w / 2, 3.55]], '#3d4350', { mat: 'roof' });
        g.poly([[x0 - 0.3, 2.6], [w / 2, 3.72], [x1 + 0.3, 2.6], [x1 - 0.2, 2.75], [w / 2, 3.4], [x0 + 0.2, 2.75]], SNOW, { mat: 'snow' });
        g.rect(x0 + 0.2, 1.05, bw - 0.4, 1.05, LIT, { emit: true });
        // The seller, warm in the hatch.
        g.rect(w / 2 - 0.3, 1.05, 0.6, 0.45, '#2a3350', { emit: true, edge: false }); g.dot(w / 2, 1.68, 0.17, '#e8b890', { emit: true, edge: false }); g.ell(w / 2, 1.82, 0.2, 0.09, '#b3261e', { emit: true, edge: false }); g.dot(w / 2 - 0.05, 1.92, 0.06, '#f1ead6', { emit: true, edge: false });
        g.rect(x0 + 0.05, 0.95, bw - 0.1, 0.14, '#e9dcb0', {});
        for (let i = 0; i < 6; i++) g.poly([[x0 + i * bw / 6, 2.25], [x0 + (i + 1) * bw / 6, 2.25], [x0 + (i + 1) * bw / 6, 2.0], [x0 + (i + 0.5) * bw / 6, 1.9], [x0 + i * bw / 6, 2.0]], i % 2 ? '#f1ead6' : RED, { mat: 'cloth' });
        g.rect(x0, 2.25, bw, 0.25, '#e9dcb0', {}); g.text(s.sells, w / 2, 2.31, 0.16, '#5a1f1f', { maxW: bw - 0.15 });
        A.goods(g, 'bun', w / 2 + 0.55, 1.1, 0.7, r);
        // The brazier at its side.
        g.rect(x1 - 0.05, 0.05, 0.5, 0.65, IRON, {}); g.rect(x1 - 0.02, 0.62, 0.44, 0.14, '#ff7a2a', { emit: true, edge: false }); g.glow(x1 + 0.2, 0.75, 1.4, '#ff8a3a', 0.85);
        if (g.rec) g.rec.smokes.push([x1 + 0.2, 0.95, 2]);
        A.wreath(g, w / 2, 2.98, 0.22, r, g.far);
        g.pool(w / 2, 1.2, 2.4, 0.8, '#ffb868');
        A.drift(g, s, w);
    }

    // ---- The places ---------------------------------------------------------------------
    function canal(g, s) {
        const r = L.rng(s.seed || 1), w = s.w, V = s.vp, far = g.far;
        const at = (side, d, y) => { const x0 = side < 0 ? 0 : w, x1 = V.x + side * 1.2; return [lerp(x0, x1, d), lerp(y, V.y + (y - 0.4) * 0.18, d)]; };
        // The sky between the warehouses is the street's; what we see is the cut going away.
        g.poly([[-0.1, 0.3], [w + 0.1, 0.3], [V.x + 1.8, V.y - 0.2], [V.x - 1.8, V.y - 0.2]], '#dfe6f6', { mat: 'snow', grad: 0.1 });
        g.poly([[2.2, 0.3], [w - 2.2, 0.3], [V.x + 0.9, V.y - 0.15], [V.x - 0.9, V.y - 0.15]], '#8fb0d8', { mat: 'ice', grad: 0.2 });
        for (let i = 0; i < 7; i++) { const d = r() * 0.8, x = lerp(w * 0.3, V.x, d) + (r() - 0.5) * (1 - d) * w * 0.3, y = lerp(1, V.y - 0.3, d); g.line([[x, y], [x + (1 - d) * 1.2, y + 0.05]], 0.03, '#dfeaff', { edge: false, a: 0.6 }); }
        // The warehouses either side, going away.
        for (const side of [-1, 1]) {
            const a = at(side, 0, 0.4), b = at(side, 0, 11), c = at(side, 0.92, 11), d = at(side, 0.92, 0.4);
            g.poly([a, b, c, d], side < 0 ? '#74402f' : '#6a4a3c', { mat: 'wall', l: side < 0 ? 0.9 : 0.8 });
            g.poly([b, [b[0], b[1] + 0.6], [c[0], c[1] + 0.2], c], '#4a5262', { mat: 'roof' });
            g.poly([[b[0], b[1] + 0.6], [b[0], b[1] + 0.9], [c[0], c[1] + 0.32], [c[0], c[1] + 0.2]], SNOW, { mat: 'snow', edge: false });
            for (let row = 0; row < 3; row++) for (let k = 0; k < 6; k++) {
                const d0 = 0.06 + k * 0.14, d1 = d0 + 0.06, y0 = 2.2 + row * 2.8, y1 = y0 + 1.5, lit = r.chance(0.45);
                const p = [at(side, d0, y0), at(side, d1, y0), at(side, d1, y1), at(side, d0, y1)];
                g.poly(p, lit ? LIT : '#141a2c', lit ? { emit: true, edge: false } : { edge: false });
                if (lit && !far) g.glow((p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2, 0.9 * (1 - d0), '#ffc070', 0.5);
            }
            // The towpath's railing and its lamps.
            const t0 = at(side, 0, 1.0), t1 = at(side, 0.92, 1.0);
            g.line([[t0[0] - side * 0.4, t0[1]], [t1[0], t1[1]]], 0.05, IRON, { edge: false });
            for (const dd of [0.3, 0.7]) { const [lx, ly] = at(side, dd, 1.0), k = 1 - dd * 0.85; g.line([[lx, ly], [lx, ly + 2.2 * k]], 0.06 * k, IRON, { edge: false }); g.dot(lx, ly + 2.3 * k, 0.12 * k, HOT, { emit: true, edge: false }); g.glow(lx, ly + 2.3 * k, 1.4 * k, '#ffc070', 0.7); }
        }
        // A far bridge at the vanishing point, lit.
        g.poly([[V.x - 2.4, V.y - 0.2], [V.x + 2.4, V.y - 0.2], [V.x + 2.4, V.y + 0.9], [V.x - 2.4, V.y + 0.9]], '#8d8a84', { mat: 'stone' });
        g.poly([[V.x + 1, V.y - 0.2], ...arc(V.x, V.y - 0.2, 1, 0.75, 0, Math.PI, 8), [V.x - 1, V.y - 0.2]], '#3a4a6a', { edge: false });
        for (let i = 0; i <= 6; i++) A.bulb(g, V.x - 2.2 + i * 0.73, V.y + 0.95, ['#ffd890', '#ff4a3a', '#3ad06a'][i % 3], 0.07);
        // Narrowboats frozen in, their stovepipes going.
        for (const B of s.boats) {
            const [bx, by] = at(B.side, B.d, 0.6), k = 1 - B.d * 0.85, len = 4.2 * k, x0 = bx - B.side * 0.6 * k - (B.side > 0 ? len : 0);
            g.poly([[x0, by], [x0 + len, by], [x0 + len + 0.3 * k, by + 0.55 * k], [x0 - 0.2 * k, by + 0.55 * k]], B.side < 0 ? '#1f4a38' : '#6e1f1f', { mat: 'wood' });
            g.rect(x0 + len * 0.2, by + 0.55 * k, len * 0.6, 0.55 * k, '#e0c060', { mat: 'wood', l: 0.85 });
            for (let i = 0; i < 3; i++) g.rect(x0 + len * (0.25 + i * 0.18), by + 0.7 * k, len * 0.1, 0.25 * k, LIT, { emit: true, edge: false });
            A.snowCap(g, x0 + len * 0.2, by + 1.1 * k, len * 0.6, 0.12 * k);
            const px = x0 + len * 0.7; g.rect(px - 0.06 * k, by + 1.1 * k, 0.12 * k, 0.55 * k, IRON, {});
            if (g.rec) g.rec.smokes.push([px, by + 1.75 * k, 2]);
            if (!far) A.string(g, x0 + len * 0.15, by + 1.18 * k, x0 + len * 0.85, by + 1.18 * k, 0.12 * k, 'classic');
        }
        // The street's own bridge: a humped parapet across the front, lamps at its ends.
        const top = x => 1.25 + 0.38 * Math.sin(clamp(x / w) * Math.PI);
        const par = [[-0.05, -0.05]]; for (let i = 0; i <= 16; i++) par.push([w * i / 16, top(w * i / 16)]); par.push([w + 0.05, -0.05]);
        g.poly(par, '#9a968c', { mat: 'stone', grad: 0.12 });
        if (!far) for (let x = 0.4; x < w - 0.3; x += 0.9) g.rect(x, 0.2, 0.75, Math.max(0.3, top(x) - 0.45), '#9a968c', { l: 0.9 + 0.12 * Math.sin(x * 3), edge: false, wob: 0.02 });
        const cap = []; for (let i = 0; i <= 16; i++) cap.push([w * i / 16, top(w * i / 16) + 0.12]);
        g.line(cap, 0.24, '#b8b2a4', { mat: 'stone' });
        g.line(cap.map(([x, y]) => [x, y + 0.14]), 0.16, SNOW, { mat: 'snow', edge: false });
        A.garland(g, 0.6, top(0.6) + 0.1, w / 2, top(w / 2) + 0.1, 0.4, far); A.garland(g, w / 2, top(w / 2) + 0.1, w - 0.6, top(w - 0.6) + 0.1, 0.4, far);
        for (const lx of [0.6, w - 0.6]) A.lampPost(g, lx, top(lx) + 0.2, 0.9, true);
        lamps(g, s);
    }
    function market(g, s) {
        const r = L.rng(s.seed || 1), w = s.w, far = g.far, n = s.bays, roof = 6.4;
        g.rect(0, 0, w, roof + 1, '#2a2430', { edge: false, a: 0.9 });                  // the dark of the shed, behind the stalls
        g.rect(0, 0, w, 0.25, '#8d8a84', { mat: 'stone' });
        // Glass arches, one a bay, lit from under.
        for (let i = 0; i < n; i++) {
            const x0 = w * i / n, x1 = w * (i + 1) / n, cx = (x0 + x1) / 2, rad = (x1 - x0) / 2;
            g.poly(arc(cx, roof, rad, rad * 0.8, 0, Math.PI, 12), '#ffe6b0', { emit: true, a: 0.55 });
            if (!far) for (let k = 1; k < 5; k++) { const a = k / 5 * Math.PI; g.line([[cx, roof], [cx + Math.cos(a) * rad, roof + Math.sin(a) * rad * 0.8]], 0.05, IRON, { edge: false, wob: 0 }); }
            g.line(arc(cx, roof, rad, rad * 0.8, 0, Math.PI, 12), 0.12, IRON, { edge: false });
            g.poly([...arc(cx, roof + 0.05, rad + 0.05, rad * 0.8 + 0.18, Math.PI * 0.18, Math.PI * 0.82, 8), ...arc(cx, roof, rad * 0.8, rad * 0.62, Math.PI * 0.82, Math.PI * 0.18, 8)], SNOW, { mat: 'snow' });
        }
        for (let i = 0; i <= n; i++) { const x = clamp(w * i / n, 0.12, w - 0.12); g.rect(x - 0.12, 0, 0.24, roof, IRON, { mat: 'metal' }); g.rect(x - 0.22, roof - 0.2, 0.44, 0.25, IRON, {}); }
        g.rect(-0.1, roof - 0.05, w + 0.2, 0.3, '#3a3a44', { mat: 'metal' });
        g.rect(w / 2 - 3.6, roof + 0.45, 7.2, 0.9, '#22335a', { mat: 'wood' }); g.text(s.name, w / 2, roof + 0.62, 0.5, GOLD, { maxW: 6.8, emit: true });
        // The stalls, each its own goods, and lanterns hung from the beam.
        for (const st of s.stalls) {
            A.stall(g, { ...st, kind: 'market' }, r);
            const sx = st.x, gx = k => sx - 0.66 + k * 0.66;
            if (st.kind === 'geese') for (let k = 0; k < 3; k++) A.goods(g, 'goose', gx(k), 1.7, 0.9, r);
            else if (st.kind === 'holly') for (let k = 0; k < 3; k++) A.wreath(g, gx(k), 1.9, 0.26, r, far);
            else for (let k = 0; k < 3; k++) A.goods(g, { oranges: 'oranges', toys: ['teddy', 'drum', 'horse'][k], sweets: 'jar', lanterns: 'lantern', puddings: 'pudding' }[st.kind] || 'bun', gx(k), 1.08, 0.9, r);
            A.lantern(g, sx, 4.6, 0.9, true);
        }
        A.garland(g, 0.2, roof - 0.1, w / 2, roof - 0.1, 0.5, far); A.garland(g, w / 2, roof - 0.1, w - 0.2, roof - 0.1, 0.5, far);
        lamps(g, s);
        A.drift(g, s, w);
    }
    function almshouses(g, s, mode) {
        const r = L.rng(s.seed || 1), w = s.w, far = g.far, T = s.wall.trim;
        // The range at the back: a gable with a bell-cote and the founder's plaque.
        const cx = w / 2;
        A.wallFace(g, cx - 3.2, 0, 6.4, 5.4, s.wall, r, far);
        g.poly([[cx - 3.5, 5.4], [cx + 3.5, 5.4], [cx, 8.5]], '#4a5262', { mat: 'roof' }); g.poly([[cx - 3.6, 5.55], [cx, 8.7], [cx + 3.6, 5.55], [cx + 2.8, 5.8], [cx, 8.2], [cx - 2.8, 5.8]], SNOW, { mat: 'snow' });
        g.rect(cx - 0.35, 8.3, 0.7, 1.0, T, {}); g.poly([[cx - 0.5, 9.3], [cx + 0.5, 9.3], [cx, 9.9]], '#4a5262', {}); g.dot(cx, 8.7, 0.16, BRASS, { edge: false });
        g.rect(cx - 2.4, 5.75, 4.8, 0.75, '#e9e2d0', {}); g.text(s.name, cx, 5.9, 0.24, '#2a2420', { maxW: 4.5 });
        g.rect(cx - 0.7, 0, 1.4, 2.4, '#1f5a3a', { mat: 'wood' }); A.wreath(g, cx, 1.7, 0.3, r, far);
        // Little homes either side of the courtyard.
        for (const hm of s.homes) {
            A.wallFace(g, hm.x, 0, hm.w, 3.2, s.wall, r, far);
            g.poly([[hm.x - 0.2, 3.2], [hm.x + hm.w + 0.2, 3.2], [hm.x + hm.w - 0.2, 4.5], [hm.x + 0.2, 4.5]], '#4a5262', { mat: 'roof' });
            g.poly([[hm.x + 0.1, 4.62], [hm.x + hm.w - 0.1, 4.62], [hm.x + hm.w + 0.1, 3.7], [hm.x - 0.1, 3.7]], SNOW, { mat: 'snow' });
            g.rect(hm.x + 0.15, 0, 0.8, 2.0, r.pick(['#9a1f1f', '#1f3f6a', '#1f5a3a']), { mat: 'wood' }); g.rect(hm.x + 0.1, 2.0, 0.9, 0.12, T, {});
            A.wreath(g, hm.x + 0.55, 1.45, 0.2, r, far);
            A.lantern(g, hm.x + 1.15, 2.1, 0.7, true);
        }
        for (const c of s.chimneys) A.chimney(g, c, s, far);
        panes(g, s, mode);
        // The courtyard: a pump, and the tree they share.
        const P = s.pump;
        g.rect(P.x - 0.12, 0, 0.24, 1.3, '#1f4a38', { mat: 'metal' }); g.line([[P.x, 1.2], [P.x + 0.5, 1.45]], 0.06, '#1f4a38', { edge: false }); g.line([[P.x - 0.12, 0.9], [P.x - 0.4, 0.75]], 0.07, '#1f4a38', { edge: false }); A.icicles(g, P.x - 0.5, 0.75, 0.25, r);
        g.rect(s.tree.x - 0.5, 0, 1, 0.4, '#6a3a26', { mat: 'wood' });
        A.fir(g, s.tree.x, 0.35, s.tree.h, { bulbs: s.tree.bulbs, star: true, seed: s.seed, cut: true });
        A.presents(g, s.tree.x, 0.05, 5, r, 0.7);
        lamps(g, s);
        A.drift(g, s, w);
    }
    function observatory(g, s, mode) {
        const r = L.rng(s.seed || 1), w = s.w, far = g.far, T = s.tower, D = s.dome, lit = mode !== 'dark', Tr = s.wall.trim;
        A.wallFace(g, T.x, 0, T.w, T.h, s.wall, r, far);
        for (const y of [4.2, 8.2]) g.rect(T.x - 0.1, y, T.w + 0.2, 0.18, Tr, { edge: false });
        // The balcony, the dome, its slot (the telescope is the cast's: it turns).
        g.rect(T.x - 0.5, T.h - 0.15, T.w + 1, 0.25, Tr, {});
        if (!far) for (let x = T.x - 0.4; x <= T.x + T.w + 0.4; x += 0.3) g.line([[x, T.h + 0.1], [x, T.h + 0.75]], 0.04, IRON, { edge: false, wob: 0 });
        g.line([[T.x - 0.5, T.h + 0.75], [T.x + T.w + 0.5, T.h + 0.75]], 0.06, IRON, { edge: false });
        g.poly([[D.x - D.r, D.y], ...arc(D.x, D.y, D.r, D.r, Math.PI, 0, 18), [D.x + D.r, D.y]], COPPER, { mat: 'roof', grad: 0.2 });
        if (!far) for (const k of [-0.6, -0.3, 0.3, 0.6]) g.line(arc(D.x, D.y, Math.abs(k) * D.r, D.r, k < 0 ? Math.PI : 0, Math.PI / 2, 6), 0.05, '#3a6a5a', { edge: false });
        g.poly([[D.x - 0.4, D.y + 0.2], [D.x + 0.4, D.y + 0.2], [D.x + 0.3, D.y + D.r - 0.05], [D.x - 0.3, D.y + D.r - 0.05]], '#141a2c', { edge: false });
        g.poly([...arc(D.x, D.y + 0.05, D.r + 0.08, D.r + 0.1, Math.PI * 0.22, Math.PI * 0.43, 6), ...arc(D.x, D.y, D.r * 0.82, D.r * 0.9, Math.PI * 0.43, Math.PI * 0.22, 6)], SNOW, { mat: 'snow' });
        g.poly([...arc(D.x, D.y + 0.05, D.r + 0.08, D.r + 0.1, Math.PI * 0.57, Math.PI * 0.78, 6), ...arc(D.x, D.y, D.r * 0.82, D.r * 0.9, Math.PI * 0.78, Math.PI * 0.57, 6)], SNOW, { mat: 'snow' });
        const c = s.clock;
        g.dot(c.x, c.y, c.r + 0.15, Tr, {}); g.dot(c.x, c.y, c.r, lit ? '#fff2c8' : '#c9c2b0', lit ? { emit: true } : {});
        if (!far) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.dot(c.x + Math.cos(a) * c.r * 0.82, c.y + Math.sin(a) * c.r * 0.82, 0.05, '#2a2420', { edge: false, emit: lit }); }
        panes(g, s, mode);
        A.door(g, s.door, s, r, far, lit);
        g.rect(T.x + 0.2, 3.3, T.w - 0.4, 0.55, '#22335a', {}); g.text(s.name, D.x, 3.42, 0.24, GOLD, { maxW: T.w - 0.6, emit: true });
        // A string of bulbs round the balcony, and a star on the dome.
        A.string(g, T.x - 0.5, T.h + 0.72, T.x + T.w + 0.5, T.h + 0.72, 0.15, 'ice', far);
        A.star(g, D.x, D.y + D.r + 0.5, 0.3);
        if (!far) { A.fir(g, T.x - 1.4, 0.05, 3.2, { seed: s.seed, bulbs: 'ice' }); A.fir(g, T.x + T.w + 1.3, 0.05, 2.6, { seed: s.seed + 1 }); A.drift(g, s, w); }
        lamps(g, s);
    }
    function abbey(g, s) {
        const r = L.rng(s.seed || 1), w = s.w, far = g.far, Ar = s.arch, col = s.wall.col;
        // Broken walls either side, ivy on them.
        for (const side of [-1, 1]) {
            const x0 = side < 0 ? 0.2 : Ar.x + Ar.w / 2 + 0.3, x1 = side < 0 ? Ar.x - Ar.w / 2 - 0.3 : w - 0.2, pts = [[x0, 0]];
            for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([lerp(x0, x1, t), (side < 0 ? lerp(1.6, 5.2, t) : lerp(5.2, 1.4, t)) + (r() - 0.5) * 0.9]); }
            pts.push([x1, 0]);
            g.poly(pts, col, { mat: 'stone', l: 0.92 });
            if (!far) { for (let i = 0; i < 14; i++) g.dot(lerp(x0, x1, r()), 0.4 + r() * 2.6, 0.2 + r() * 0.15, r.chance(0.5) ? '#1f4d36' : '#2a5a3a', { edge: false, mat: 'leaf' }); for (let i = 1; i < 7; i++) A.snowCap(g, pts[i][0] - 0.2, pts[i][1], (x1 - x0) / 7, 0.12); }
        }
        // The great arch, open to the sky: two piers, a ring of stone to a point, tracery with candles in it.
        const X = Ar.x - Ar.w / 2, pier = 0.95, ring = gothic(X + pier / 2, 0, Ar.w - pier, Ar.h - pier / 2), ys = Ar.h - pier / 2 - (Ar.w - pier) * Math.sqrt(3) / 2;
        g.line(ring.slice(1, -1), pier, col, { mat: 'stone' });
        for (const px of [X, X + Ar.w - pier]) g.rect(px, 0, pier, ys + 0.2, col, { mat: 'stone', grad: 0.15 });
        const ty = ys + 0.9, tx = Ar.x, iw = Ar.w - pier * 2;
        g.line(gothic(X + pier + 0.2, ty - 1.4, iw - 0.4, Ar.h - ty + 0.4).slice(1, -1), 0.14, col, { edge: false });
        for (const [dx, dy, rr] of [[0, 1.3, 0.7], [-0.9, 0.15, 0.5], [0.9, 0.15, 0.5]]) { g.line(arc(tx + dx, ty + dy, rr, rr, 0, TAU, 14), 0.14, col, {}); A.flame(g, tx + dx, ty + dy - rr * 0.35, 0.13); }
        g.line([[tx, ty - 0.5], [tx, ty - 1.4]], 0.16, col, {});
        g.rect(X + pier, ty - 1.5, iw, 0.16, col, {});
        g.poly([...gothic(X - 0.08, 0, Ar.w + 0.16, Ar.h + 0.18).slice(5, 18), ...gothic(X + 0.22, 0, Ar.w - 0.44, Ar.h - 0.32).slice(5, 18).reverse()], SNOW, { mat: 'snow', edge: false });
        for (const px of [X, X + Ar.w - pier]) A.snowCap(g, px, ys + 0.2, pier, 0.12);
        if (!far) for (let i = 0; i < 18; i++) { const side = i % 2 ? 1 : -1; g.dot(Ar.x + side * (Ar.w / 2 - 0.3 - r() * 0.4), 0.5 + r() * (ys - 0.5), 0.18 + r() * 0.12, r.chance(0.5) ? '#1f4d36' : '#2a5a3a', { edge: false, mat: 'leaf' }); }
        A.lantern(g, Ar.x, ty - 3.2, 1, true);
        g.line([[Ar.x, ty - 2.86], [Ar.x, ty - 1.5]], 0.03, IRON, { edge: false });
        // The churchyard: stones under snow, a lantern on one, holly on another.
        for (const st of s.stones) {
            if (st.kind === 'cross') { g.rect(st.x - 0.08, 0, 0.16, st.h, STONE, { mat: 'stone' }); g.rect(st.x - 0.28, st.h * 0.62, 0.56, 0.14, STONE, {}); }
            else if (st.kind === 'round') g.poly([[st.x - 0.3, 0], [st.x + 0.3, 0], [st.x + 0.3, st.h - 0.3], ...arc(st.x, st.h - 0.3, 0.3, 0.3, 0, Math.PI, 6), [st.x - 0.3, st.h - 0.3]], STONE, { mat: 'stone' });
            else g.rect(st.x - 0.32, 0, 0.64, st.h, STONE, { mat: 'stone' });
            A.snowCap(g, st.x - 0.32, st.h - 0.04, 0.64, 0.1);
            if (r.chance(0.35)) A.flame(g, st.x + 0.4, 0.15, 0.07);
            if (r.chance(0.3)) { g.dot(st.x, st.h * 0.5, 0.1, HOLLY, { edge: false }); g.dot(st.x + 0.08, st.h * 0.5, 0.04, RED, { edge: false }); }
        }
        g.pool(Ar.x, 2, 5, 0.6, '#ffc070');
        A.drift(g, s, w);
    }
    // Behind the roofs.
    function gasometer(g, s) {
        const w = s.w, H = 12, n = 7;
        g.rect(0.8, 0, w - 1.6, H * 0.7, '#6a7078', { mat: 'metal', grad: 0.25 });
        g.ell(w / 2, H * 0.7, (w - 1.6) / 2, 0.5, '#7a8088', { mat: 'metal' }); g.ell(w / 2, H * 0.7 + 0.1, (w - 1.6) / 2, 0.4, SNOW, { mat: 'snow', edge: false });
        for (let i = 0; i < n; i++) g.rect(w * i / (n - 1) - 0.2 + (i === 0 ? 0.2 : i === n - 1 ? -0.2 : 0), 0, 0.4, H, '#3a3e48', { mat: 'metal' });
        const cols = L.BULBS[s.bulbs] || L.BULBS.classic;
        for (let k = 1; k <= s.rings; k++) { const y = H * k / s.rings; g.rect(0, y - 0.15, w, 0.3, '#3a3e48', {}); for (let i = 0; i <= 22; i++) A.bulb(g, w * i / 22, y + 0.25, cols[i % cols.length], 0.14); }
        A.snowCap(g, 0, H + 0.15, w, 0.25);
    }
    function wheel(g, s) {
        const w = s.w, cx = w / 2, cy = 8.5, R = s.R, cols = L.BULBS[s.bulbs] || L.BULBS.classic;
        for (const sd of [-1, 1]) g.line([[cx + sd * 3.6, 0], [cx, cy], [cx + sd * 1.6, 0]], 0.35, '#3a3e48', {});
        const rim = arc(cx, cy, R, R, 0, TAU, 40);
        for (let i = 0; i < s.spokes; i++) { const a = i / s.spokes * TAU; g.line([[cx, cy], [cx + Math.cos(a) * R, cy + Math.sin(a) * R]], 0.12, '#4a4e58', { edge: false }); }
        g.line(rim, 0.3, '#4a4e58', {});
        for (let i = 0; i < 40; i++) A.bulb(g, rim[i][0], rim[i][1], cols[i % cols.length], 0.16);
        for (let i = 0; i < s.spokes; i++) { const a = i / s.spokes * TAU + 0.13, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R; g.rect(x - 0.45, y - 1.1, 0.9, 0.8, ['#b3261e', '#1f6a3a', '#22438a', '#c89a1f'][i % 4], {}); g.rect(x - 0.3, y - 0.95, 0.6, 0.35, LIT, { emit: true, edge: false }); g.line([[x, y], [x, y - 0.3]], 0.05, '#3a3e48', { edge: false }); }
        g.dot(cx, cy, 0.5, '#3a3e48', {}); A.star(g, cx, cy, 0.5);
        g.rect(cx - 2.2, 0, 4.4, 1.6, '#6e1f1f', { mat: 'wood' }); g.rect(cx - 1.6, 0.4, 3.2, 0.8, LIT, { emit: true });
    }
    function viaduct(g, s) {
        const w = s.w, n = s.arches, deck = 8;
        const pts = [[0, 0]];
        for (let i = 0; i < n; i++) { const x0 = w * i / n, x1 = w * (i + 1) / n, p = 0.9; pts.push([x0 + p, 0], ...arc((x0 + x1) / 2, 5.5, (x1 - x0) / 2 - p, 1.6, Math.PI, 0, 8), [x1 - p, 0]); }
        pts.push([w, 0], [w, deck + 1.2], [0, deck + 1.2]);
        g.poly(pts, '#7a4a3a', { mat: 'wall' });
        g.rect(-0.1, deck + 1.1, w + 0.2, 0.3, '#5a3a30', {}); A.snowCap(g, -0.1, deck + 1.4, w + 0.2, 0.2);
        if (s.train == null) return;
        const x0 = w * s.train, y = deck + 1.4;
        for (let i = 0; i < 4; i++) { const cx = x0 + 3.4 + i * 3.2; if (cx + 2.9 > w) break; g.rect(cx, y + 0.3, 2.9, 1.3, ['#6e1f1f', '#1f4a38'][i % 2], {}); for (let k = 0; k < 4; k++) g.rect(cx + 0.25 + k * 0.65, y + 0.75, 0.4, 0.45, LIT, { emit: true, edge: false }); g.glow(cx + 1.45, y + 1, 1.8, '#ffc070', 0.5); }
        g.rect(x0, y + 0.3, 3, 1.1, DARK, {}); g.rect(x0 + 1.9, y + 0.3, 1.1, 1.6, DARK, {}); g.rect(x0 + 0.4, y + 1.4, 0.35, 0.6, DARK, {}); g.dot(x0 - 0.05, y + 0.85, 0.18, HOT, { emit: true }); g.glow(x0 - 0.2, y + 0.85, 2.2, '#ffe0a0', 0.8);
        if (g.rec) g.rec.smokes.push([x0 + 0.58, y + 2.2, 1]);
    }
    Object.assign(A.LOTS, { musichall, station, firestation, icehouse, orphanage, library, kiosk, canal, market, almshouses, observatory, abbey, gasometer, wheel, viaduct });

    // ---- What a shop of its sort hangs outside ------------------------------------------
    const sign = (draw, col) => (g, b, r) => bracketSign(g, b, (x, y) => draw(g, x, y, r), col);
    Object.assign(A.EXTRA, {
        pawn: (g, b) => { const d = b.door, x = d.x + d.w + 0.55, y = d.h + 1.0; g.line([[x - 0.45, y + 0.9], [x + 0.5, y + 0.9]], 0.06, IRON, { edge: false }); for (const [dx, dy] of [[-0.25, 0.2], [0.25, 0.2], [0, -0.22]]) { g.line([[x + dx, y + 0.9], [x + dx, y + dy + 0.2]], 0.02, IRON, { edge: false }); g.dot(x + dx, y + dy, 0.2, '#e0b040', { l: 1.1 }); } },
        secondhand: (g, b, r) => { const x = b.door.x < b.w / 2 ? b.w - 2.4 : 0.5; g.rect(x, 0.6, 1.9, 0.12, WOOD, { mat: 'wood' }); for (const lx of [0.1, 1.7]) g.line([[x + lx, 0.6], [x + lx + 0.1, 0.05]], 0.06, WOOD, { edge: false }); books(g, x + 0.05, 0.72, 1.8, 0.32, r); g.rect(x + 0.2, 1.08, 0.6, 0.32, '#efe0b8', {}); g.text('1d', x + 0.5, 1.15, 0.16, RED, { maxW: 0.5 }); A.snowCap(g, x, 1.04, 1.9, 0.06); },
        maps: sign((g, x, y) => { g.dot(x, y, 0.22, '#3a7a9a', {}); g.ell(x - 0.05, y + 0.05, 0.1, 0.07, '#6a9a4a', { edge: false }); g.line([[x - 0.26, y - 0.18], [x + 0.26, y + 0.18]], 0.03, BRASS, { edge: false }); }),
        umbrellas: (g, b) => { const x = b.door.x < b.w / 2 ? b.w - 0.5 : 0.5, y = b.floors[1].y + 0.8, cols = [RED, CREAM]; g.line([[x, y], [x, y + 1.0]], 0.05, IRON, { edge: false }); for (let i = 0; i < 6; i++) { const a0 = Math.PI + i / 6 * Math.PI, a1 = Math.PI + (i + 1) / 6 * Math.PI; g.poly([[x, y + 1.0], [x - Math.cos(a0) * 0.75, y + 1.0 - Math.sin(a0) * 0.45], [x - Math.cos(a1) * 0.75, y + 1.0 - Math.sin(a1) * 0.45]], cols[i % 2], { mat: 'cloth' }); } A.snowCap(g, x - 0.5, y + 1.38, 1.0, 0.08); },
        birds: (g, b, r) => { const d = b.door, x = d.x + d.w + 0.45, y = d.h + 0.2; A.goods(g, 'cage', x, y - 0.7, 1.4, r); },
        childrens: sign((g, x, y) => { g.poly([[x - 0.24, y - 0.12], [x, y - 0.08], [x, y + 0.16], [x - 0.24, y + 0.14]], '#f6f0e0', {}); g.poly([[x + 0.24, y - 0.12], [x, y - 0.08], [x, y + 0.16], [x + 0.24, y + 0.14]], '#f6f0e0', {}); A.star(g, x, y + 0.24, 0.08); g.dot(x - 0.12, y + 0.02, 0.05, '#2a8ad0', { edge: false }); g.dot(x + 0.12, y + 0.02, 0.05, '#d83a2a', { edge: false }); }, '#22438a'),
        antiquarian: sign((g, x, y) => { g.rect(x - 0.18, y - 0.16, 0.36, 0.26, '#5a2a1c', {}); g.line([[x - 0.05, y - 0.05], [x + 0.2, y + 0.24]], 0.04, '#f6f0e0', { edge: false }); }, '#2a3a2a'),
        tales: (g, b, r) => { bracketSign(g, b, (x, y) => { g.dot(x, y + 0.04, 0.17, '#f4f1e0', {}); g.dot(x + 0.08, y + 0.08, 0.15, '#e9dcb0', { edge: false }); }, '#1c1a24'); const d = b.door, side = d.x + d.w / 2 < b.w / 2 ? 1 : -1, x = (side > 0 ? b.w - 0.2 : 0.2) + side * 0.7, y = b.floors[1].y + 1.6; A.goods(g, 'raven', x, y, 0.8, r); },
        bookcat: sign((g, x, y) => { g.ell(x - 0.02, y - 0.06, 0.18, 0.09, '#d8842a', {}); g.dot(x + 0.15, y, 0.08, '#d8842a', {}); g.poly([[x + 0.1, y + 0.05], [x + 0.12, y + 0.14], [x + 0.17, y + 0.06]], '#d8842a', { wob: 0 }); g.text('z', x - 0.12, y + 0.06, 0.14, '#22438a', {}); }, '#1f5560'),
        lanterns: (g, b, r) => { const y = b.shop.fasciaY - 0.15; for (let i = 0; i < 5; i++) A.goods(g, 'lantern', 0.6 + (b.w - 1.2) * i / 4, y - 0.68, 1.1, r); },
        glass: sign((g, x, y, r) => { g.line([[x, y + 0.26], [x, y + 0.12]], 0.02, GOLD, { edge: false }); g.dot(x, y - 0.02, 0.15, '#d83a2a', { l: 1.15 }); g.dot(x - 0.05, y + 0.03, 0.04, '#ffffff', { edge: false, a: 0.7 }); }),
        puppets: sign((g, x, y) => { g.poly([[x - 0.22, y + 0.12], [x + 0.22, y + 0.12], [x + 0.14, y - 0.18], [x - 0.14, y - 0.18]], '#f0c8a0', {}); g.poly([[x - 0.24, y + 0.12], [x, y + 0.3], [x + 0.24, y + 0.12], [x + 0.3, y + 0.26], [x - 0.3, y + 0.26]], RED, {}); g.dot(x, y - 0.08, 0.04, RED, { edge: false }); }, '#6e1f1f'),
        fish: sign((g, x, y) => { g.ell(x, y, 0.2, 0.08, '#a8b4c8', {}); g.poly([[x + 0.18, y], [x + 0.28, y + 0.08], [x + 0.28, y - 0.08]], '#a8b4c8', {}); g.dot(x - 0.12, y + 0.02, 0.02, DARK, { edge: false }); }, '#22335a'),
        cheese: sign((g, x, y) => { g.poly([[x - 0.2, y - 0.12], [x + 0.22, y - 0.12], [x + 0.22, y + 0.14]], '#f0d070', {}); g.dot(x + 0.08, y - 0.04, 0.03, '#c8a03a', { edge: false }); }, '#6a4a2a'),
        poetry: sign((g, x, y) => A.goods(g, 'quill', x - 0.05, y - 0.22, 0.75, L.rng(3)), '#3a2a5a'),
        stationer: sign((g, x, y) => A.goods(g, 'inkpot', x, y - 0.18, 0.9, L.rng(3)), '#22335a'),
    });

    // ---- What moves --------------------------------------------------------------------
    // Where a shop's window shows its n-th goods, lower row and upper: the same sums as HumbugArt.shopWindow's.
    const slots = w => { const n = Math.max(3, Math.round(w.w / 0.62)), out = []; for (let i = 0; i < n; i++) out.push([w.x + w.w * (i + 0.5) / n, w.y + 0.1, 0.9]); for (let i = 0; i < n - 1; i++) out.push([w.x + w.w * (i + 1) / n, w.y + w.h * 0.5 + 0.06, 0.8]); return out; };
    const shopWins = (s, it) => s.windows.map((w, i) => [w, i]).filter(([w, i]) => w.kind === 'shop' && it.fade[i] > 0.5);
    const E = { emit: true, edge: false };
    const LIVE = {
        musichall(g, s, it, t) {
            // The canopy's bulbs chase; faster after a tap. The doors open on the light inside.
            const C = s.canopy, fast = it.open > t ? 3 : 1;
            for (let x = C.x0, i = 0; x <= C.x1 + 1e-6; x += 0.42, i++) if ((i + Math.floor(t * 6 * fast)) % 3 === 0) { g.dot(x, C.y - 0.04, 0.09, '#fff6d0', E); g.glow(x, C.y - 0.04, 0.5, '#ffe090', 0.6); }
            if (it.open > t) for (const d of s.doors) { g.rect(d.x + 0.04, 0, d.w * 0.86, d.h - 0.04, '#ffd27a', E); g.rect(d.x + d.w * 0.82, 0, d.w * 0.22, d.h, '#5a1f1f', { l: 0.8 }); g.glow(d.x + d.w / 2, 1, 2.2, '#ffc070', 0.8); }
        },
        station(g, s, it, t) { if (it.toot > t) { const k = 1 - (it.toot - t) / 2.5; for (let i = 0; i < 4; i++) g.glow(s.w * 0.72 + i * 0.9 + k * 1.5, s.h + 5 + k * 3 + i * 0.4, 1 + k * 2.5, '#ffffff', 0.55 * (1 - k)); } },
        firestation(g, s, it, t) {
            const bx = s.bell.x, h = s.h, sw = Math.sin(t * 6) * (it.ring || 0) * 0.5;
            g.ctx.save(); g.ctx.translate(bx, h + 1.45); g.ctx.rotate(sw); g.poly([[-0.32, -0.75], [0.32, -0.75], [0.22, -0.05], [-0.22, -0.05]], BRASS, { emit: true }); g.dot(0, -0.82, 0.07, '#8a6a1a', E); g.ctx.restore();
            if (it.open > t) for (const [k, b] of s.bays.entries()) {
                // Open: the pump inside, brass and red; the horses' heads at the next.
                g.rect(b.x + 0.05, 0, b.w - 0.1, b.h - 0.5, '#ffcf80', E);
                if (k === 0) { g.rect(b.x + 0.4, 0.5, b.w - 0.8, 1, '#b3261e', E); g.rect(b.x + 0.7, 1.5, 0.7, 1.0, BRASS, E); g.dot(b.x + 0.65, 0.5, 0.42, '#3a2418', E); g.dot(b.x + b.w - 0.6, 0.5, 0.42, '#3a2418', E); }
                else for (const hx of [b.x + 1.0, b.x + b.w - 1.0]) { g.ell(hx, 2.0, 0.3, 0.45, '#5a3a24', E); g.ell(hx + 0.18, 1.7, 0.14, 0.2, '#5a3a24', E); g.dot(hx + 0.1, 2.15, 0.04, DARK, E); }
                g.glow(b.x + b.w / 2, 1.5, 2.4, '#ffc070', 0.6);
            }
        },
        icehouse(g, s, it, t) {
            // A block on the hoist, swaying; after a tap it goes down the chute.
            const F = s.loft, C = s.chute, hx = F.x + F.w / 2 + 1.25, k = it.slide ? clamp((t - it.slide) / 1.4) : 0;
            if (k <= 0 || k >= 1) { const sw = Math.sin(t * 1.3) * 0.08; g.line([[hx, F.y + F.h + 1.2], [hx + sw, F.y + F.h + 0.35]], 0.025, '#8a7a5a', { edge: false }); g.rect(hx + sw - 0.3, F.y + F.h - 0.2, 0.6, 0.55, ICE, { l: 1.05 }); }
            if (k > 0 && k < 1) { const x = lerp(C.x0 + 0.25, C.x1 + 0.25, k * k), y = lerp(C.y0 + 0.3, C.y1 + 0.3, k * k); g.rect(x - 0.27, y, 0.54, 0.45, ICE, { l: 1.08 }); }
        },
        library(g, s, it, t) {
            // A lion yawns when tapped (otherwise the sprite's lion is the lion).
            if (it.yawn) for (const [k, until] of Object.entries(it.yawn)) if (until > t) lion(g, s.lions[k], +k ? -1 : 1, false, 1);
            // Readers turn the pages under the green lamps.
            s.windows.forEach((w, i) => { if (it.fade[i] < 0.5 || w.kind !== 'shelves' || i % 2) return; const x = w.x + w.w * 0.3, y = w.y + 0.12, p = Math.sin(t * 0.8 + i * 2); g.rect(x - 0.18, y, 0.36, 0.5, '#3a2a30', E); g.dot(x, y + 0.64, 0.14, '#3a2a30', E); g.poly([[x + 0.1, y + 0.4], [x + 0.36, y + 0.42 + p * 0.06], [x + 0.36, y + 0.3]], '#f6f0e0', E); });
        },
        observatory(g, s, it, t) {
            // The telescope, at whatever angle the dome was last turned to.
            const D = s.dome, want = it.aim ?? 0.75; it.a = it.a == null ? want : it.a + (want - it.a) * 0.04;
            g.ctx.save(); g.ctx.translate(D.x, D.y + D.r * 0.55); g.ctx.rotate(Math.PI / 2 - it.a);
            g.rect(-0.12, 0, 0.24, 2.6, BRASS, { mat: 'metal' }); g.rect(-0.18, 2.4, 0.36, 0.4, BRASS, {}); g.dot(0, 2.82, 0.12, '#bfe4ff', E);
            g.ctx.restore();
        },
    };
    const LIVE_SHOP = {
        puppets(g, s, it, t) {
            for (const [w] of shopWins(s, it)) {
                const cx = w.x + w.w / 2, y = w.y + 0.35, k = it.curtain ? clamp(1 - Math.abs(t - it.curtain - 1.2) / 1.2) : 0, scene = it.scene || 0;
                g.rect(cx - 0.55, y, 1.1, 0.9, ['#2a5a8a', '#3a7a4a', '#5a2a6a', '#8a5a2a'][scene % 4], E);
                for (const dx of [-0.25, 0.25]) { const bob = Math.sin(t * 3 + dx * 9) * 0.06; g.line([[cx + dx, y + 0.9], [cx + dx, y + 0.45 + bob]], 0.01, '#3a2a20', E); g.rect(cx + dx - 0.07, y + 0.18 + bob, 0.14, 0.24, dx < 0 ? RED : '#22438a', E); g.dot(cx + dx, y + 0.48 + bob, 0.06, '#f0c8a0', E); }
                if (k > 0) g.rect(cx - 0.58, y + 0.92 - k * 0.94, 1.16, k * 0.94, '#9a1f1f', E);
            }
        },
        glass(g, s, it, t) {
            for (const [w] of shopWins(s, it)) {
                g.glow(w.x + w.w * 0.15, w.y + 0.3, 0.8, '#ff8a2a', 0.35 + 0.15 * Math.sin(t * 2.3));
                for (let b = 0; b < (it.baubles || 0); b++) { const x = w.x + 0.3 + b * (w.w - 0.6) / 6, y = w.y + w.h - 0.35 - (b % 2) * 0.15, col = ['#d83a2a', '#2aa0d8', '#e0a020', '#3ac06a', '#c0c8d8'][b % 5]; g.line([[x, w.y + w.h], [x, y + 0.1]], 0.01, GOLD, E); g.dot(x, y, 0.09, col, E); g.dot(x - 0.03, y + 0.03, 0.025, '#ffffff', E); }
            }
        },
        cheese(g, s, it, t) {
            const [hit] = shopWins(s, it); if (!hit) return; const w = hit[0], up = it.grumble > t;
            g.ctx.save(); g.ctx.translate(w.x + w.w / (Math.max(3, Math.round(w.w / 0.62))) * 0.5, w.y + 0.31); HumbugCast.draw.cat(g, { size: 0.9, coat: { c: '#d8842a', s: '#b0601a' }, seed: s.i, pose: up ? 'sit' : 'loaf', phase: 0 }, t); g.ctx.restore();
        },
        printer(g, s, it, t) { for (const [w] of shopWins(s, it)) { const x = w.x + w.w - 0.6, up = Math.abs(Math.sin(t * 1.6)) * 0.35; g.line([[x, w.y + 0.62], [x + 0.35, w.y + 0.62 + up]], 0.04, '#3a3a44', E); g.dot(x + 0.35, w.y + 0.62 + up, 0.05, BRASS, E); } },
        umbrellas(g, s, it, t) {
            if (!(it.pop > t)) return;
            const k = clamp((t - (it.pop - 3)) * 5);
            for (const [w] of shopWins(s, it)) for (const [x, y, sc] of slots(w)) { const c = [RED, '#1f5a3a', '#22335a', '#c89a1f'][Math.round(x * 7) % 4]; g.poly([[x - 0.26 * sc * k, y + 0.42 * sc], [x + 0.26 * sc * k, y + 0.42 * sc], [x, y + 0.6 * sc]], c, E); }
        },
        pawn(g, s, it, t) { const flare = it.gutter > t ? 0.5 : 0; for (const [w] of shopWins(s, it)) g.glow(w.x + w.w * 0.8, w.y + 0.5, 0.7 + flare, '#ffd27a', 0.25 + flare + 0.2 * Math.max(0, Math.sin(t * 7) * Math.sin(t * 2.3))); },
        fish(g, s, it, t) {
            if (!(it.leap > t)) return;
            const k = 1 - (it.leap - t) / 1.2, [hit] = shopWins(s, it); if (!hit) return; const w = hit[0], x = w.x + w.w * (0.3 + 0.4 * k), y = w.y + 0.2 + Math.sin(k * Math.PI) * 0.9;
            g.ctx.save(); g.ctx.translate(x, y); g.ctx.rotate(Math.cos(k * Math.PI) * 0.9); g.ell(0, 0, 0.18, 0.065, '#a8b4c8', E); g.poly([[0.16, 0], [0.26, 0.07], [0.26, -0.07]], '#a8b4c8', E); g.ctx.restore();
        },
        lanterns(g, s, it, t) {
            // Dark, then back one at a time.
            if (!(it.dark > 0) || t - it.dark > 5) return;
            for (const [w] of shopWins(s, it)) slots(w).forEach(([x, y, sc], j) => { if (t - it.dark < 0.5 + j * 0.3) g.rect(x - 0.12 * sc, y + 0.15 * sc, 0.24 * sc, 0.36 * sc, '#2a1e1a', E); });
        },
        birds(g, s, it, t) { for (const [w] of shopWins(s, it)) slots(w).forEach(([x, y, sc], j) => { if (j % 2) return; const hop = Math.max(0, Math.sin(t * 5 + j * 1.7)) * 0.08; g.dot(x + 0.02 * sc + Math.sin(t + j) * 0.04, y + (0.2 + hop) * sc, 0.05 * sc, ['#ffd23a', '#e0562a', '#5ac06a'][j % 3], E); }); },
        antiquarian(g, s, it, t) { for (const [w] of shopWins(s, it)) g.glow(w.x + w.w * 0.2, w.y + 0.55, 0.8, '#9aff9a', 0.3 + 0.05 * Math.sin(t * 3)); },
        tales(g, s, it, t) { for (const [w] of shopWins(s, it)) g.glow(w.x + w.w * 0.62, w.y + 0.7, 0.9, '#ffb060', 0.28 + 0.2 * Math.max(0, Math.sin(t * 9) * Math.sin(t * 3.1))); },
        bookcat(g, s, it, t) { for (const [w] of shopWins(s, it)) { const x = w.x + w.w * 0.5, y = w.y + 0.62; g.line([[x - 0.15, y], [x - 0.22 + Math.sin(t * 2) * 0.05, y - 0.14]], 0.03, '#d8842a', E); } },
    };

    // ---- Who lives there ----------------------------------------------------------------
    const POP = {
        musichall(cast, s) { for (let i = 0; i < s.queue; i++) { const e = HumbugCast.draw.newPerson(cast.r, i % 3 === 2 ? 'lady' : 'walker'); Object.assign(e, { x: s.x + s.canopy.x0 + 0.8 + i * 0.8, z: G.pave1 - 0.05, dir: i % 2 ? -1 : 1, moving: false, idle: true, lot: s.i, carry: null }); if (!e.skirt) e.hat = 'top'; cast.ents.push(e); } },
        firestation(cast, s) { if (!s.dalmatian || !(cast.m.config.dogs > 0)) return; cast.ents.push({ kind: 'dog', sit: true, x: s.x + s.w / 2 + 0.2, z: G.base, y: 0, dir: -1, size: 1.05, coat: { c: '#efeae0', ear: '#1c1816', spots: true }, collar: '#b3261e', seed: cast.r.int(1, 1e6), phase: 0, moving: false, v: 0, h: 0.7, lot: s.i }); },
        orphanage(cast, s) { for (let i = 0; i < s.kids; i++) { const e = HumbugCast.draw.newPerson(cast.r, 'child'); Object.assign(e, { x: s.x + 1.6 + i * 1.3, z: G.pave1 - 0.06, dir: i % 2 ? -1 : 1, moving: false, idle: true, hop: true, lot: s.i, carry: null }); cast.ents.push(e); } },
        almshouses(cast, s) { for (let i = 0; i < s.elders; i++) { const hm = s.homes[(i * 2 + 1) % s.homes.length], e = HumbugCast.draw.newPerson(cast.r, 'walker'); Object.assign(e, { x: s.x + hm.x + 1.25, z: G.base, y: 0, dir: hm.side ? -1 : 1, moving: false, idle: true, lot: s.i, carry: 'lantern', size: 0.92, long: true, v: 0 }); if (!e.skirt) e.hat = 'bowler'; cast.ents.push(e); } },
        market(cast, s) { for (let i = 0; i < s.shoppers; i++) { const e = HumbugCast.draw.newPerson(cast.r, 'walker'); Object.assign(e, { x: s.x + s.w * (i + 0.5) / s.shoppers + cast.r.range(-0.5, 0.5), z: G.base, y: 0, dir: cast.r.chance(0.5) ? 1 : -1, moving: false, idle: true, lot: s.i }); cast.ents.push(e); } },
        library(cast, s) { const e = HumbugCast.draw.newPerson(cast.r, 'walker'); Object.assign(e, { x: s.x + s.w * 0.3, z: G.base, y: 0.6, dir: 1, moving: false, idle: true, lot: s.i, carry: 'book' }); cast.ents.push(e); },
    };

    // ---- What a tap does --------------------------------------------------------------
    const fx = (cast, kind, x, y, o = {}) => cast.fx.push({ kind, x, z: G.base - 0.01, y, age: 0, life: o.life || 2.4, sway: cast.r() * 6, col: o.col || '#fff2c8', dir: o.dir || (cast.r.chance(0.5) ? 1 : -1), ...o });
    const people = (cast, s, fn) => { for (const e of cast.ents) if (e.lot === s.i && e.kind === 'person') fn(e); };
    const inShop = (s, x, y) => s.windows.findIndex(w => w.kind === 'shop' && x >= w.x - 0.1 && x <= w.x + w.w + 0.1 && y >= w.y - 0.1 && y <= w.y + w.h + 0.1);
    const BOOKY = new Set(L.BOOKS), TOGGLES = new Set(['sash', 'dormer', 'arch', 'round']);
    function tap(cast, it, x, y) {
        const s = it.s, t = cast.t, m = cast.m;
        if (s.shop) {
            const i = inShop(s, x, y), type = s.shop.type;
            if (i < 0) return false;
            const w = s.windows[i], wx = s.x + w.x + w.w / 2, wy = w.y + w.h * 0.6;
            if (BOOKY.has(type)) { fx(cast, 'book', wx, wy, { life: 4, col: ['#b3261e', '#1f5a3a', '#22438a', '#c89a1f', '#3a2a5a'][Math.floor(cast.r() * 5)] }); if (type === 'bookcat') fx(cast, 'heart', wx, wy); return true; }
            switch (type) {
                case 'puppets': it.curtain = t; it.scene = (it.scene || 0) + 1; fx(cast, 'note', wx, wy); return true;
                case 'glass': it.baubles = Math.min(7, (it.baubles || 0) + 1); fx(cast, 'spark', wx, wy); return true;
                case 'cheese': it.grumble = t + 2; fx(cast, 'zap', s.x + w.x + 0.4, w.y + 0.7); return true;
                case 'printer': fx(cast, 'sheet', wx, w.y + w.h, { life: 3.4 }); return true;
                case 'umbrellas': it.pop = t + 3; return true;
                case 'fish': it.leap = t + 1.2; return true;
                case 'lanterns': it.dark = t; return true;
                case 'pawn': it.gutter = t + 2.5; fx(cast, 'spark', wx, wy); return true;
                case 'birds': fx(cast, 'bird', wx, wy, { life: 4.5, col: ['#ffd23a', '#e0562a', '#5ac06a'][Math.floor(cast.r() * 3)] }); return true;
                default: return false;
            }
        }
        // A window is the window's (it lights or goes out), but for the library's, which let a book out.
        if (s.kind !== 'library' && s.windows.some(w => TOGGLES.has(w.kind) && x >= w.x - 0.15 && x <= w.x + w.w + 0.15 && y >= w.y - 0.15 && y <= w.y + w.h + 0.15)) return false;
        switch (s.kind) {
            case 'musichall': if (y < s.canopy.y + 0.8 || (y > 8.8 && y < 10.4)) { it.open = t + 3.5; it.spark = m.time + 4; for (let i = 0; i < 5; i++) fx(cast, 'note', s.x + s.w / 2 + cast.r.range(-3, 3), 2.5 + i * 0.25, { age: -i * 0.15 }); people(cast, s, e => { e.wave = 2.5; e.jumpV = 1.8; }); return true; } return false;
            case 'station': if (x > s.hall.x && x < s.hall.x + s.hall.w && y > 3.2) { it.toot = t + 2.5; fx(cast, 'note', s.x + s.w * 0.75, s.h + 4, { col: '#ffffff' }); fx(cast, 'note', s.x + s.w * 0.78, s.h + 4.4, { age: -0.3, col: '#ffffff' }); return true; } return false;
            case 'firestation': if (y < s.bays[0].h + 0.4 || y > s.h) { it.open = t + 4; it.ring = 1; fx(cast, 'note', s.x + s.bell.x, s.bell.y + 1); return true; } return false;
            case 'icehouse': if (!it.slide || t - it.slide > 1.6) { it.slide = t; fx(cast, 'puff', s.x + s.chute.x1 + 0.3, 1.2, { age: -1.3 }); } return true;
            case 'orphanage': if (y < 1 || x < 1.2 || x > s.w - 1.2) { people(cast, s, e => { e.jumpV = 2.6; e.wave = 2; }); fx(cast, 'flake', s.x + x, y + 0.5); return true; } return false;
            case 'library': {
                const k = s.lions.findIndex(lx => Math.abs(x - lx) < 1 && y < 2.6);
                if (k >= 0) { (it.yawn ||= {})[k] = t + 2; fx(cast, 'heart', s.x + s.lions[k], 2.6); return true; }
                const i = s.windows.findIndex(w => x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h);
                if (i >= 0) { fx(cast, 'book', s.x + s.windows[i].x + 0.85, s.windows[i].y + 2, { life: 4, col: '#b3261e' }); return true; }
                return false;
            }
            case 'kiosk': fx(cast, 'puff', s.x + s.w - 0.05, 1.2); fx(cast, 'heart', s.x + s.w / 2, 2.4); return true;
            case 'canal': for (const e of cast.ents) if (e.lot === s.i && e.skater) e.jumpV = 2.2; it.spark = m.time + 3; return true;
            case 'market': people(cast, s, e => { e.wave = 2.5; }); it.spark = m.time + 3; return true;
            case 'almshouses': people(cast, s, e => { e.wave = 2.5; e.jumpV = 1.2; }); it.spark = m.time + 3; return true;
            case 'observatory': if (y > s.dome.y - 0.6) { it.aim = 0.35 + cast.r() * 1.1; fx(cast, 'shoot', s.x + s.dome.x, s.dome.y + 5, { life: 1.6 }); return true; } return false;
            case 'abbey': if (Math.abs(x - s.arch.x) < s.arch.w / 2 + 1) { cast.sing(s.x + s.carols.x); for (let i = 0; i < 3; i++) fx(cast, 'note', s.x + s.arch.x + cast.r.range(-1, 1), 4 + i * 0.4, { age: -i * 0.2 }); return true; } return false;
            default: return false;
        }
    }

    // ---- Effects that fly their own way (the cast draws them at their origin) ---------
    const FX = {
        // A book, flapping like a bird, out round a loop and home.
        book(g, f, t) { const k = f.age / f.life, x = Math.sin(k * TAU) * 2.4 * f.dir, y = Math.sin(k * Math.PI) * 2.2 + Math.sin(k * TAU * 2) * 0.3, flap = Math.sin(f.age * 16) * 0.5; g.ctx.save(); g.ctx.translate(x, y); g.poly([[0, 0], [-0.24, 0.1 + flap * 0.2], [-0.24, -0.08 + flap * 0.2], [0, -0.12]], f.col, E); g.poly([[0, 0], [0.24, 0.1 + flap * 0.2], [0.24, -0.08 + flap * 0.2], [0, -0.12]], f.col, { ...E, l: 1.2 }); g.poly([[0, -0.01], [-0.18, 0.08 + flap * 0.15], [0.18, 0.08 + flap * 0.15]], '#f6f0e0', E); g.ctx.restore(); },
        bird(g, f) { const k = f.age / f.life, x = Math.sin(k * TAU) * 3 * f.dir, y = Math.sin(k * Math.PI) * 2.6, flap = Math.sin(f.age * 24) * 0.12; g.dot(x, y, 0.08, f.col, E); g.poly([[x - 0.04, y + 0.02], [x + 0.04, y + 0.02], [x - 0.02, y + 0.16 + flap]], f.col, E); g.dot(x + 0.07 * f.dir, y + 0.04, 0.045, f.col, E); },
        sheet(g, f) { const k = f.age / f.life, x = f.age * 0.9 * f.dir + Math.sin(f.age * 3) * 0.3, y = 0.6 - f.age * 0.55 + Math.sin(f.age * 4) * 0.12; g.ctx.save(); g.ctx.translate(x, y); g.ctx.rotate(Math.sin(f.age * 3.3) * 0.7); g.rect(-0.16, -0.22, 0.32, 0.44, '#f6f0e0', { ...E, a: 1 - k * k }); for (let j = 0; j < 4; j++) g.rect(-0.11, 0.12 - j * 0.08, 0.22, 0.02, '#2a2420', E); g.ctx.restore(); },
        spark(g, f) { const k = f.age / f.life; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + f.sway, d = 0.2 + k * 0.7; g.dot(Math.cos(a) * d, Math.sin(a) * d + k * 0.4, 0.05 * (1 - k), '#fff2a0', E); } },
        flake(g, f) { const k = f.age / f.life, y = k * 1.5; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI + f.age; g.line([[-Math.cos(a) * 0.2, y - Math.sin(a) * 0.2], [Math.cos(a) * 0.2, y + Math.sin(a) * 0.2]], 0.04, '#ffffff', E); } },
        shoot(g, f) { const k = f.age / f.life, x = -3 + k * 9, y = 2 - k * 2.5; g.line([[x, y], [x - 1.6, y + 0.5]], 0.07, '#fff6d0', { ...E, a: 1 - k }); g.dot(x, y, 0.1, '#ffffff', E); g.glow(x, y, 0.8, '#fff6d0', 0.8 * (1 - k)); },
    };

    return { LIVE, LIVE_SHOP, POP, FX, tap, lion, gothic, shelves, pane };
})();
