// Snowed In: a den on Christmas Eve. A flat-panel TV stands on a low
// bookcase in front of a wide window, and outside it is snowing hard on
// the pines and a lamp post. Off to the side a fireplace in a wood-panelled
// chimney breast burns under a garlanded mantel hung with stockings, a
// wreath above it and a cat asleep on the rug. A tall bookcase stands in
// the other corner, and by it a small tree twinkles over a stack of
// presents. An upright phone hangs the TV on the wall under the window,
// with the fire and the tree below.
//
// Painted in gouache, as Snow Globe is (and with its brushwork): the room
// is laid in flat and lit (the fire's warm pool, moonlight from the window,
// the tree's glow, contact shadows), then wide strokes run over it along
// the form until the colour changes (SnowGlobeArt.strokes), on a paper
// weave. The cat is one of Snow Globe's (Harry, the ginger, curled asleep),
// brushed finer on its own. The bulbs stay crisp: they're lights.
//
// Options (env.config): xmasSnow (light, heavy, blizzard), xmasFire,
// xmasCat, xmasColors and xmasPattern. Cheap: the room is painted once
// (brushwork included, at about one pixel per CSS pixel); the overlay is
// the fire's baked tongues, a baked glow per bulb and the flakes as small
// rects, twelve times a second, and one still on Low.
//
// Controls (JellyfinControls): six baubles hung on ribbons from the front of
// the TV's bookcase (from the shelf under the TV, on an upright phone), each
// with its glyph: ⏮ ◀◀ ▶❚❚ ▶▶ ⏭ and the sound. A tapped one swings.

