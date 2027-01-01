// ============================================================================
// Sky Kitchen — authentic 1990 3/4 isometric 64x64 pixel-art sprite baker
// (SPEC §10.58).
//
// Procedurally bakes crisp 64x64 256-color Mac pixel art matching the iconic
// 1990 After Dark Flying Toasters perspective and shading:
//   - Plump 3/4 downward-left isometric rounded chrome toaster with olive-dark
//     metal end-panel, black push-down lever, dual glowing orange-rimmed top
//     bread slots, curved reflective silver flank with dynamic cast wing shadow,
//     and 4-frame ping-pong feathered white wings (plus far wing peeking over
//     the top-left chrome ridge on upstrokes).
//   - Flat diamond-oriented 3D isometric toast slices with thick browned crust
//     sides and Bayer-dithered center shading controlled by Toast Darkness.
//   - Matching 3/4 isometric Baby Toasterettes, winged diner mugs, waffles &
//     croissants for the expanded Sky Kitchen cast.
// ============================================================================

const SkyKitchenArt = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const BAYER4 = [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5],
    ];

    const MUG_PALETTES = [
        { body: '#e9eff7', shade: '#a5b5c9', hi: '#ffffff', rim: '#4373ba' },
        { body: '#d94848', shade: '#8a2323', hi: '#ff9696', rim: '#f8e6d0' },
        { body: '#49a89a', shade: '#24665d', hi: '#94e6da', rim: '#fff5e4' },
        { body: '#e8ae43', shade: '#9e6916', hi: '#ffe092', rim: '#5e3412' },
    ];

    function makeCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    function lerpRgb(a, b, t) {
        const k = t < 0 ? 0 : t > 1 ? 1 : t;
        return [
            Math.round(a[0] + (b[0] - a[0]) * k),
            Math.round(a[1] + (b[1] - a[1]) * k),
            Math.round(a[2] + (b[2] - a[2]) * k),
        ];
    }

    // Crisp feathered white wing drawn in 4 authentic ping-pong poses anchored mid-flank:
    //   frame 0: swept high up-right    frame 1: outstretched back-right
    //   frame 2: angled down-right      frame 3: swept low down-right below body
    function drawFeatheredWing(g, ox, oy, frame, scale = 1.0) {
        g.save();
        g.translate(ox, oy);
        g.scale(scale, scale);

        const configs = [
            // 0: high swept up-back (iconic apex pose)
            { angle: -0.78, len: 29, width: 13, bend: -4, feathers: 6 },
            // 1: outstretched horizontal back
            { angle: -0.14, len: 30, width: 12.5, bend: -2, feathers: 6 },
            // 2: mid downstroke sweeping across flank
            { angle: 0.34, len: 28, width: 11.5, bend: 3, feathers: 5 },
            // 3: full downward power stroke extending past lower-right base
            { angle: 0.72, len: 27, width: 12.5, bend: 5, feathers: 6 },
        ];
        const cfg = configs[frame % 4];
        g.rotate(cfg.angle);

        // Soft cool-gray wing shadow/silhouette border
        g.fillStyle = '#8b94a0';
        g.beginPath();
        g.moveTo(-2, -cfg.width * 0.42);
        g.quadraticCurveTo(cfg.len * 0.55, -cfg.width * 0.65 + cfg.bend * 0.2, cfg.len + 2, -2);
        g.quadraticCurveTo(cfg.len * 0.72, cfg.width * 0.68, -2, cfg.width * 0.46);
        g.closePath();
        g.fill();

        // Main bright snowy-white wing body
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.moveTo(-1, -cfg.width * 0.36);
        g.quadraticCurveTo(cfg.len * 0.52, -cfg.width * 0.58 + cfg.bend * 0.2, cfg.len + 1, -1.5);
        g.quadraticCurveTo(cfg.len * 0.68, cfg.width * 0.45, -1, cfg.width * 0.36);
        g.closePath();
        g.fill();

        // Layered primary feather tips along trailing edge (classic pixel-art scalloped plumes!)
        for (let i = 0; i < cfg.feathers; i++) {
            const frac = i / Math.max(1, cfg.feathers - 1);
            const fx = 6 + frac * (cfg.len - 8);
            const fy = (cfg.width * 0.26) * (1 - frac * 0.55);
            const flen = 8 + (1 - Math.abs(frac - 0.55)) * 5;
            // Subtle silver-gray feather divider line
            g.strokeStyle = '#aeb7c4';
            g.lineWidth = 1.1;
            g.beginPath();
            g.moveTo(fx - 4, fy - 3);
            g.lineTo(fx + flen * 0.75, fy + 2.5);
            g.stroke();
            // White scalloped feather tip
            g.fillStyle = i % 2 === 0 ? '#ffffff' : '#edf2f8';
            g.beginPath();
            g.ellipse(fx + flen * 0.35, fy + 1.5, flen * 0.5, 2.4, 0.25, 0, TAU);
            g.fill();
        }

        // Shoulder joint highlight
        g.fillStyle = '#e2e8f0';
        g.beginPath();
        g.arc(1, 0.5, 3.6, 0, TAU);
        g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(0.5, -0.5, 2.2, 0, TAU);
        g.fill();

        g.restore();
    }

    // Bake one crisp 64x64 3/4 downward-left isometric chrome toaster frame!
    function bakeIsometricToaster(frame, isBaby) {
        const size = 64;
        const c = makeCanvas(size, size);
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = true;

        g.save();
        if (isBaby) {
            g.translate(32, 34);
            g.scale(0.68, 0.68);
            g.translate(-32, -32);
        }

        // 1. Far wing peeking over the top-left chrome ridge on upstrokes (frames 0 and 1!)
        if (frame === 0 || frame === 1) {
            g.save();
            g.translate(16, frame === 0 ? 15 : 18);
            g.rotate(frame === 0 ? -0.95 : -0.68);
            g.fillStyle = '#9aa3b0';
            g.beginPath();
            g.ellipse(5, 0, 12, 5.5, 0, 0, TAU);
            g.fill();
            g.fillStyle = '#ffffff';
            g.beginPath();
            g.ellipse(5, -0.6, 10.5, 4.4, 0, 0, TAU);
            g.fill();
            g.strokeStyle = '#c2cbd6';
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(2, 1); g.lineTo(13, 2);
            g.moveTo(5, -1); g.lineTo(14, 0);
            g.stroke();
            g.restore();
        }

        // 2. Outer dark-olive/black silhouette of the plump 3/4 isometric toaster body
        //    Front-left face (lever end): x ~ 4..18, y ~ 24..56
        //    Curved top deck: arched from (6,24) through (34,11) to (52,20)
        //    Curved front-right chrome flank: x ~ 17..53, y ~ 20..56
        g.fillStyle = '#14160b';
        g.beginPath();
        g.moveTo(5, 29);
        g.quadraticCurveTo(6, 19, 21, 13);
        g.quadraticCurveTo(37, 8, 49, 17);
        g.quadraticCurveTo(54, 22, 53, 35);
        g.quadraticCurveTo(52, 46, 40, 52);
        g.quadraticCurveTo(25, 59, 16, 57);
        g.lineTo(6, 49);
        g.quadraticCurveTo(3, 44, 5, 29);
        g.closePath();
        g.fill();

        // 3. Olive-dark-chrome lower base skirt & front-left end-panel (classic 1990 warm reflective olive metal!)
        const leftGr = g.createLinearGradient(4, 26, 19, 55);
        leftGr.addColorStop(0, '#5a6128');
        leftGr.addColorStop(0.5, '#3f451b');
        leftGr.addColorStop(1, '#26290f');
        g.fillStyle = leftGr;
        g.beginPath();
        g.moveTo(6, 29);
        g.lineTo(17, 36);
        g.lineTo(18, 55);
        g.lineTo(7, 47);
        g.quadraticCurveTo(5, 43, 6, 29);
        g.closePath();
        g.fill();

        // Curved olive-bronze lower rim wrapping beneath the chrome flank
        const skirtGr = g.createLinearGradient(17, 46, 52, 34);
        skirtGr.addColorStop(0, '#3e441a');
        skirtGr.addColorStop(0.55, '#596128');
        skirtGr.addColorStop(1, '#2c3012');
        g.fillStyle = skirtGr;
        g.beginPath();
        g.moveTo(17, 48);
        g.quadraticCurveTo(34, 55, 51, 38);
        g.lineTo(52, 42);
        g.quadraticCurveTo(35, 58, 17, 56);
        g.closePath();
        g.fill();

        // 4. Curved bright-white/silver top chrome crown deck
        const topGr = g.createLinearGradient(8, 22, 48, 18);
        topGr.addColorStop(0, '#d8dee6');
        topGr.addColorStop(0.35, '#ffffff');
        topGr.addColorStop(0.75, '#e8eef5');
        topGr.addColorStop(1, '#b6c0cc');
        g.fillStyle = topGr;
        g.beginPath();
        g.moveTo(6, 28);
        g.quadraticCurveTo(8, 19, 22, 14);
        g.quadraticCurveTo(37, 10, 48, 18);
        g.quadraticCurveTo(50, 21, 46, 24);
        g.quadraticCurveTo(32, 34, 17, 36);
        g.closePath();
        g.fill();

        // 5. Large rounded front-right polished chrome side wall (signature Sunbeam oval mirror curve!)
        const sideGr = g.createRadialGradient(31, 30, 3, 35, 36, 23);
        sideGr.addColorStop(0, '#eef2f6');
        sideGr.addColorStop(0.38, '#bfc7d1');
        sideGr.addColorStop(0.72, '#8d96a2');
        sideGr.addColorStop(1, '#5d656f');
        g.fillStyle = sideGr;
        g.beginPath();
        g.moveTo(17, 36);
        g.quadraticCurveTo(22, 23, 39, 19);
        g.quadraticCurveTo(51, 18, 51, 31);
        g.quadraticCurveTo(51, 44, 38, 50);
        g.quadraticCurveTo(22, 55, 17, 47);
        g.closePath();
        g.fill();

        // Crisp inner bevel highlight rim around the curved chrome flank
        g.strokeStyle = '#e8eef5';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(19, 44);
        g.quadraticCurveTo(21, 25, 39, 21);
        g.quadraticCurveTo(49, 20, 49, 31);
        g.stroke();

        // 6. Dual diagonal bread slots cut into the curved top crown with glowing orange-red inner edge!
        const drawSlot = (x1, y1, x2, y2) => {
            g.lineCap = 'round';
            // Dark recessed bevel rim
            g.strokeStyle = '#4f555e';
            g.lineWidth = 5.4;
            g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
            // Warm glowing orange-red heating coil lining along inner upper lip!
            g.strokeStyle = '#d4420a';
            g.lineWidth = 3.8;
            g.beginPath(); g.moveTo(x1, y1 + 0.4); g.lineTo(x2, y2 + 0.4); g.stroke();
            // Deep pitch-black slot opening
            g.strokeStyle = '#0c0d10';
            g.lineWidth = 2.4;
            g.beginPath(); g.moveTo(x1 + 0.4, y1 + 0.8); g.lineTo(x2 - 0.4, y2 + 0.8); g.stroke();
        };
        drawSlot(14, 24, 35, 15.5);
        drawSlot(19, 28.5, 41, 19.5);

        // 7. Front-left vertical lever channel + black T-shaped push-down handle
        g.fillStyle = '#14170a';
        g.fillRect(10, 34, 3, 15);
        // Black Bakelite push handle knob
        g.fillStyle = '#0a0b0d';
        g.beginPath();
        g.roundRect(7, 34, 8, 5, 2);
        g.fill();
        g.fillStyle = '#484f32';
        g.fillRect(8, 35, 5, 1.5);

        // 8. Soft cast wing shadow onto the curved chrome side (shifts with flap pose!)
        g.fillStyle = 'rgba(20, 26, 32, 0.24)';
        g.beginPath();
        if (frame === 2 || frame === 3) {
            g.ellipse(34, 37, 11, 5, -0.45, 0, TAU);
        } else {
            g.ellipse(34, 39, 9, 4, -0.25, 0, TAU);
        }
        g.fill();

        // 9. Near feathered white wing anchored mid-flank!
        drawFeatheredWing(g, 29, 38, frame, 1.0);

        g.restore();

        // Crisp subtle pixel-art quantization feel: clear tiny alpha fringe < 40
        const img = g.getImageData(0, 0, size, size);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 48) d[i + 3] = 0;
        }
        g.putImageData(img, 0, 0);
        return c;
    }

    // Bake crisp 64x64 3D isometric flat-lying toast slice (exact diamond perspective + Bayer dithering!)
    function bakeIsometricToast(darknessLevel, topping) {
        const size = 64;
        const c = makeCanvas(size, size);
        const g = c.getContext('2d');
        const t = darknessLevel / 4;

        // Toast color ramp matching After Dark's 5 darkness steps
        const rimCol = t < 0.75
            ? lerpRgb([252, 232, 168], [238, 178, 72], t / 0.75)
            : lerpRgb([238, 178, 72], [86, 62, 42], (t - 0.75) / 0.25);
        const midCol = t < 0.55
            ? lerpRgb([244, 212, 134], [202, 128, 36], t / 0.55)
            : lerpRgb([202, 128, 36], [56, 36, 22], (t - 0.55) / 0.45);
        const coreCol = t < 0.55
            ? lerpRgb([234, 194, 108], [134, 68, 12], t / 0.55)
            : lerpRgb([134, 68, 12], [28, 22, 20], (t - 0.55) / 0.45);
        const leftCrust = t < 0.8
            ? lerpRgb([204, 114, 34], [156, 62, 8], t / 0.8)
            : [48, 30, 18];
        const rightCrust = t < 0.8
            ? lerpRgb([124, 64, 14], [78, 32, 4], t / 0.8)
            : [24, 16, 12];

        // Asymmetric 3/4 isometric bread slice basis matching the toaster's perspective:
        // Wider thin slice (thickness 5 px) with a subtle sandwich-loaf rounded crown along the top edge.
        const img = g.createImageData(size, size);
        const d = img.data;
        const setPx = (x, y, rgb) => {
            if (x < 0 || x >= size || y < 0 || y >= size) return;
            const o = (y * size + x) * 4;
            d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255;
        };

        // Forward basis: x = 32 + 23*u - 21*v, y = 29 + 13*u + 11*v  (det = 23*11 - (-21)*13 = 526)
        const isoCoords = (x, y) => {
            const rx = x - 32;
            const ry = y - 29;
            const u = (11 * rx + 21 * ry) / 526;
            const v = (-13 * rx + 23 * ry) / 526;
            return [u, v];
        };

        const inBread = (u, v) => {
            // Subtle bread-slice crown widening along the back-left loaf top (v < -0.35)
            const crownBoost = v < -0.35 ? 0.06 * Math.sin(Math.min(1, (-v - 0.35) / 0.65) * Math.PI) : 0;
            const ax = Math.abs(u) - crownBoost;
            const ay = Math.abs(v);
            if (ax > 0.98 || ay > 0.98) return false;
            const cx = Math.max(0, ax - 0.87);
            const cy = Math.max(0, ay - 0.87);
            return cx * cx + cy * cy <= 0.11 * 0.11;
        };

        // 1. Crisp 5 px 3D crust rim (warm burnt-orange left-front wall, deep brown right-front wall)
        for (let depth = 5; depth >= 1; depth--) {
            for (let y = 8; y < 56; y++) {
                for (let x = 4; x < 60; x++) {
                    const [u, v] = isoCoords(x, y - depth);
                    if (!inBread(u, v)) continue;
                    const isRightWall = u > v;
                    const base = isRightWall ? rightCrust : leftCrust;
                    const shade = depth === 5 ? 0.52 : (1.0 - depth * 0.06);
                    const grain = ((x * 13 + y * 29 + depth * 7) % 5 === 0) ? 0.82 : 1.0;
                    setPx(x, y, [
                        Math.round(base[0] * shade * grain),
                        Math.round(base[1] * shade * grain),
                        Math.round(base[2] * shade * grain),
                    ]);
                }
            }
        }

        // 2. Flat toasted top face with bright golden rim and ordered Bayer dithering toward toasted center
        for (let y = 8; y < 50; y++) {
            for (let x = 4; x < 60; x++) {
                const [u, v] = isoCoords(x, y);
                if (!inBread(u, v)) continue;
                const edgeDist = Math.max(Math.abs(u), Math.abs(v));
                const dist = Math.hypot(u * 1.08, v * 1.08);
                const bayer = (BAYER4[y & 3][x & 3] + 0.5) / 16.0;
                let col;
                if (edgeDist > 0.86) {
                    // Crisp light golden crumb edge right along the crust (front edges brightest)
                    col = (u > 0.72 || v > 0.72) ? lerpRgb(rimCol, [255, 246, 200], 0.35) : rimCol;
                } else if (dist < 0.32 + t * 0.16) {
                    const k = Math.max(0, Math.min(1, (dist - 0.15) / 0.28));
                    col = k > bayer ? midCol : coreCol;
                } else {
                    const k = Math.max(0, Math.min(1, (dist - 0.30) / 0.52));
                    col = k > bayer ? rimCol : midCol;
                }
                setPx(x, y, col);
            }
        }
        g.putImageData(img, 0, 0);

        // 3. Optional isometric melting butter pat or berry jam sitting flat on top
        if (topping === 'butter') {
            g.fillStyle = '#e5b822';
            g.beginPath();
            g.moveTo(31, 22); g.lineTo(39, 27); g.lineTo(31, 32); g.lineTo(23, 27);
            g.closePath();
            g.fill();
            g.fillStyle = '#fff08a';
            g.beginPath();
            g.moveTo(31, 21); g.lineTo(38, 25.5); g.lineTo(31, 30); g.lineTo(24, 25.5);
            g.closePath();
            g.fill();
        } else if (topping === 'jam') {
            g.fillStyle = '#b51d42';
            g.beginPath();
            g.ellipse(31, 27, 10, 6, 0, 0, TAU);
            g.fill();
            g.fillStyle = '#e03660';
            g.beginPath();
            g.ellipse(30.5, 26, 7.5, 4.2, 0, 0, TAU);
            g.fill();
            g.fillStyle = '#ff9cb5';
            g.fillRect(27, 24, 3, 2);
        }

        return c;
    }

    // Matching 3/4 isometric winged retro diner coffee mug (64x64)
    function bakeIsometricMug(frame, paletteIdx) {
        const c = makeCanvas(64, 64);
        const g = c.getContext('2d');
        const pal = MUG_PALETTES[paletteIdx % MUG_PALETTES.length];

        if (frame === 0 || frame === 1) {
            g.save();
            g.translate(18, frame === 0 ? 18 : 21);
            g.rotate(frame === 0 ? -0.9 : -0.6);
            g.fillStyle = '#ffffff';
            g.beginPath(); g.ellipse(4, 0, 10, 4, 0, 0, TAU); g.fill();
            g.restore();
        }

        // Ceramic handle on left-rear
        g.strokeStyle = pal.shade;
        g.lineWidth = 4;
        g.beginPath(); g.arc(16, 36, 7, Math.PI * 0.5, Math.PI * 1.5); g.stroke();

        // Isometric cylinder body
        const bGr = g.createLinearGradient(16, 24, 46, 48);
        bGr.addColorStop(0, pal.hi);
        bGr.addColorStop(0.55, pal.body);
        bGr.addColorStop(1, pal.shade);
        g.fillStyle = bGr;
        g.beginPath();
        g.moveTo(16, 24);
        g.lineTo(16, 44);
        g.ellipse(30, 44, 14, 7, 0, Math.PI, 0, true);
        g.lineTo(44, 24);
        g.closePath();
        g.fill();

        // Top oval rim + dark steaming coffee ellipse
        g.fillStyle = pal.rim;
        g.beginPath(); g.ellipse(30, 24, 14, 7, 0, 0, TAU); g.fill();
        g.fillStyle = '#3b2011';
        g.beginPath(); g.ellipse(30, 24, 11, 5, 0, 0, TAU); g.fill();
        g.fillStyle = '#754424';
        g.beginPath(); g.ellipse(28, 23, 5, 2, 0, 0, TAU); g.fill();

        drawFeatheredWing(g, 31, 35, frame, 0.85);
        return c;
    }

    // Matching 3/4 isometric Belgian waffle & golden croissant (64x64)
    function bakeIsometricWaffle() {
        const c = makeCanvas(64, 64);
        const g = c.getContext('2d');
        // 3D crust rim
        g.fillStyle = '#854912';
        g.beginPath(); g.ellipse(32, 34, 22, 13, 0, 0, TAU); g.fill();
        // Golden top disc
        g.fillStyle = '#e8a43e';
        g.beginPath(); g.ellipse(32, 30, 21, 12, 0, 0, TAU); g.fill();
        // Crisp isometric waffle grid pockets
        g.fillStyle = '#9c5918';
        for (let r = -2; r <= 2; r++) {
            for (let k = -2; k <= 2; k++) {
                const px = 32 + (k - r) * 5.2;
                const py = 30 + (k + r) * 3.0;
                if (((px - 32) / 17) ** 2 + ((py - 30) / 9.5) ** 2 < 1) {
                    g.fillRect(px - 2, py - 1.2, 4, 2.4);
                }
            }
        }
        // Melting square butter pat
        g.fillStyle = '#fff08a';
        g.beginPath();
        g.moveTo(32, 25); g.lineTo(39, 29); g.lineTo(32, 33); g.lineTo(25, 29);
        g.closePath();
        g.fill();
        return c;
    }

    function bakeIsometricCroissant() {
        const c = makeCanvas(64, 64);
        const g = c.getContext('2d');
        g.save();
        g.translate(32, 32);
        g.rotate(-0.35);
        g.fillStyle = '#8c4b14';
        g.beginPath(); g.ellipse(0, 3, 21, 10, 0, Math.PI * 0.9, Math.PI * 2.1); g.fill();
        const segs = [[-13, 2, 7, 5, '#b86820'], [-6, -2, 8, 6, '#dc8b2f'], [2, -3, 9, 7, '#f0a843'], [10, -1, 8, 6, '#d9872b'], [15, 3, 6, 4.5, '#ad5f1b']];
        for (const [x, y, rx, ry, col] of segs) {
            g.fillStyle = col;
            g.beginPath(); g.ellipse(x, y, rx, ry, 0.15, 0, TAU); g.fill();
            g.fillStyle = '#ffd985';
            g.beginPath(); g.ellipse(x - 1, y - ry * 0.35, rx * 0.55, ry * 0.28, 0.15, 0, TAU); g.fill();
        }
        g.restore();
        return c;
    }

    class Renderer {
        constructor() {
            this.toasters = [0, 1, 2, 3].map(f => bakeIsometricToaster(f, false));
            this.babies = [0, 1, 2, 3].map(f => bakeIsometricToaster(f, true));
            this.mugs = MUG_PALETTES.map((_, ci) => [0, 1, 2, 3].map(f => bakeIsometricMug(f, ci)));
            this.toasts = {};
            for (const top of ['plain', 'butter', 'jam']) {
                this.toasts[top] = [0, 1, 2, 3, 4].map(d => bakeIsometricToast(d, top));
            }
            this.croissant = bakeIsometricCroissant();
            this.waffle = bakeIsometricWaffle();
            this.glowSprite = this._makeGlowSprite();
        }

        _makeGlowSprite() {
            const c = makeCanvas(48, 48);
            const g = c.getContext('2d');
            const gr = g.createRadialGradient(24, 24, 2, 24, 24, 24);
            gr.addColorStop(0, 'rgba(255, 214, 128, 0.85)');
            gr.addColorStop(0.5, 'rgba(255, 148, 62, 0.28)');
            gr.addColorStop(1, 'rgba(255, 148, 62, 0)');
            g.fillStyle = gr;
            g.fillRect(0, 0, 48, 48);
            return c;
        }

        draw(ctx, world, { width: W, height: H, config, scrollX = 0.5 }) {
            const backdrop = config.backdrop || 'pitch';
            if (backdrop === 'midnight') {
                const gr = ctx.createLinearGradient(0, 0, 0, H);
                gr.addColorStop(0, '#040614');
                gr.addColorStop(0.65, '#0b1029');
                gr.addColorStop(1, '#141736');
                ctx.fillStyle = gr;
                ctx.fillRect(0, 0, W, H);
            } else {
                ctx.fillStyle = '#000000';
                ctx.fillRect(0, 0, W, H);
            }

            if (backdrop !== 'pitch') {
                const pan = (scrollX - 0.5) * 40;
                for (const s of world.stars) {
                    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(world.time * s.speed + s.phase));
                    ctx.globalAlpha = tw;
                    ctx.fillStyle = s.tint;
                    const sx = ((s.x * W - pan) % W + W) % W;
                    ctx.fillRect(Math.round(sx), Math.round(s.y * H), s.size, s.size);
                }
                ctx.globalAlpha = 1;
            }

            const ps = config.pixelScale || 1.5;
            const darkBucket = Math.max(0, Math.min(4, Math.round((config.toastDarkness ?? 0.55) * 4)));
            const parallaxShift = (scrollX - 0.5) * 60;
            const seq = SkyKitchenLogic.WING_SEQ;

            ctx.imageSmoothingEnabled = false;

            for (const f of world.flyers) {
                const frame = seq[Math.floor(f.flapPhase) % seq.length];
                const sx = Math.round(f.x - parallaxShift * (f.layer + 1) * 0.3);
                const sy = Math.round(f.y);
                const drawScale = f.scale * ps;

                let spr;
                if (f.kind === 'toaster') spr = this.toasters[frame];
                else if (f.kind === 'baby') spr = this.babies[frame];
                else if (f.kind === 'mug') spr = this.mugs[f.mugColor % this.mugs.length][frame];
                else if (f.kind === 'toast') spr = this.toasts[f.topping || 'plain'][darkBucket];
                else if (f.kind === 'croissant') spr = this.croissant;
                else spr = this.waffle;

                const dw = Math.round(spr.width * drawScale);
                const dh = Math.round(spr.height * drawScale);

                if (f.popGlow > 0.02) {
                    ctx.globalAlpha = f.popGlow * 0.85;
                    ctx.drawImage(this.glowSprite, sx - dw * 0.65, sy - dh * 0.65, dw * 1.3, dh * 1.3);
                    ctx.globalAlpha = 1;
                }

                if (f.dir > 0) {
                    ctx.save();
                    ctx.translate(sx, sy);
                    ctx.scale(-1, 1);
                    ctx.drawImage(spr, -dw * 0.5, -dh * 0.5, dw, dh);
                    ctx.restore();
                } else {
                    ctx.drawImage(spr, sx - dw * 0.5, sy - dh * 0.5, dw, dh);
                }
            }

            // Pooled crumbs, steam rings & sparkles
            ctx.imageSmoothingEnabled = true;
            for (const p of world.particles) {
                const a = Math.max(0, 1 - p.age / p.life);
                ctx.globalAlpha = p.kind === 'steam' || p.kind === 'smoke' ? a * 0.38 : a;
                if (p.kind === 'steam' || p.kind === 'smoke') {
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.size, 0, TAU);
                    ctx.stroke();
                } else {
                    ctx.fillStyle = p.color;
                    ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
                }
            }
            ctx.globalAlpha = 1;
        }
    }

    return { Renderer };
})();
