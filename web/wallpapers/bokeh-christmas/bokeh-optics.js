// Bokeh optics (SPEC §10.47): a thin lens, out of focus, as pure functions
// and one sprite baker. Shared: Bokeh Christmas loads it, and so can any
// wallpaper that wants lights out of focus (the catalog lists this file in
// its `scripts`). No DOM until a Baker bakes, so the unit tests run the rest
// in a Node vm (tools/bokeh-christmas.test.mjs).
//
// The model. A point light at distance d, with the lens focused at s, focal
// length f and f-number N, images as a blur disc ("circle of confusion") of
// diameter c = (f² / N) · |d − s| / (d · (s − f)) on the sensor. A full-frame
// sensor's diagonal (43.2 mm) is mapped onto the screen's diagonal, so a 50 mm
// lens frames like a 50 mm lens on any shape of screen. The disc takes the
// shape of the aperture (round, or the polygon its blades make), dims as it
// grows (the same light over a bigger area), and toward the frame's edges is
// cut by the lens barrel into a cat's eye. Front of focus its rim fringes
// warm, behind focus cool (longitudinal chromatic aberration; real lenses
// fringe magenta and green, softened here to amber and teal).
//
// Units: metres for the world, CSS or device px for the screen, as noted.

(function (root) {
    'use strict';

    const TAU = Math.PI * 2;
    const SENSOR_DIAG = 0.0432;              // a full-frame sensor's diagonal, m
    const SHAPES = ['round', 'hexagon', 'octagon', 'snowflake', 'star', 'tree'];
    const BLADES = { hexagon: 6, octagon: 8 };
    // Device-px radii sprites are baked at: geometric steps, so a disc is
    // never drawn more than 18% away from a baked size, and capped, so a
    // huge disc is a modest sprite scaled up (its edge softens, as a real
    // one's does).
    const BUCKETS = [];
    for (let r = 6; r < 176; r *= 1.18) BUCKETS.push(+r.toFixed(2));
    const BUCKET_MAX = BUCKETS[BUCKETS.length - 1];
    // Cat's-eye steps: the clipping circle's offset, as a share of the radius.
    const EYE_STEPS = [0, 0.14, 0.28, 0.42];
    const EYE_ANGLES = 12;                   // directions baked for shaped apertures

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    // ---- The lens ------------------------------------------------------------------------------

    // Pixels per unit of tan(angle): what a lens of `focal` metres makes of a
    // W×H screen. A world point (X, Y, Z) lands focalPx · X / Z from the centre.
    const focalPx = (focal, W, H) => focal / SENSOR_DIAG * Math.hypot(W, H);

    // The blur disc's diameter on the sensor, metres. lens = { focus, focal, fnumber }.
    function coc(depth, lens) {
        const f = lens.focal, s = Math.max(lens.focus, f * 1.001), d = Math.max(depth, 1e-4);
        return f * f / lens.fnumber * Math.abs(d - s) / (d * (s - f));
    }
    // …and on a W×H screen, px.
    const cocPx = (depth, lens, W, H) => coc(depth, lens) / SENSOR_DIAG * Math.hypot(W, H);
    // The disc's radius in px, never below `floor`: however near focus comes,
    // nothing ever resolves (the floor adds in quadrature, so it's smooth).
    const discRadius = (depth, lens, W, H, floor = 0) => Math.hypot(cocPx(depth, lens, W, H) / 2, floor);
    // In front of the focus (−1) or behind it (+1): which way the rim fringes.
    const side = (depth, focus) => depth < focus ? -1 : 1;

    // Brightness of a disc of radius r against one of rRef: the same light
    // spread wider is dimmer. A true 1/r² makes big discs vanish, where in a
    // photograph a bright bulb still clips; the exponent softens it.
    const energy = (r, rRef, exponent = 1.25, min = 0.05) => clamp(Math.pow(rRef / Math.max(r, 1e-3), exponent), min, 1);

    // ---- The aperture --------------------------------------------------------------------------

    // The aperture's outline as unit points (the farthest exactly 1 from the
    // centre), counter-clockwise from the top. Blades make a polygon whose
    // sides bow out a little (`roundness` toward a circle, as stopped-down
    // blades do). o = { rotation (rad), roundness, samples }.
    function aperture(shape, o = {}) {
        const rot = o.rotation || 0;
        const pts = [];
        const at = (r, a) => { const t = a + rot; pts.push([r * Math.sin(t), -r * Math.cos(t)]); };
        if (shape === 'hexagon' || shape === 'octagon') {
            const n = BLADES[shape], k = o.roundness ?? 0.18, samples = o.samples || n * 12;
            const apothem = Math.cos(Math.PI / n);
            for (let i = 0; i < samples; i++) {
                const a = i / samples * TAU;
                const local = ((a % (TAU / n)) + TAU / n) % (TAU / n) - Math.PI / n;
                const poly = apothem / Math.cos(local);
                at(poly + (1 - poly) * k, a);
            }
        } else if (shape === 'star') {
            // Five points, straight-edged (a cut-card bokeh filter).
            const inner = 0.42;
            for (let i = 0; i < 10; i++) at(i % 2 ? inner : 1, i / 10 * TAU);
        } else if (shape === 'snowflake') {
            // Six arms, each with a pair of side branches, as one outline:
            // up one side of an arm to its tip, down the other, on to the next.
            const arm = 0.13, bAt = 0.55, bLen = 0.32;
            const local = [[arm * 0.9, 0.18], [arm * 0.55, bAt - 0.06], [bLen * 0.82, bAt + 0.12], [bLen * 0.7, bAt + 0.24], [arm * 0.5, bAt + 0.1], [arm * 0.45, 0.96], [0, 1]];
            const half = [...local.map(([x, y]) => [-x, y]), ...local.slice(0, -1).reverse()];
            for (let k = 0; k < 6; k++) {
                // x across the arm, y along it; turned to the arm's angle.
                for (const [x, y] of half) at(Math.min(1, Math.hypot(x, y)), k / 6 * TAU + Math.atan2(x, y));
            }
        } else if (shape === 'tree') {
            // A little fir: three tiers and a trunk (a Christmas bokeh filter).
            const outline = [[0, -1], [0.34, -0.45], [0.18, -0.45], [0.55, 0.12], [0.3, 0.12], [0.72, 0.62], [0.12, 0.62], [0.12, 0.92], [-0.12, 0.92], [-0.12, 0.62], [-0.72, 0.62], [-0.3, 0.12], [-0.55, 0.12], [-0.18, -0.45], [-0.34, -0.45]];
            const far = Math.max(...outline.map(([x, y]) => Math.hypot(x, y)));
            const c = Math.cos(rot), s = Math.sin(rot);
            for (const [x, y] of outline) pts.push([(x * c - y * s) / far, (x * s + y * c) / far]);
        } else {
            const samples = o.samples || 64;
            for (let i = 0; i < samples; i++) at(1, i / samples * TAU);
        }
        return pts;
    }

    // Shoelace area of an outline (a unit circle is π).
    function area(pts) {
        let a = 0;
        for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; }
        return Math.abs(a) / 2;
    }

    // ---- Vignetting ----------------------------------------------------------------------------

    // Optical vignetting: off axis, the lens barrel cuts the disc with a
    // second circle of the same radius, offset toward the frame's centre, so
    // discs near the edges become cat's eyes, long across the radius. Returns
    // the offset as a share of the radius and its direction (from the disc
    // toward the centre). amount 0 is a perfect lens.
    function catsEye(x, y, W, H, amount) {
        const dx = x - W / 2, dy = y - H / 2;
        const t = Math.hypot(dx, dy) / (Math.hypot(W, H) / 2);
        const d = clamp(amount * 0.5 * Math.pow(t, 1.6), 0, 0.6);
        return { d, angle: Math.atan2(-dy, -dx) };
    }
    // The nearest baked step for an offset, 0 (none) to 3.
    function eyeLevel(d) {
        let best = 0;
        for (let i = 1; i < EYE_STEPS.length; i++) if (Math.abs(EYE_STEPS[i] - d) < Math.abs(EYE_STEPS[best] - d)) best = i;
        return best;
    }
    // Natural vignetting (cos⁴): a disc's brightness by where it is, 1 at the centre.
    const falloff = (x, y, W, H, amount = 0.35) => 1 - amount * Math.min(1, Math.pow(Math.hypot(x - W / 2, y - H / 2) / (Math.hypot(W, H) / 2), 2));

    // ---- Sprites -------------------------------------------------------------------------------

    // The baked radius for a disc of r device px: the smallest bucket that
    // holds it (a sprite is drawn shrunk, never much grown), capped.
    function bucket(r) {
        for (const b of BUCKETS) if (b >= r) return b;
        return BUCKET_MAX;
    }

    const rgb = hex => { const n = parseInt(String(hex).slice(1), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${+a.toFixed(4)})`;
    const WHITE = [255, 255, 255], HOT = [255, 236, 196];   // a filament's white is warm: a red's heart goes amber, never pink
    const AMBER = [255, 156, 48], TEAL = [64, 205, 214];

    // The rim's fringe for a colour: amber in front of focus, teal behind.
    function fringe(hex, sideOf) {
        return mix(rgb(hex), sideOf < 0 ? AMBER : TEAL, 0.7);
    }

    // The disc's brightness from centre (0) to rim (1), as gradient stops:
    // nearly flat, a little brighter toward the rim ("soap bubble", from
    // spherical aberration), the brightest just inside the edge.
    function profile(bubble = 0.4) {
        const b = clamp(bubble, 0, 1);
        return [[0, 0.82 - 0.32 * b], [0.6, 0.84 - 0.28 * b], [0.85, 0.86 - 0.12 * b], [0.95, 0.95], [1, 1]];
    }

    // Onion rings (from a moulded aspheric element): faint concentric
    // ripples, [radius share, ±brightness] pairs, strongest mid-disc.
    function onionRings(amount = 0.3, n = 6) {
        const out = [];
        for (let i = 0; i < n; i++) {
            const t = 0.18 + 0.7 * i / (n - 1);
            out.push([t, (i % 2 ? -1 : 1) * amount * 0.09 * Math.sin(Math.PI * (0.25 + 0.75 * t))]);
        }
        return out;
    }

    // ---- The baker -----------------------------------------------------------------------------

    // Bakes disc sprites once, per (colour, size bucket, fringe side,
    // cat's-eye step and direction), and draws them. A sprite that isn't
    // baked yet is stood in for by the nearest size that is, and queued:
    // pump(ms) bakes from the queue within a budget, so a focus pull across
    // many sizes never stalls a frame. Draw with ctx.globalCompositeOperation
    // = 'screen' (a soft shoulder: piled-up discs bloom toward white rather
    // than clip) or 'lighter' (light simply adding, as on a sensor).
    //
    // o = { shape, rotation (rad), roundness, bubble 0..1, onion 0..1,
    //       fringe 0..1, halo 0..1 (glow past the edge, default 0.5),
    //       make(w, h) → canvas (default: a DOM canvas) }
    class Baker {
        constructor(o = {}) {
            this.o = { shape: 'round', rotation: 0, bubble: 0.4, onion: 0.3, fringe: 0.5, halo: 0.5, ...o };
            this.make = o.make || ((w, h) => { const c = root.document.createElement('canvas'); c.width = w; c.height = h; return c; });
            this.outline = aperture(this.o.shape, { rotation: this.o.rotation, roundness: this.o.roundness });
            this.round = this.o.shape === 'round';
            this.sprites = new Map();
            this.queue = new Map();
            this.stats = { baked: 0, standIns: 0 };
        }

        key(colour, b, sideOf, level, dir) { return `${colour}|${b}|${sideOf < 0 ? 'f' : 'b'}|${level}|${dir}`; }

        // The sprite for a disc: { c, R, pad, rot } (rot: the turn to draw it
        // at). eye = { d, angle } from catsEye, or null.
        sprite(colour, r, sideOf, eye, now = false) {
            const b = bucket(r);
            const level = eye ? eyeLevel(eye.d) : 0;
            // Round discs are the same at any turn: one sprite, turned to
            // face the centre. Shaped ones keep their blades upright and
            // bake the cut in one of twelve directions.
            let dir = 0, rot = 0;
            if (level) {
                if (this.round) rot = eye.angle;
                else dir = ((Math.round(eye.angle / (TAU / EYE_ANGLES)) % EYE_ANGLES) + EYE_ANGLES) % EYE_ANGLES;
            }
            const k = this.key(colour, b, sideOf, level, dir);
            let s = this.sprites.get(k);
            if (s) return { s, rot };
            if (now) { s = this.bake(colour, b, sideOf, level, dir); this.sprites.set(k, s); return { s, rot }; }
            if (!this.queue.has(k)) this.queue.set(k, [colour, b, sideOf, level, dir]);
            // A stand-in: the nearest baked size of this look, else of no cut.
            this.stats.standIns++;
            for (const lv of level ? [level, 0] : [0]) {
                const i = BUCKETS.indexOf(b);
                for (let step = 1; step < BUCKETS.length; step++) {
                    for (const j of [i - step, i + step]) {
                        if (j < 0 || j >= BUCKETS.length) continue;
                        const alt = this.sprites.get(this.key(colour, BUCKETS[j], sideOf, lv, lv === level ? dir : 0));
                        if (alt) return { s: alt, rot: lv === level ? rot : 0 };
                    }
                }
            }
            s = this.bake(colour, b, sideOf, level, dir);
            this.queue.delete(k);
            this.sprites.set(k, s);
            return { s, rot };
        }

        // Bake from the queue for up to `ms`; how many are still waiting.
        pump(ms = 3, clock = () => (root.performance ? root.performance.now() : Date.now())) {
            const until = clock() + ms;
            for (const [k, args] of this.queue) {
                this.sprites.set(k, this.bake(...args));
                this.queue.delete(k);
                if (clock() > until) break;
            }
            return this.queue.size;
        }

        clear() { this.sprites.clear(); this.queue.clear(); }

        // Draw a disc of radius r (device px) centred at x, y (device px).
        draw(ctx, colour, x, y, r, alpha, sideOf = 1, eye = null) {
            if (alpha <= 0.003 || r <= 0) return;
            const { s, rot } = this.sprite(colour, r, sideOf, eye);
            const k = r / s.R, half = (s.R + s.pad) * k;
            ctx.globalAlpha = Math.min(1, alpha);
            if (rot) {
                const c = Math.cos(rot) * k, sn = Math.sin(rot) * k;
                ctx.setTransform(c, sn, -sn, c, x, y);
                ctx.drawImage(s.c, -(s.R + s.pad), -(s.R + s.pad));
                ctx.setTransform(1, 0, 0, 1, 0, 0);
            } else {
                ctx.drawImage(s.c, x - half, y - half, half * 2, half * 2);
            }
        }

        // One sprite. Every band of brightness follows the aperture's own
        // outline (a circular gradient on a hexagon lights its corners and
        // not its sides, which reads as the facets of a cube), built from
        // fills of the outline at shrinking scales:
        //  - the disc: full at the rim, dimming inward to an even heart
        //    (`profile`), its very edge anti-aliased over a pixel or two;
        //  - a band of fringe colour just inside the edge;
        //  - faint onion rings (circles: they come from the glass);
        //  - halation: a soft glow past the edge, as bright light blooms in a lens;
        //  - off axis, the cat's eye: a soft-edged circle cuts it to a lemon.
        bake(colour, R, sideOf, level, dir) {
            this.stats.baked++;
            const o = this.o, col = rgb(colour), pts = this.outline;
            const haloK = 1 + 0.3 * (o.halo ?? 0.5);
            const pad = Math.ceil(R * (haloK - 1)) + 2, S = Math.ceil(2 * (R + pad)), C = S / 2;
            const trace = (g, k) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(C + x * R * k, C + y * R * k) : g.moveTo(C + x * R * k, C + y * R * k)); g.closePath(); };
            const soft = Math.min(0.1, Math.max(1.2 / R, this.round ? 0.012 : 0.06));   // a card cut-out's edge is softer than blades'
            // The mask: the outline at full, softened over its last `soft`.
            const m = this.make(S, S), mg = m.getContext('2d');
            mg.fillStyle = '#fff';
            mg.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 4; i++) { mg.globalAlpha = 0.25; trace(mg, 1 - soft * (i + 0.5) / 4); mg.fill(); }
            // …dimmed inward along the outline: each smaller fill takes off
            // the step from one level of the profile to the next.
            const stops = profile(o.bubble), level01 = t => { for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [t0, a0] = stops[i - 1], [t1, a1] = stops[i]; return a0 + (a1 - a0) * (t - t0) / (t1 - t0); } return stops[stops.length - 1][1]; };
            const top = level01(1 - soft);
            mg.globalCompositeOperation = 'destination-out';
            let prev = 1;
            for (let k = 1 - soft; k > 0.02; k -= 0.025) {
                const next = level01(Math.max(0, k - 0.025)) / top;
                const cut = 1 - next / prev;
                if (cut > 0.0005) { mg.globalAlpha = Math.min(1, cut); trace(mg, k - 0.0125); mg.fill(); }
                prev = next;
            }
            // Onion rings: faint, alternating.
            if (o.onion > 0 && R >= 14) {
                for (const [t, a] of onionRings(o.onion)) {
                    mg.globalCompositeOperation = a > 0 ? 'lighter' : 'destination-out';
                    mg.globalAlpha = Math.abs(a) * 0.8;
                    mg.lineWidth = Math.max(1, R * 0.05);
                    mg.strokeStyle = '#fff';
                    mg.beginPath(); mg.arc(C, C, R * t, 0, TAU); mg.stroke();
                }
            }
            mg.globalAlpha = 1;
            mg.globalCompositeOperation = 'source-over';
            // The colour: saturated, a touch of warm white at the heart, and
            // the fringe as a band of fills just inside the edge.
            const c = this.make(S, S), g = c.getContext('2d');
            const grad = g.createRadialGradient(C, C, 0, C, C, R);
            grad.addColorStop(0, css(mix(col, HOT, 0.14), 1)); grad.addColorStop(0.6, css(mix(col, HOT, 0.04), 1)); grad.addColorStop(1, css(col, 1));
            g.fillStyle = grad;
            g.fillRect(0, 0, S, S);
            if (o.fringe > 0) {
                const band = this.make(S, S), bg = band.getContext('2d');
                bg.fillStyle = css(fringe(colour, sideOf), 1);
                trace(bg, 1.02); bg.fill();
                bg.globalCompositeOperation = 'destination-out';
                for (let i = 0; i < 3; i++) { bg.globalAlpha = 0.34; trace(bg, 0.955 - i * 0.012); bg.fill(); }
                g.globalAlpha = 0.8 * o.fringe;
                g.drawImage(band, 0, 0);
                g.globalAlpha = 1;
            }
            g.globalCompositeOperation = 'destination-in';
            g.drawImage(m, 0, 0);
            // Halation behind the disc: the outline swelling past the edge, faint.
            if (haloK > 1.001) {
                const h = this.make(S, S), hg = h.getContext('2d');
                hg.fillStyle = css(mix(col, HOT, 0.1), 1);
                hg.globalCompositeOperation = 'lighter';
                const n = 8;
                for (let i = 0; i < n; i++) { hg.globalAlpha = 0.022 * (o.halo ?? 0.5) * 2; trace(hg, 1 + (haloK - 1) * (i + 1) / n); hg.fill(); }
                g.globalCompositeOperation = 'destination-over';
                g.drawImage(h, 0, 0);
            }
            // The cat's eye: a second circle, offset toward the frame's centre
            // (along +x for a round disc, turned when drawn; else baked in its
            // direction, `dir` of twelve, the angle measured as catsEye's),
            // its edge soft so the lemon is smooth.
            if (level) {
                const off = EYE_STEPS[level] * R, a = this.round ? 0 : dir / EYE_ANGLES * TAU;
                const ex = C + Math.cos(a) * off, ey = C + Math.sin(a) * off;
                const eg = g.createRadialGradient(ex, ey, 0, ex, ey, R * 1.06);
                eg.addColorStop(0, '#fff'); eg.addColorStop(0.93, '#fff'); eg.addColorStop(1, 'rgba(255,255,255,0)');
                g.globalCompositeOperation = 'destination-in';
                g.fillStyle = eg;
                g.fillRect(0, 0, S, S);
            }
            g.globalCompositeOperation = 'source-over';
            return { c, R, pad };
        }
    }

    root.BokehOptics = {
        SENSOR_DIAG, SHAPES, BLADES, BUCKETS, BUCKET_MAX, EYE_STEPS, EYE_ANGLES,
        focalPx, coc, cocPx, discRadius, side, energy,
        aperture, area, catsEye, eyeLevel, falloff,
        bucket, fringe, profile, onionRings, rgb, mix,
        Baker,
    };
})(globalThis);