(() => {
    'use strict';
    const X = JellyfinXmas, A = SnowGlobeArt;
    const dim = X.dimmer();
    let flakes = [], lastT = 0;

    function layout(w, h, aspect, env) {
        const portrait = h > w * 1.1, safe = h - env.insets.bottom;
        const floor = safe - Math.max(30, h * (portrait ? 0.07 : 0.13));
        const L = { portrait, floor, safe };
        let fp, treeBox;
        if (portrait) {
            const W = w * 0.86, S = W / aspect, b = Math.max(3, W * 0.014);
            const top = h * 0.05, winH = Math.max(70, Math.min(h * 0.19, floor * 0.22));
            L.window = { x: w * 0.07, y: top, w: w * 0.86, h: winH };
            L.screen = { x: (w - W) / 2, y: top + winH + h * 0.035 + b, w: W, h: S, radius: 2 };
            L.frame = { x: L.screen.x - b, y: L.screen.y - b, w: W + b * 2, h: S + b * 2, b };
            L.shelf = { x: w * 0.1, y: L.frame.y + L.frame.h + h * 0.022, w: w * 0.8, h: Math.max(5, h * 0.008) };
            const room = floor - L.shelf.y - h * 0.05;
            const fw = w * 0.5, fh = Math.min(room * 0.86, fw * 1.25);
            fp = { x: w * 0.03, y: floor - fh, w: fw, h: fh };
            const th = Math.min(room * 0.9, w * 0.62);
            treeBox = { x: w * 0.77, base: floor - th * 0.16, w: Math.min(w * 0.4, th * 0.66), h: th * 0.8 };
        } else {
            const fw = Math.max(150, Math.min(330, w * 0.2)), fh = Math.min(floor * 0.5, fw * 1.02);
            fp = { x: w * 0.028, y: floor - fh, w: fw, h: fh };
            const bw = Math.max(96, Math.min(210, w * 0.125)), by = h * 0.1;
            L.bookcase = { x: w - bw - w * 0.022, y: by, w: bw, h: floor - by };
            const left = fp.x + fp.w + w * 0.03, right = L.bookcase.x - w * 0.03, top = h * 0.065;
            const ch = Math.max(54, Math.min(130, h * 0.14)), stand = Math.max(8, h * 0.024);
            let W = Math.min((right - left) * 0.74, (floor - ch - stand - top - h * 0.13) * aspect);
            const S = W / aspect, b = Math.max(3, W * 0.012), cx = (left + right) / 2;
            L.console = { x: cx - Math.min(right - left, W * 1.3) / 2, y: floor - ch, w: Math.min(right - left, W * 1.3), h: ch };
            L.screen = { x: cx - W / 2, y: L.console.y - stand - b - S, w: W, h: S, radius: 2 };
            L.frame = { x: L.screen.x - b, y: L.screen.y - b, w: W + b * 2, h: S + b * 2, b };
            L.stand = { x: cx, y: L.frame.y + L.frame.h, h: stand, w: W * 0.3 };
            L.window = { x: left, y: top, w: right - left, h: L.console.y - h * 0.012 - top };
            const th = Math.min(h * 0.44, floor * 0.55);
            treeBox = { x: L.bookcase.x - th * 0.04, base: floor - th * 0.13, w: th * 0.6, h: th * 0.82 };
        }
        // The fireplace's parts.
        const shelfH = Math.max(7, fp.h * 0.07), hearth = Math.max(5, fp.h * 0.05);
        const ow = fp.w * 0.6, oh = (fp.h - hearth) * 0.66;
        L.fp = fp;
        L.mantel = { x: fp.x - fp.w * 0.05, y: fp.y - shelfH, w: fp.w * 1.1, h: shelfH };
        L.opening = { x: fp.x + (fp.w - ow) / 2, y: floor - hearth - oh, w: ow, h: oh };
        L.hearth = { x: fp.x - fp.w * 0.03, y: floor - hearth, w: fp.w * 1.06, h: hearth };
        L.fire = { x: fp.x + fp.w / 2, y: floor - hearth - oh * 0.1, w: ow * 0.62, h: oh * 0.74 };
        L.breast = { x: fp.x + fp.w * 0.06, w: fp.w * 0.88 };
        L.tree = treeBox;
        L.rug = { x: portrait ? w * 0.5 : fp.x + fp.w * 0.95, y: floor + (safe - floor) * 0.55, rx: portrait ? w * 0.42 : fp.w * 0.95, ry: Math.max(8, (safe - floor) * 0.36) };
        const cs = Math.min((safe - floor) * 0.62, fp.w * 0.2, 62);
        L.cat = { x: fp.x + fp.w * (portrait ? 0.62 : 1.02), y: floor + (safe - floor) * 0.56, s: cs };

        // The window's panes, and what stands in front of them (for the snow's clip).
        const win = L.window;
        Object.assign(L, X.sash(win));

        // Every bulb in the room: round the window, along the mantel's garland, on the tree.
        const r = Math.max(1.6, Math.min(w, h) * 0.0034);
        L.bulbs = [];
        const add = (hooks, spacing, sag, dir) => { const s = X.strand(hooks, spacing, sag, r, L.bulbs.length, dir); L.bulbs.push(...s.bulbs); return s.path; };
        const n = Math.max(2, Math.round(win.w / 130));
        L.wires = [add(Array.from({ length: n + 1 }, (_, i) => [win.x + (win.w * i) / n, win.y - r * 2.5]), r * 6, 0.05)];
        const mn = portrait ? 2 : 3;
        L.swag = X.strand(Array.from({ length: mn + 1 }, (_, i) => [L.mantel.x + (L.mantel.w * i) / mn, L.mantel.y + L.mantel.h * 0.4]), 1e9, 0.11, 0).path;
        L.bulbs.push(...X.strand(Array.from({ length: mn + 1 }, (_, i) => [L.mantel.x + (L.mantel.w * i) / mn, L.mantel.y + L.mantel.h * 0.4]), r * 7, 0.11, r, L.bulbs.length).bulbs);
        const T = L.tree, sweeps = Math.max(4, Math.round(T.h / 34));
        L.treeWires = [];
        for (let k = 0; k < sweeps; k++) {
            const y0 = T.base - T.h * (0.06 + (0.8 * k) / sweeps), y1 = y0 - T.h * 0.07, half = y => (T.w / 2) * Math.pow(X.clamp01((y - (T.base - T.h)) / T.h), 0.92) * 0.9;
            const side = k % 2 ? 1 : -1;
            L.treeWires.push(add([[T.x - side * half(y0), y0], [T.x + side * half(y1), y1]], r * 6.5, 0.1));
        }
        if (JellyfinControls.on(env)) {
            // From the ledge under the TV: the bookcase's top, or the shelf.
            const ledge = L.console || L.shelf, kr = Math.max(18, Math.min(24, ledge.w / 17));
            const pitch = Math.min(ledge.w * 0.86 / 6, kr * 3), y = L.console ? ledge.y + 2 : ledge.y + ledge.h;
            L.controls = X.keys(['prev', 'back', 'play', 'fwd', 'next', 'mute'].map((action, i) => ({ action, x: ledge.x + ledge.w / 2 + (i - 2.5) * pitch, y, r: kr,
                len: kr * (1.3 + 0.45 * ((i * 2) % 3)) })));
        }
        return L;
    }

    // ---- The room ------------------------------------------------------------------

    function wall(ctx, L, w, h) {
        const paint = ctx.createLinearGradient(0, 0, 0, L.floor);
        paint.addColorStop(0, '#1f1a1d');
        paint.addColorStop(1, '#3d2c25');
        ctx.fillStyle = paint;
        ctx.fillRect(0, 0, w, L.floor);
        // Board and batten, faintly.
        const gap = Math.max(46, w * 0.055);
        for (let x = (w / 2) % gap; x < w; x += gap) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
            ctx.fillRect(x, 0, 2, L.floor);
            ctx.fillStyle = 'rgba(255, 220, 180, 0.035)';
            ctx.fillRect(x + 2, 0, 1.5, L.floor);
        }
        const skirt = Math.max(6, h * 0.016);
        ctx.fillStyle = '#1a1211';
        ctx.fillRect(0, L.floor - skirt, w, skirt);
        const boards = ctx.createLinearGradient(0, L.floor, 0, h);
        boards.addColorStop(0, '#4a2f1c');
        boards.addColorStop(1, '#1a0f08');
        ctx.fillStyle = boards;
        ctx.fillRect(0, L.floor, w, h - L.floor);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.lineWidth = 1;
        for (let y = L.floor + 5, i = 0; y < h; y += 5 + i * 2.5, i++) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    }

    // Spines along a shelf: x to x + w, standing on y, no taller than h.
    function books(ctx, x, y, w, h, random) {
        const COLORS = ['#7c1f24', '#254c36', '#c9b88f', '#2c3f66', '#8a5a2b', '#5a2440', '#a33a2a', '#3d5c4a', '#d8cdb4', '#40403f'];
        let bx = x + 1;
        while (bx < x + w - 5) {
            const bw = Math.max(4, Math.min(x + w - bx, h * (0.1 + random() * 0.13))), bh = h * (0.62 + random() * 0.34);
            if (random() < 0.07) { bx += bw * 1.4; continue; }
            ctx.fillStyle = COLORS[(random() * COLORS.length) | 0];
            ctx.fillRect(bx, y - bh, bw - 1, bh);
            ctx.fillStyle = 'rgba(232, 200, 120, 0.5)';
            ctx.fillRect(bx + 1, y - bh * 0.82, bw - 3, 1);
            ctx.fillRect(bx + 1, y - bh * 0.24, bw - 3, 1);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
            ctx.fillRect(bx + bw - 2.5, y - bh, 1.5, bh);
            bx += bw;
        }
    }

    function cabinet(ctx, b, bays, shelves, random, festive) {
        const t = Math.max(4, Math.min(b.w, b.h) * 0.05);
        const wood = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
        wood.addColorStop(0, '#4a2c18');
        wood.addColorStop(1, '#2e1a0e');
        ctx.fillStyle = wood;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        const bw = (b.w - t * (bays + 1)) / bays, sh = (b.h - t * (shelves + 1)) / shelves;
        for (let r = 0; r < shelves; r++) {
            for (let c = 0; c < bays; c++) {
                const x = b.x + t + c * (bw + t), y = b.y + t + r * (sh + t);
                ctx.fillStyle = '#150c07';
                ctx.fillRect(x, y, bw, sh);
                if (festive && (r * bays + c) % 3 === 1) {
                    // A shelf kept for Christmas: three baubles and a sprig.
                    const br = Math.min(sh * 0.26, bw * 0.13);
                    for (let i = 0; i < 3; i++) X.bauble(ctx, x + bw * (0.24 + i * 0.26), y + sh - br, br, r + i * 2, i);
                    X.holly(ctx, x + bw * 0.86, y + sh - br * 0.5, br * 0.8, 0.4);
                } else books(ctx, x, y + sh, bw, sh, random);
                ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
                ctx.fillRect(x, y, bw, Math.max(2, sh * 0.08));
            }
        }
        ctx.fillStyle = 'rgba(255, 220, 170, 0.08)';
        ctx.fillRect(b.x, b.y, b.w, 1.5);
    }

    // Wood: boards x to x + w, y to y + h, with grain, a knot or two, and the
    // grooves between them. tone 0 is honey oak, 1 dark walnut.
    function boards(ctx, x, y, w, h, random, tone = 0.4) {
        const n = Math.max(2, Math.round(w / Math.max(18, h * 0.06, w / 7)));
        const bw = w / n;
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        for (let i = 0; i < n; i++) {
            const bx = x + i * bw, v = (random() - 0.5) * 18;
            const r = 128 - tone * 52 + v, g = 80 - tone * 36 + v * 0.6, b = 44 - tone * 20 + v * 0.4;
            const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
            grad.addColorStop(0, `rgb(${r * 0.86 | 0}, ${g * 0.84 | 0}, ${b * 0.82 | 0})`);
            grad.addColorStop(0.5, `rgb(${r | 0}, ${g | 0}, ${b | 0})`);
            grad.addColorStop(1, `rgb(${r * 0.9 | 0}, ${g * 0.88 | 0}, ${b * 0.86 | 0})`);
            ctx.fillStyle = grad;
            ctx.fillRect(bx, y, bw, h);
            // Grain: long, slightly wavering streaks down the board.
            ctx.lineWidth = Math.max(0.6, bw * 0.03);
            for (let k = 0; k < 5; k++) {
                const gx = bx + bw * (0.12 + random() * 0.76), sway = bw * 0.08 * (random() - 0.5);
                ctx.strokeStyle = `rgba(${40 - tone * 20 | 0}, ${22 - tone * 10 | 0}, 10, ${0.18 + random() * 0.18})`;
                ctx.beginPath(); ctx.moveTo(gx, y);
                ctx.bezierCurveTo(gx + sway, y + h * 0.33, gx - sway, y + h * 0.66, gx + sway * 0.5, y + h);
                ctx.stroke();
            }
            if (random() < 0.5) {
                const kx = bx + bw * (0.3 + random() * 0.4), ky = y + h * random(), kr = bw * (0.08 + random() * 0.07);
                ctx.fillStyle = `rgba(${50 - tone * 25 | 0}, 26, 12, 0.55)`;
                ctx.beginPath(); ctx.ellipse(kx, ky, kr, kr * 1.7, 0, 0, 7); ctx.fill();
            }
            // The groove: a dark line, and a thin catch of light beside it.
            ctx.fillStyle = 'rgba(12, 6, 3, 0.55)';
            ctx.fillRect(bx, y, Math.max(1, bw * 0.035), h);
            ctx.fillStyle = 'rgba(255, 210, 150, 0.12)';
            ctx.fillRect(bx + Math.max(1, bw * 0.035), y, Math.max(0.6, bw * 0.02), h);
        }
        ctx.restore();
    }

    // Raised panels: a frame of stiles and rails with recessed fields, lit
    // from below (the fire) so their lower bevels catch the light.
    function panels(ctx, x, y, w, h, cols, rows, random, tone) {
        boards(ctx, x, y, w, h, random, tone);
        const t = Math.max(5, Math.min(w / cols, h / rows) * 0.14), pw = (w - t * (cols + 1)) / cols, ph = (h - t * (rows + 1)) / rows;
        if (pw < 8 || ph < 8) return;
        const bev = Math.max(3, t * 0.6);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
            const px = x + t + c * (pw + t), py = y + t + r * (ph + t);
            ctx.fillStyle = 'rgba(20, 10, 4, 0.62)';                      // the shadowed top and left bevels
            ctx.fillRect(px, py, pw, bev);
            ctx.fillRect(px, py, bev, ph);
            ctx.fillStyle = 'rgba(255, 196, 130, 0.3)';                   // the lit bottom and right ones
            ctx.fillRect(px, py + ph - bev, pw, bev);
            ctx.fillRect(px + pw - bev, py, bev, ph);
            ctx.fillStyle = 'rgba(30, 14, 6, 0.22)';                      // the field sits back
            ctx.fillRect(px + bev, py + bev, pw - bev * 2, ph - bev * 2);
        }
    }

    function fireplace(ctx, L, random, lit) {
        const fp = L.fp, o = L.opening;
        // The chimney breast to the ceiling: raised panels above the mantel.
        if (!L.portrait) {
            const b = L.breast, rows = Math.max(1, Math.round(fp.y / Math.max(80, b.w * 0.9)));
            panels(ctx, b.x, 0, b.w, L.mantel.y, 2, rows, random, 0.5);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
            ctx.fillRect(b.x + b.w, 0, Math.max(4, b.w * 0.025), fp.y);
        }
        // The surround: pilasters either side, a frieze above, all wood.
        boards(ctx, fp.x, fp.y, fp.w, fp.h, random, 0.42);
        const pil = Math.max(6, fp.w * 0.12);
        for (const px of [fp.x, fp.x + fp.w - pil]) {
            ctx.fillStyle = 'rgba(20, 10, 4, 0.28)';
            ctx.fillRect(px + pil * 0.78, fp.y, pil * 0.22, fp.h);
            ctx.fillStyle = 'rgba(255, 200, 140, 0.12)';
            ctx.fillRect(px, fp.y, pil * 0.18, fp.h);
        }
        // A slate slip round the firebox: wood never meets the fire.
        const slip = Math.max(4, o.w * 0.09);
        ctx.fillStyle = '#2b2a2e';
        ctx.beginPath(); ctx.roundRect(o.x - slip, o.y - slip * 1.2, o.w + slip * 2, L.hearth.y - o.y + slip * 1.2, slip * 0.6); ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(o.x - slip, o.y - slip * 1.2, o.w + slip * 2, 1.5);
        // The firebox: dark, sooty, arched.
        ctx.fillStyle = '#080504';
        ctx.beginPath();
        ctx.moveTo(o.x, o.y + o.h);
        ctx.lineTo(o.x, o.y + o.h * 0.22);
        ctx.quadraticCurveTo(o.x + o.w / 2, o.y - o.h * 0.12, o.x + o.w, o.y + o.h * 0.22);
        ctx.lineTo(o.x + o.w, o.y + o.h);
        ctx.fill();
        if (lit) {
            const back = ctx.createRadialGradient(L.fire.x, L.fire.y, 0, L.fire.x, L.fire.y, o.w * 0.6);
            back.addColorStop(0, 'rgba(255, 130, 40, 0.55)');
            back.addColorStop(1, 'rgba(255, 110, 30, 0)');
            ctx.fillStyle = back;
            ctx.fillRect(o.x, o.y, o.w, o.h);
        }
        const lh = Math.max(5, o.h * 0.13);
        X.log(ctx, L.fire.x - L.fire.w * 0.62, L.fire.y + lh * 0.25, L.fire.w * 0.95, lh, 0.08);
        X.log(ctx, L.fire.x - L.fire.w * 0.3, L.fire.y + lh * 0.3, L.fire.w * 0.95, lh * 0.9, -0.07);
        // The hearth stone and the mantel: a thick shelf on a moulding.
        ctx.fillStyle = '#4a4440';
        ctx.fillRect(L.hearth.x, L.hearth.y, L.hearth.w, L.hearth.h);
        ctx.fillStyle = 'rgba(255, 220, 190, 0.1)';
        ctx.fillRect(L.hearth.x, L.hearth.y, L.hearth.w, 1.5);
        const m = L.mantel, beam = ctx.createLinearGradient(0, m.y, 0, m.y + m.h);
        beam.addColorStop(0, '#8a5a32');
        beam.addColorStop(0.45, '#6a4224');
        beam.addColorStop(1, '#3a2312');
        ctx.fillStyle = beam;
        ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.h, 2); ctx.fill();
        ctx.fillStyle = '#4e2f18';
        ctx.fillRect(m.x + m.w * 0.04, m.y + m.h, m.w * 0.92, Math.max(3, m.h * 0.45));
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(m.x + m.w * 0.04, m.y + m.h * 1.45, m.w * 0.92, Math.max(3, m.h * 0.4));
    }

    // A cat asleep on the rug: Snow Globe's Harry (the ginger), curled, its
    // parts brushed on their own at a finer scale than the room. Kept between
    // paints of the same size; x, y is the middle of where it lies.
    let catCache = null;
    function catArt(h, ps) {
        const key = `${Math.round(h)}:${ps}`;
        if (catCache?.key === key) return catCache.art;
        const art = A.cat('harry', h, ps, 1);
        for (const part of ['curl', 'head']) { const p = art[part]; p.canvas = A.paint(p.canvas, p.opts); }
        catCache = { key, art };
        return art;
    }

    // Snow Globe's tail (snow-globe.js drawTail): a furred ribbon, banded as
    // the coat is.
    function tail(g, C, pts, X, Y, h) {
        const P = C.P, n = pts.length - 1, i0 = 0, left = [], right = [];
        for (let i = i0; i <= n; i++) {
            const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], dx = X(b[0]) - X(a[0]), dy = Y(b[1]) - Y(a[1]), l = Math.hypot(dx, dy) || 1, r = pts[i][2] * h;
            const x = X(pts[i][0]), y = Y(pts[i][1]);
            left.push([x - dy / l * r, y + dx / l * r]); right.push([x + dy / l * r, y - dx / l * r]);
        }
        const tip = pts[n], tx = X(tip[0]), ty = Y(tip[1]), tr = tip[2] * h;
        const path = new Path2D();
        path.moveTo(left[0][0], left[0][1]);
        for (const q of left) path.lineTo(q[0], q[1]);
        for (let i = right.length - 1; i >= 0; i--) path.lineTo(right[i][0], right[i][1]);
        path.closePath();
        const cap = new Path2D(); cap.arc(tx, ty, tr, 0, Math.PI * 2);
        const col = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
        g.fillStyle = col(P.base); g.fill(path); g.fill(cap);
        g.save(); g.clip(path); g.lineCap = 'round';
        const line = (off, w, style) => { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); for (let i = i0; i <= n; i++) { const p = pts[i], x = X(p[0]), y = Y(p[1]) + off * p[2] * h; i === i0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); };
        line(0.8, h * 0.035, 'rgba(10,8,18,0.34)');
        line(-0.6, h * 0.02, `rgba(${P.light[0]},${P.light[1]},${P.light[2]},0.5)`);
        const band = P.stripe || (P.mottle && P.mottle[0]) || P.patches, cols = [P.base, P.light, P.base, band || P.base];
        for (let i = i0 + 1; i < n; i++) {
            const a = pts[i - 1], b = pts[i + 1], dx = X(b[0]) - X(a[0]), dy = Y(b[1]) - Y(a[1]), l = Math.hypot(dx, dy) || 1, r = pts[i][2] * h, x = X(pts[i][0]), y = Y(pts[i][1]);
            for (let k = 0; k < 3; k++) {
                const q = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453, f = q - Math.floor(q), off = (f - 0.5) * 1.6 * r;
                const stripe = band && (P.stripe ? i % 3 === 0 : f > 0.6);
                g.strokeStyle = col(stripe ? band : cols[(i + k) % 3]); g.globalAlpha = stripe ? 0.55 : 0.38; g.lineWidth = r * (stripe ? 0.6 : 0.45);
                g.beginPath(); g.moveTo(x - dy / l * off - dx / l * r, y + dx / l * off - dy / l * r); g.lineTo(x - dy / l * off + dx / l * r * 1.4, y + dx / l * off + dy / l * r * 1.4); g.stroke();
            }
        }
        g.globalAlpha = 1;
        g.restore();
        if (P.white && P.bib) { g.fillStyle = col(P.white); g.beginPath(); g.arc(tx, ty, tr * 1.15, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = `rgba(${P.base[0]},${P.base[1]},${P.base[2]},0.7)`; g.lineWidth = h * (0.006 + 0.006 * (C.C.fluff || 0)); g.lineJoin = 'round'; g.stroke(path);
        g.lineCap = 'butt';
    }

    // Curled up, the tail sweeps from the haunch down along the front of the
    // body and tucks its tip under the chin: points [x, y, radius] in the
    // cat's height, as SnowGlobeLogic.tailLine gives them, starting on the
    // side away from the head (at curlHeadAt, side * 0.15).
    function curlTail(side, puff, n = 28) {
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const k = i / n, x = 0.34 - 0.5 * k, y = 0.13 * (1 - k) ** 2 + 0.025 + 0.05 * k * k;
            pts.push([-side * puff * x, y, 0.034 - 0.011 * k]);
        }
        return pts;
    }

    // fireX: where the fire is (null when it's out), for the light on its coat.
    function cat(ctx, { x, y, s }, fireX) {
        const h = s * 3, ps = Math.min(2, window.devicePixelRatio || 1), C = catArt(h, ps), side = C.s;
        const gy = y + s * 0.32;
        // Its shadow on the rug.
        const sh = ctx.createRadialGradient(x, gy, 0, x, gy, h * 0.42);
        sh.addColorStop(0, 'rgba(14, 6, 4, 0.55)');
        sh.addColorStop(1, 'rgba(14, 6, 4, 0)');
        ctx.save(); ctx.translate(x, gy); ctx.scale(1, 0.2); ctx.translate(-x, -gy);
        ctx.fillStyle = sh; ctx.fillRect(x - h * 0.42, gy - h * 0.42, h * 0.84, h * 0.84);
        ctx.restore();
        // The cat on a layer of its own, so the room's light can fall on it alone.
        const bw = h * 1.2, bh = h * 1.1, ox = x - bw / 2, oy = gy - h * 0.95, layer = A.canvas(bw * ps, bh * ps), out = ctx;
        ctx = layer.getContext('2d');
        ctx.setTransform(ps, 0, 0, ps, -ox * ps, -oy * ps);
        const X0 = u => x + u * h, Y0 = v => gy - v * h;
        const sprite = (p, at, tilt = 0) => {
            ctx.save(); ctx.translate(at[0], at[1]); ctx.rotate(tilt);
            ctx.drawImage(p.canvas, -p.ax, -p.ay, p.canvas.width / ps, p.canvas.height / ps);
            ctx.restore();
        };
        sprite(C.curl, [X0(0), Y0(0)]);
        // The tail, wrapped round to the nose: Snow Globe's line, its front half.
        tail(ctx, C, curlTail(side, C.puff), X0, Y0, h);
        // The head, tucked down asleep, eyes shut.
        const at = C.curlHeadAt;
        ctx.save();
        ctx.translate(X0(at.x), Y0(at.y - 0.04));
        ctx.rotate(side * -0.14);
        ctx.drawImage(C.head.canvas, -C.head.ax, -C.head.ay, C.head.canvas.width / ps, C.head.canvas.height / ps);
        const er = 0.031 * h;
        ctx.strokeStyle = 'rgba(26, 20, 24, 0.82)'; ctx.lineWidth = Math.max(1.1, h * 0.008); ctx.lineCap = 'round';
        for (const e of [-1, 1]) {
            const ex = (e * 0.058 + side * 0.025) * h, ey = -0.018 * h;
            ctx.beginPath(); ctx.arc(ex, ey - er * 0.28, er * 0.85, 0.32, Math.PI - 0.32); ctx.stroke();
        }
        ctx.restore();
        // The light: firelight on the side towards the hearth and shade on the
        // other, or, with the fire out, the room's dim blue.
        ctx.globalCompositeOperation = 'source-atop';
        ctx.setTransform(ps, 0, 0, ps, -ox * ps, -oy * ps);
        if (fireX != null) {
            const k = fireX < x ? 1 : -1, g = ctx.createLinearGradient(x - k * h * 0.5, 0, x + k * h * 0.5, 0);
            g.addColorStop(0, 'rgba(255, 150, 70, 0.18)');
            g.addColorStop(0.55, 'rgba(255, 150, 70, 0)');
            g.addColorStop(1, 'rgba(30, 14, 30, 0.3)');
            ctx.fillStyle = g;
        } else ctx.fillStyle = 'rgba(14, 18, 40, 0.5)';
        ctx.fillRect(ox, oy, bw, bh);
        out.drawImage(layer, ox, oy, bw, bh);
    }

    // A poinsettia in a pot, standing on y.
    function poinsettia(ctx, x, y, s) {
        ctx.fillStyle = '#8a4a2c';
        ctx.beginPath(); ctx.moveTo(x - s * 0.5, y - s * 0.7); ctx.lineTo(x + s * 0.5, y - s * 0.7); ctx.lineTo(x + s * 0.36, y); ctx.lineTo(x - s * 0.36, y); ctx.fill();
        for (const [n, len, color] of [[7, 0.95, '#1d5a30'], [6, 0.8, '#a81c26'], [5, 0.52, '#d42a34']]) {
            ctx.fillStyle = color;
            for (let i = 0; i < n; i++) {
                const a = -Math.PI / 2 + ((i - (n - 1) / 2) / n) * 3.6;
                ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * s * len * 0.5, y - s * 0.95 + Math.sin(a) * s * len * 0.42, s * len * 0.5, s * 0.17, a, 0, 7); ctx.fill();
            }
        }
        ctx.fillStyle = '#f0d060';
        ctx.beginPath(); ctx.arc(x, y - s * 0.98, s * 0.09, 0, 7); ctx.fill();
    }

    function tv(ctx, L) {
        const f = L.frame, s = L.screen;
        if (L.stand) {
            const st = L.stand;
            ctx.fillStyle = '#17181a';
            ctx.fillRect(st.x - st.w * 0.07, st.y, st.w * 0.14, st.h);
            ctx.beginPath(); ctx.roundRect(st.x - st.w / 2, st.y + st.h - Math.max(3, st.h * 0.28), st.w, Math.max(3, st.h * 0.28), 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.beginPath(); ctx.roundRect(f.x - 2, f.y, f.w + 4, f.h + 5, 5); ctx.fill();
        const body = ctx.createLinearGradient(0, f.y, 0, f.y + f.h);
        body.addColorStop(0, '#2b2d30');
        body.addColorStop(1, '#0c0d0e');
        ctx.fillStyle = body;
        ctx.beginPath(); ctx.roundRect(f.x, f.y, f.w, f.h, 4); ctx.fill();
        JellyfinFrames.cutScreen(ctx, s);
        ctx.fillStyle = '#d83a3a';
        ctx.beginPath(); ctx.arc(f.x + f.w - f.b * 2.2, f.y + f.h - f.b * 0.5, Math.max(0.8, f.b * 0.18), 0, 7); ctx.fill();
    }

    // Light laid into the underpainting: the fire's warm pool on the floor and
    // the walls near it, moonlight from the window, the tree's glow, and
    // contact shadows where things stand.
    function light(ctx, L, w, h, lit) {
        const f = L.fire, win = L.window, T = L.tree;
        ctx.save();
        if (lit) {
            ctx.globalCompositeOperation = 'lighter';
            const warm = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, Math.max(w, h) * 0.7);
            warm.addColorStop(0, 'rgba(255, 140, 60, 0.30)');
            warm.addColorStop(0.3, 'rgba(255, 120, 50, 0.12)');
            warm.addColorStop(1, 'rgba(255, 120, 50, 0)');
            ctx.fillStyle = warm;
            ctx.fillRect(0, 0, w, h);
            // The pool on the boards in front of the hearth.
            const pool = ctx.createRadialGradient(f.x, L.floor, 0, f.x, L.floor, L.fp.w * 1.6);
            pool.addColorStop(0, 'rgba(255, 150, 70, 0.32)');
            pool.addColorStop(1, 'rgba(255, 150, 70, 0)');
            ctx.save(); ctx.translate(f.x, L.floor); ctx.scale(1, 0.32); ctx.translate(-f.x, -L.floor);
            ctx.fillStyle = pool; ctx.fillRect(f.x - L.fp.w * 1.6, L.floor - L.fp.w * 1.6, L.fp.w * 3.2, L.fp.w * 3.2);
            ctx.restore();
        }
        // Moonlight round the window, and its spill on the sill and the floor.
        ctx.globalCompositeOperation = 'lighter';
        const cx = win.x + win.w / 2, cy = win.y + win.h / 2, moon = ctx.createRadialGradient(cx, cy, Math.min(win.w, win.h) * 0.3, cx, cy, Math.max(win.w, win.h) * 0.9);
        moon.addColorStop(0, 'rgba(120, 150, 210, 0.10)');
        moon.addColorStop(1, 'rgba(120, 150, 210, 0)');
        ctx.fillStyle = moon;
        ctx.fillRect(0, 0, w, L.floor);
        // The tree's glow on the wall and the bookcase behind it.
        const tg = ctx.createRadialGradient(T.x, T.base - T.h * 0.45, 0, T.x, T.base - T.h * 0.45, T.h * 0.9);
        tg.addColorStop(0, 'rgba(255, 196, 120, 0.16)');
        tg.addColorStop(1, 'rgba(255, 196, 120, 0)');
        ctx.fillStyle = tg;
        ctx.fillRect(T.x - T.h, T.base - T.h * 1.4, T.h * 2, T.h * 1.6);
        ctx.restore();
    }

    // Soft shadow on the floor under something standing there.
    function contact(ctx, x, y, w, depth) {
        const g = ctx.createLinearGradient(0, y, 0, y + depth);
        g.addColorStop(0, 'rgba(8, 4, 2, 0.5)');
        g.addColorStop(1, 'rgba(8, 4, 2, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, depth);
    }

    function underpaint(ctx, L, env) {
        const { w, h } = env.viewport, cfg = env.config || {}, random = X.seeded(1224), lit = cfg.xmasFire !== false, T = L.tree;
        wall(ctx, L, w, h);
        // The rug.
        for (const [color, k] of [['#2a0c0a', 1], ['#7a2a1c', 0.96], ['#d8cdb4', 0.86], ['#5d1914', 0.8], ['#1f4a30', 0.5], ['#5d1914', 0.44]]) {
            ctx.fillStyle = color;
            ctx.beginPath(); ctx.ellipse(L.rug.x, L.rug.y, L.rug.rx * k, L.rug.ry * k, 0, 0, 7); ctx.fill();
        }
        X.outside(ctx, L.window, L, random, L.portrait ? 0.12 : 0.05);
        X.wire(ctx, L.wires[0], 1);
        if (L.bookcase) {
            const b = L.bookcase;
            contact(ctx, b.x - 6, L.floor, b.w + 12, Math.max(6, h * 0.02));
            cabinet(ctx, b, 1, Math.max(4, Math.round(b.h / 95)), random, true);
            const top = X.strand([[b.x - 4, b.y + 3], [b.x + b.w / 2, b.y + 3], [b.x + b.w + 4, b.y + 3]], 1e9, 0.14, 0).path;
            X.garland(ctx, top, Math.max(7, b.w * 0.09), random);
            X.bow(ctx, b.x + b.w / 2, b.y + 5, Math.max(7, b.w * 0.09));
        }
        if (L.console) {
            const c = L.console;
            contact(ctx, c.x - 6, L.floor, c.w + 12, Math.max(6, h * 0.02));
            cabinet(ctx, c, 3, 1, random, !L.controls);   // its Christmas shelf would crowd the bauble keys
            ctx.fillStyle = '#5a3820';
            ctx.fillRect(c.x - 4, c.y - 4, c.w + 8, 6);
            ctx.fillStyle = 'rgba(150, 175, 225, 0.18)';  // moonlight along its top
            ctx.fillRect(c.x - 4, c.y - 4, c.w + 8, 1.5);
            const s = Math.min(c.h * 0.42, (L.frame.x - c.x) * 0.5);
            if (s > 8) { poinsettia(ctx, c.x + s * 1.0, c.y - 4, s); X.present(ctx, c.x + c.w - s * 2.1, c.y - 4, s * 1.5, s * 1.0, 2, random); }
        }
        if (L.shelf) {
            const s = L.shelf;
            ctx.fillStyle = '#5a3820';
            ctx.fillRect(s.x, s.y, s.w, s.h);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
            ctx.fillRect(s.x + 4, s.y + s.h, s.w - 8, 3);
        }
        contact(ctx, L.hearth.x, L.floor, L.hearth.w, Math.max(5, h * 0.014));
        fireplace(ctx, L, random, lit);
        // On the panelling above the mantel, a wreath; on the mantel, fir and stockings.
        const above = L.portrait ? L.shelf.y + L.shelf.h + 4 : h * 0.1, wr = Math.min(L.breast.w * 0.3, (L.mantel.y - above) * 0.36, 70);
        if (wr > 9) X.wreath(ctx, L.fp.x + L.fp.w / 2, L.mantel.y - wr * 1.5, wr, random);
        X.garland(ctx, L.swag, Math.max(7, L.mantel.h * 1.1), random);
        const n = L.portrait ? 3 : 4, ss = Math.min(L.fp.w * 0.11, (L.opening.y - L.mantel.y) * 0.5);
        for (let i = 0; i < n; i++) {
            const sx = L.fp.x + L.fp.w * (0.14 + (0.72 * i) / (n - 1));
            X.stocking(ctx, sx, L.mantel.y + L.mantel.h * 1.2, ss, ['#b8202c', '#1f6a3c', '#e9e2d0', '#b8202c'][i]);
        }
        tv(ctx, L);
        // The little tree: a pot, the fir, its lights' wire, baubles, a star, and the presents.
        contact(ctx, T.x - T.w * 0.7, L.floor, T.w * 1.4, Math.max(5, h * 0.016));
        ctx.fillStyle = '#3a2312';
        ctx.fillRect(T.x - T.w * 0.04, T.base - T.h * 0.05, T.w * 0.08, L.floor - T.base + T.h * 0.05);
        ctx.fillStyle = '#7c2a22';
        const pot = (L.floor - T.base) * 0.72;
        ctx.beginPath(); ctx.moveTo(T.x - T.w * 0.16, L.floor - pot); ctx.lineTo(T.x + T.w * 0.16, L.floor - pot); ctx.lineTo(T.x + T.w * 0.12, L.floor); ctx.lineTo(T.x - T.w * 0.12, L.floor); ctx.fill();
        const half = X.tree(ctx, T, random);
        for (const path of L.treeWires) X.wire(ctx, path, 0.8);
        const count = Math.round(T.h / 16);
        for (let i = 0; i < count; i++) {
            const y = T.base - T.h * (0.04 + random() * 0.8), x = T.x + (random() * 2 - 1) * half(y) * 0.82;
            X.bauble(ctx, x, y, Math.max(2.5, T.w * 0.028) * (0.8 + random() * 0.5), i, i % 3);
        }
        X.star(ctx, T.x, T.base - T.h - T.w * 0.03, Math.max(6, T.w * 0.09));
        const pw = T.w * 0.36;
        X.present(ctx, T.x - T.w * 0.62, L.floor + 2, pw, pw * 0.7, 0, random);
        X.present(ctx, T.x + T.w * 0.2, L.floor + 3, pw * 0.8, pw * 0.9, 3, random);
        X.present(ctx, T.x - T.w * 0.5, L.floor + 2 - pw * 0.7, pw * 0.6, pw * 0.42, 5, random);
        X.present(ctx, T.x - T.w * 0.2, L.floor + 5, pw * 0.62, pw * 0.5, 6, random);
        light(ctx, L, w, h, lit);
    }

    // Which way the brush runs, where the form doesn't say: along the floor's
    // boards, down the panelling, and over the plaster in a slow diagonal
    // sweep. Elsewhere (the window, the books, the tree) it follows the
    // colour's edges (null), as SnowGlobeArt.strokes does by default.
    function brushDir(L, w, h) {
        const inside = (r, x, y) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
        const busy = [L.window, L.bookcase, L.console, L.shelf, L.frame, L.tree && { x: L.tree.x - L.tree.w * 0.75, y: L.tree.base - L.tree.h * 1.05, w: L.tree.w * 1.5, h: L.tree.h * 1.2 }];
        return (u, v) => {
            const x = u * w, y = v * h;
            if (busy.some(r => inside(r, x, y)) || inside(L.opening, x, y)) return null;
            if (y > L.floor) return inside(L.rug && { x: L.rug.x - L.rug.rx, y: L.rug.y - L.rug.ry, w: L.rug.rx * 2, h: L.rug.ry * 2 }, x, y) ? null : 0.04 * Math.sin(u * 23);
            if (x >= L.fp.x && x <= L.fp.x + L.fp.w || !L.portrait && x >= L.breast.x && x <= L.breast.x + L.breast.w) return y > L.mantel.y && y < L.mantel.y + L.mantel.h * 2 ? 0 : Math.PI / 2;
            return 0.8 + 0.35 * Math.sin(u * 5.1 + v * 3.3);
        };
    }

    // The underpainting's scale: about a pixel per CSS pixel, less on a very
    // big window, so the brushwork costs the same anywhere.
    const UNDER_MAX = 1500;

    function paint(ctx, L, env) {
        const { w, h } = env.viewport, cfg = env.config || {}, lit = cfg.xmasFire !== false;
        const k = Math.min(1, UNDER_MAX / Math.max(w, h)), under = A.canvas(w * k, h * k), u = under.getContext('2d');
        u.setTransform(k, 0, 0, k, 0, 0);
        underpaint(u, L, env);
        // Gouache: wide strokes, then narrower, along the form until the colour changes.
        const span = Math.max(under.width, under.height);
        const brushed = A.paint(under, { widths: [span * 0.012, span * 0.0065, span * 0.0034], seed: 1224, len: 3.2, tol: 54, jit: 0.08, fine: 0.7, dir: brushDir(L, w, h) });
        ctx.save();
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(brushed, 0, 0, w, h);
        ctx.restore();
        A.weave(ctx, w, h, 1224, 0.06);
        X.bulbs(ctx, L.bulbs, cfg);
        if (cfg.xmasCat !== false) cat(ctx, L.cat, lit ? L.fire.x : null);
        // The room's dark corners (not over the screen), and the screen cut clean.
        const corners = ctx.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.4, w / 2, h * 0.55, Math.hypot(w, h) * 0.62);
        corners.addColorStop(0, 'rgba(0, 0, 0, 0)');
        corners.addColorStop(1, lit ? 'rgba(0, 0, 0, 0.5)' : 'rgba(0, 0, 4, 0.62)');
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.rect(L.screen.x, L.screen.y, L.screen.w, L.screen.h);
        ctx.clip('evenodd');
        ctx.fillStyle = corners;
        ctx.fillRect(0, 0, w, h);
        if (!lit) { ctx.fillStyle = 'rgba(4, 8, 20, 0.3)'; ctx.fillRect(0, 0, w, h); }
        ctx.restore();
        JellyfinFrames.cutScreen(ctx, L.screen);
    }

    // Snow only where there is glass to see it through: the panes, less the TV and the tree in front.
    function clipToGlass(ctx, L, w, h) {
        ctx.beginPath();
        for (const p of L.panes) ctx.rect(p.x, p.y, p.w, p.h);
        ctx.clip();
        const f = L.frame, T = L.tree;
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.rect(f.x - 2, f.y - 2, f.w + 4, h);
        ctx.clip('evenodd');
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.moveTo(T.x, T.base - T.h * 1.12);
        ctx.lineTo(T.x + T.w * 0.62, T.base + 4);
        ctx.lineTo(T.x - T.w * 0.62, T.base + 4);
        ctx.closePath();
        ctx.clip('evenodd');
    }

    JellyfinFrames.add({
        id: 'snowed-in',
        name: 'Snowed In',
        icon: '☃️',
        videoFilter: 'saturate(1.04)',
        layout,
        paint,
        transition(kind, env) { dim.start(kind, env); },
        tick(ctx, t, L, env) {
            const { w, h } = env.viewport, cfg = env.config || {}, s = L.screen, n = env.motion ? Math.floor(t / X.STEP) : 0;
            const dt = env.motion ? Math.min(0.1, Math.max(0, (t - lastT) / 1000)) : 0;
            lastT = t;
            // Outside: the snow.
            ctx.save();
            clipToGlass(ctx, L, w, h);
            X.weather(ctx, flakes, L.glass, dt, cfg, env);
            ctx.restore();
            // Inside: the fire and its light on the walls, then every bulb.
            if (cfg.xmasFire !== false) {
                const flick = X.flicker(n), R = Math.max(w, h) * 0.5;
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, 0, w, h);
                ctx.rect(s.x, s.y, s.w, s.h);
                ctx.clip('evenodd');
                ctx.globalAlpha = 0.05 + flick * 0.1;
                ctx.drawImage(X.glow('255, 150, 70'), L.fire.x - R, L.fire.y - R * 0.9, R * 2, R * 1.8);
                ctx.restore();
                ctx.save();
                ctx.beginPath(); ctx.rect(L.opening.x, L.opening.y, L.opening.w, L.opening.h); ctx.clip();
                X.fire(ctx, L.fire, n);
                ctx.restore();
            }
            X.shine(ctx, L.bulbs, cfg, t, env.motion, false, 4.6);
            if (L.controls) X.drawKeys(ctx, L.controls, env);
            dim.draw(ctx, t, env, s);
            if (dim.busy(t)) return 33;
            return env.motion ? X.STEP - (t % X.STEP) + 1 : Infinity;
        },
        idle(ctx, L, env, kind) { X.idle(ctx, L.screen, kind, 'den'); },
        cue(ctx, text, L) {
            JellyfinFrames.drawCue(ctx, text, L.screen, { font: '600 {size}px system-ui, sans-serif', color: '#fff', box: 'rgba(0, 0, 0, 0.6)', bottom: 0.07 });
        },
    });
})();
