// Kotoba's drawing (SPEC §10.46): the still background, a card face baked
// to its own canvas, and the signs the sign deck is drawn as. Nothing here
// runs per frame: the manager bakes a face once and moves the bitmap.
const KotobaArt = (() => {
    // paper: the card; ink: its writing; soft: small print; accent: romaji,
    // particles, the seal; ground: the wall behind, top to bottom.
    const THEMES = {
        washi: { ground: ['#e9dfc8', '#d8c9a8'], paper: '#fbf6e9', edge: '#cdbd98', ink: '#23201b', soft: '#7a6f5c', accent: '#c2402a',
            pattern: 'rgba(120, 96, 60, 0.10)', shadow: 'rgba(70, 50, 20, 0.35)', fibre: 'rgba(150, 125, 85, 0.22)', vignette: 'rgba(80, 55, 20, 0.30)' },
        indigo: { ground: ['#152444', '#0a1226'], paper: '#1c2f58', edge: '#3a5390', ink: '#f3ecd8', soft: '#9fb0d4', accent: '#e8b64c',
            pattern: 'rgba(150, 180, 240, 0.09)', shadow: 'rgba(0, 0, 0, 0.55)', fibre: 'rgba(160, 185, 240, 0.07)', vignette: 'rgba(0, 0, 10, 0.55)' },
        chalk: { ground: ['#2c4a3e', '#1f372e'], paper: null, edge: 'rgba(240, 240, 228, 0.75)', ink: '#f2f1e6', soft: '#b9c9bd', accent: '#f2d472',
            pattern: 'rgba(235, 240, 230, 0.05)', shadow: null, fibre: 'rgba(235, 240, 230, 0.05)', vignette: 'rgba(0, 10, 5, 0.45)' },
        sumi: { ground: ['#26262a', '#101012'], paper: '#f4f1ea', edge: '#bdb7a8', ink: '#19191b', soft: '#6f6b63', accent: '#b8322a',
            pattern: 'rgba(255, 255, 255, 0.045)', shadow: 'rgba(0, 0, 0, 0.6)', fibre: 'rgba(255, 255, 255, 0.04)', vignette: 'rgba(0, 0, 0, 0.6)' },
    };
    const ACCENTS = { vermilion: '#c2402a', gold: '#d9a534', jade: '#2f9e7a', sky: '#3b8fd0', plum: '#7a4fa0' };

    function theme(config) {
        const base = THEMES[config.theme] || THEMES.washi;
        const accent = config.accent === 'custom' ? config.accentColor : ACCENTS[config.accent];
        return accent ? { ...base, accent } : base;
    }

    // A small seeded generator, so a repaint (a resize) keeps the same paper.
    function seeded(seed) {
        let s = seed >>> 0 || 1;
        return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 4294967296);
    }

    // ---- The background --------------------------------------------------------

    const PATTERNS = {
        // Overlapping wave scales.
        seigaiha(ctx, w, h, r) {
            for (let row = 0, y = 0; y < h + r; row++, y += r / 2) {
                for (let x = row % 2 ? 0 : -r; x < w + r; x += r * 2) {
                    for (const k of [1, 0.72, 0.44]) {
                        ctx.beginPath();
                        ctx.arc(x + r, y + r, r * k, Math.PI, 0);
                        ctx.stroke();
                    }
                }
            }
        },
        // Hemp leaf: six-pointed stars in a triangle grid.
        asanoha(ctx, w, h, r) {
            const dy = r * Math.sqrt(3) / 2;
            ctx.beginPath();
            for (let row = -1, y = -dy; y < h + dy; row++, y += dy) {
                for (let x = (row % 2 ? r / 2 : 0) - r; x < w + r; x += r) {
                    // A triangle pointing up, and its centre joined to each corner.
                    const a = [x, y + dy], b = [x + r, y + dy], c = [x + r / 2, y], m = [x + r / 2, y + dy * 2 / 3];
                    const n = [x + r, y + dy / 3];      // the centre of the triangle pointing down beside it
                    for (const [p, q] of [[a, b], [b, c], [c, a], [a, m], [b, m], [c, m], [c, n], [b, n], [[x + r * 1.5, y], n]]) {
                        ctx.moveTo(p[0], p[1]);
                        ctx.lineTo(q[0], q[1]);
                    }
                }
            }
            ctx.stroke();
        },
        // Seven treasures: circles overlapping by a quarter.
        shippo(ctx, w, h, r) {
            for (let row = 0, y = 0; y < h + r; row++, y += r) {
                for (let x = row % 2 ? r : 0; x < w + r; x += r * 2) {
                    ctx.beginPath();
                    ctx.arc(x, y, r, 0, Math.PI * 2);
                    ctx.stroke();
                }
            }
        },
    };

    // The wall behind the card, painted once per size and look.
    function background(canvas, config, width, height, dpr) {
        const t = theme(config), random = seeded(41);
        canvas.width = Math.max(1, Math.round(width * dpr));
        canvas.height = Math.max(1, Math.round(height * dpr));
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const ground = ctx.createLinearGradient(0, 0, 0, height);
        ground.addColorStop(0, t.ground[0]);
        ground.addColorStop(1, t.ground[1]);
        ctx.fillStyle = ground;
        ctx.fillRect(0, 0, width, height);

        const unit = Math.max(28, Math.min(width, height) / 14);
        if (PATTERNS[config.pattern]) {
            ctx.strokeStyle = t.pattern;
            ctx.lineWidth = Math.max(1, unit / 40);
            PATTERNS[config.pattern](ctx, width, height, unit);
        }
        // Fibres in paper, dust on a board: short strokes at every angle.
        ctx.strokeStyle = t.fibre;
        ctx.lineWidth = 1;
        const strokes = Math.round(width * height / 2600);
        ctx.beginPath();
        for (let i = 0; i < strokes; i++) {
            const x = random() * width, y = random() * height, a = random() * Math.PI, l = 4 + random() * unit * 0.5;
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (random() - 0.5) * 6, y + Math.sin(a) * l * 0.5 + (random() - 0.5) * 6, x + Math.cos(a) * l, y + Math.sin(a) * l);
        }
        ctx.stroke();
        if (config.theme === 'sumi' || config.theme === 'chalk') {
            // Ink wash, or a board wiped with a dusty cloth: broad pale clouds.
            for (let i = 0; i < 14; i++) {
                const x = random() * width, y = random() * height, r = (0.15 + random() * 0.3) * Math.max(width, height);
                const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
                cloud.addColorStop(0, `rgba(255, 255, 255, ${0.025 + random() * 0.03})`);
                cloud.addColorStop(1, 'rgba(255, 255, 255, 0)');
                ctx.fillStyle = cloud;
                ctx.fillRect(x - r, y - r, r * 2, r * 2);
            }
        }
        const reach = Math.hypot(width, height) / 2;
        const vignette = ctx.createRadialGradient(width / 2, height / 2, reach * 0.45, width / 2, height / 2, reach * 1.05);
        vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vignette.addColorStop(1, t.vignette);
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, width, height);
    }

    // ---- Text ------------------------------------------------------------------

    const HAS_JP = /[぀-ヿ㐀-鿿]/;

    // A line as pieces that may be parted: { text, gap (a space before it), particle }.
    function pieces(line, spaces) {
        if (line.marked) return KotobaLogic.tokens(line.marked).map(t => ({ text: t.text, particle: t.particle, gap: t.gap, space: t.gap && spaces }));
        if (line.latin || !HAS_JP.test(line.text)) return line.text.split(' ').map((text, i) => ({ text, gap: i > 0, space: i > 0 }));
        return [{ text: line.text }];
    }

    // Part pieces into `count` rows of about the same width.
    function rows(list, widths, spaceWidth, count) {
        const total = list.reduce((sum, p, i) => sum + widths[i] + (p.space ? spaceWidth : 0), 0);
        const out = [[]];
        let run = 0;
        list.forEach((piece, i) => {
            const w = widths[i] + (piece.space ? spaceWidth : 0);
            if (piece.gap && out.length < count && run + w / 2 > total / count * out.length) out.push([]);
            out.at(-1).push(i);
            run += w;
        });
        return out;
    }

    // Fit one line into a width: its rows and font size. A long sentence
    // takes up to three rows before it shrinks much.
    function fit(ctx, line, font, size, maxWidth, spaces) {
        const list = pieces(line, spaces);
        ctx.font = font(100);
        const widths = list.map(p => ctx.measureText(p.text).width / 100), space = ctx.measureText(' ').width / 100 || 0.3;
        const rowWidth = row => row.reduce((sum, i, k) => sum + widths[i] + (k > 0 && list[i].space ? space : 0), 0);
        let best = null;
        for (let count = 1; count <= 3; count++) {
            const parted = rows(list, widths, space, count);
            const widest = Math.max(...parted.map(rowWidth));
            // More rows must be smaller, or a card of small print would fill up.
            const fitted = Math.min(size * [1, 0.82, 0.68][count - 1], maxWidth / widest);
            if (!best || fitted > best.size * 1.12) best = { size: fitted, parted, rowWidth };
            if (parted.length < count) break;
        }
        return { list, widths, space, ...best };
    }

    // Japanese in a column: one character under another, ー turned on its side.
    function column(ctx, text, x, top, size) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        [...text].forEach((ch, i) => {
            const y = top + size * (i + 0.5) * 1.04;
            if (ch === 'ー') {
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(Math.PI / 2);
                ctx.fillText(ch, 0, 0);
                ctx.restore();
            } else ctx.fillText(ch, x, y);
        });
    }

    // ---- Signs -----------------------------------------------------------------
    // Each paints its plate into (0, 0, w, h) and returns how to write on it:
    // { ink, accent, box: [x, y, w, h] for the text, vertical }.

    function rounded(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
    }

    // Wood: a base colour and darker grain lines along the length.
    function wood(ctx, x, y, w, h, base, grain, vertical, random) {
        ctx.save();
        rounded(ctx, x, y, w, h, Math.min(w, h) * 0.04);
        ctx.fillStyle = base;
        ctx.fill();
        ctx.clip();
        ctx.strokeStyle = grain;
        for (let i = 0; i < 26; i++) {
            ctx.lineWidth = 0.6 + random() * 1.6;
            ctx.globalAlpha = 0.25 + random() * 0.5;
            ctx.beginPath();
            if (vertical) {
                const gx = x + random() * w;
                ctx.moveTo(gx, y);
                ctx.bezierCurveTo(gx + (random() - 0.5) * w * 0.2, y + h * 0.3, gx + (random() - 0.5) * w * 0.2, y + h * 0.7, gx + (random() - 0.5) * w * 0.1, y + h);
            } else {
                const gy = y + random() * h;
                ctx.moveTo(x, gy);
                ctx.bezierCurveTo(x + w * 0.3, gy + (random() - 0.5) * h * 0.2, x + w * 0.7, gy + (random() - 0.5) * h * 0.2, x + w, gy + (random() - 0.5) * h * 0.1);
            }
            ctx.stroke();
        }
        ctx.restore();
    }

    const SIGNS = {
        // The green plate over a way out.
        exit(ctx, w, h) {
            rounded(ctx, 0, h * 0.14, w, h * 0.72, h * 0.05);
            ctx.fillStyle = '#0c8a4d';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = h * 0.018;
            rounded(ctx, h * 0.035, h * 0.175, w - h * 0.07, h * 0.65, h * 0.03);
            ctx.stroke();
            // An arrow to the right, on the right.
            const ax = w * 0.86, ay = h * 0.5, s = h * 0.09;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(ax + s, ay); ctx.lineTo(ax, ay - s); ctx.lineTo(ax, ay - s * 0.4); ctx.lineTo(ax - s * 1.3, ay - s * 0.4);
            ctx.lineTo(ax - s * 1.3, ay + s * 0.4); ctx.lineTo(ax, ay + s * 0.4); ctx.lineTo(ax, ay + s);
            ctx.closePath();
            ctx.fill();
            return { ink: '#ffffff', accent: '#d8f5e4', box: [w * 0.08, h * 0.2, w * 0.68, h * 0.6] };
        },
        // A platform name board: white, a coloured line through it.
        station(ctx, w, h) {
            rounded(ctx, 0, h * 0.1, w, h * 0.8, h * 0.03);
            ctx.fillStyle = '#fafafa';
            ctx.fill();
            ctx.strokeStyle = '#2b2b2b';
            ctx.lineWidth = h * 0.012;
            ctx.stroke();
            ctx.fillStyle = '#1f9d55';
            ctx.fillRect(0, h * 0.7, w, h * 0.075);
            ctx.fillStyle = '#145c33';
            ctx.fillRect(w * 0.5 - h * 0.0375, h * 0.7, h * 0.075, h * 0.075);
            ctx.fillStyle = '#2b2b2b';
            for (const x of [w * 0.2, w * 0.8]) ctx.fillRect(x - h * 0.012, h * 0.9, h * 0.024, h * 0.1);
            return { ink: '#1b1b1b', accent: '#1f7f49', box: [w * 0.06, h * 0.14, w * 0.88, h * 0.54] };
        },
        // The red triangle, point down.
        stop(ctx, w, h) {
            const cx = w / 2, half = h * 0.56, top = h * 0.03, r = h * 0.06;
            ctx.beginPath();
            ctx.moveTo(cx - half + r, top);
            ctx.arcTo(cx + half, top, cx, h * 0.99, r);
            ctx.arcTo(cx, h * 0.99, cx - half, top, r);
            ctx.arcTo(cx - half, top, cx + half, top, r);
            ctx.closePath();
            ctx.fillStyle = '#d2232a';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = h * 0.025;
            ctx.lineJoin = 'round';
            ctx.stroke();
            return { ink: '#ffffff', accent: '#ffd9d9', box: [cx - half * 0.62, h * 0.1, half * 1.24, h * 0.36] };
        },
        // A blue road sign.
        road(ctx, w, h) {
            rounded(ctx, 0, h * 0.12, w, h * 0.76, h * 0.07);
            ctx.fillStyle = '#1556a8';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = h * 0.02;
            rounded(ctx, h * 0.03, h * 0.15, w - h * 0.06, h * 0.7, h * 0.05);
            ctx.stroke();
            return { ink: '#ffffff', accent: '#cfe3ff', box: [w * 0.07, h * 0.2, w * 0.86, h * 0.6] };
        },
        // Yellow, with hazard stripes above and below.
        caution(ctx, w, h) {
            ctx.save();
            rounded(ctx, 0, h * 0.1, w, h * 0.8, h * 0.03);
            ctx.fillStyle = '#f6c915';
            ctx.fill();
            ctx.clip();
            ctx.fillStyle = '#191919';
            const band = h * 0.1;
            for (const y of [h * 0.1, h * 0.9 - band]) {
                for (let x = -band; x < w + band; x += band * 2) {
                    ctx.beginPath();
                    ctx.moveTo(x, y + band); ctx.lineTo(x + band, y); ctx.lineTo(x + band * 2, y); ctx.lineTo(x + band, y + band);
                    ctx.closePath();
                    ctx.fill();
                }
            }
            ctx.restore();
            return { ink: '#191919', accent: '#5a4500', box: [w * 0.06, h * 0.24, w * 0.88, h * 0.52] };
        },
        // White with a red border: something you may not do.
        forbid(ctx, w, h) {
            rounded(ctx, h * 0.02, h * 0.12, w - h * 0.04, h * 0.76, h * 0.04);
            ctx.fillStyle = '#fdfdfb';
            ctx.fill();
            ctx.strokeStyle = '#d2232a';
            ctx.lineWidth = h * 0.045;
            ctx.stroke();
            // The ring and bar, small, at the left.
            const cx = w * 0.15, cy = h * 0.5, r = h * 0.13;
            ctx.lineWidth = h * 0.035;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.moveTo(cx - r * 0.7, cy - r * 0.7);
            ctx.lineTo(cx + r * 0.7, cy + r * 0.7);
            ctx.stroke();
            return { ink: '#c81e25', accent: '#7d1217', box: [w * 0.27, h * 0.2, w * 0.66, h * 0.6] };
        },
        // A wooden board hung in a shop doorway.
        shop(ctx, w, h, random) {
            ctx.strokeStyle = '#5c4630';
            ctx.lineWidth = h * 0.012;
            for (const x of [w * 0.22, w * 0.78]) {
                ctx.beginPath();
                ctx.moveTo(x, h * 0.22);
                ctx.lineTo(w * 0.5 + (x - w * 0.5) * 0.25, 0);
                ctx.stroke();
            }
            wood(ctx, w * 0.03, h * 0.2, w * 0.94, h * 0.68, '#6a4424', '#3d2410', false, random);
            ctx.strokeStyle = 'rgba(30, 14, 4, 0.55)';
            ctx.lineWidth = h * 0.012;
            rounded(ctx, w * 0.03 + h * 0.03, h * 0.23, w * 0.94 - h * 0.06, h * 0.62, h * 0.02);
            ctx.stroke();
            return { ink: '#f6ead2', accent: '#f0c98a', box: [w * 0.1, h * 0.27, w * 0.8, h * 0.54] };
        },
        // A brushed metal plate, a screw in each corner.
        door(ctx, w, h) {
            const x = w * 0.14, pw = w * 0.72, y = h * 0.1, ph = h * 0.8;
            const metal = ctx.createLinearGradient(0, y, 0, y + ph);
            metal.addColorStop(0, '#e2e4e6'); metal.addColorStop(0.45, '#b9bdc2'); metal.addColorStop(0.55, '#cfd3d7'); metal.addColorStop(1, '#9ea3a9');
            rounded(ctx, x, y, pw, ph, h * 0.04);
            ctx.fillStyle = metal;
            ctx.fill();
            ctx.strokeStyle = '#7b8087';
            ctx.lineWidth = h * 0.01;
            ctx.stroke();
            for (const [sx, sy] of [[x + h * 0.07, y + h * 0.07], [x + pw - h * 0.07, y + h * 0.07], [x + h * 0.07, y + ph - h * 0.07], [x + pw - h * 0.07, y + ph - h * 0.07]]) {
                ctx.fillStyle = '#8b9097';
                ctx.beginPath();
                ctx.arc(sx, sy, h * 0.022, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#5d6168';
                ctx.lineWidth = h * 0.006;
                ctx.beginPath();
                ctx.moveTo(sx - h * 0.014, sy - h * 0.014);
                ctx.lineTo(sx + h * 0.014, sy + h * 0.014);
                ctx.stroke();
            }
            return { ink: '#22252a', accent: '#3b4250', box: [x + pw * 0.1, y + ph * 0.14, pw * 0.8, ph * 0.72] };
        },
        // A price tag on a string.
        tag(ctx, w, h) {
            const x = w * 0.1, y = h * 0.14, tw = w * 0.84, th = h * 0.72, nose = th * 0.3;
            ctx.strokeStyle = '#8a7a5c';
            ctx.lineWidth = h * 0.01;
            ctx.beginPath();
            ctx.moveTo(x + nose * 0.55, h * 0.5);
            ctx.bezierCurveTo(x - w * 0.06, h * 0.3, x - w * 0.02, h * 0.1, 0, h * 0.04);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x + nose, y); ctx.lineTo(x + tw, y); ctx.lineTo(x + tw, y + th); ctx.lineTo(x + nose, y + th); ctx.lineTo(x, y + th / 2);
            ctx.closePath();
            ctx.fillStyle = '#fff6c9';
            ctx.fill();
            ctx.strokeStyle = '#d2232a';
            ctx.lineWidth = h * 0.022;
            ctx.lineJoin = 'round';
            ctx.stroke();
            ctx.fillStyle = '#8a7a5c';
            ctx.beginPath();
            ctx.arc(x + nose * 0.6, h * 0.5, h * 0.03, 0, Math.PI * 2);
            ctx.fill();
            return { ink: '#c81e25', accent: '#7d1217', box: [x + nose * 1.1, y + th * 0.14, tw - nose * 1.3, th * 0.72] };
        },
        // A wooden menu slat on the wall, written top to bottom.
        menu(ctx, w, h, random) {
            const sw = h * 0.42, x = w / 2 - sw / 2;
            wood(ctx, x, h * 0.01, sw, h * 0.98, '#e8cf9d', '#b08a4c', true, random);
            ctx.fillStyle = '#4a3a22';
            ctx.beginPath();
            ctx.arc(w / 2, h * 0.055, h * 0.016, 0, Math.PI * 2);
            ctx.fill();
            return { ink: '#1d1812', accent: '#7a4a1c', box: [x, h * 0.12, sw, h * 0.85], vertical: true };
        },
        // A page of a tear-off calendar.
        day(ctx, w, h) {
            const x = w * 0.2, pw = w * 0.6;
            rounded(ctx, x, h * 0.08, pw, h * 0.86, h * 0.025);
            ctx.fillStyle = '#fdfdfb';
            ctx.fill();
            ctx.strokeStyle = '#b9b4a8';
            ctx.lineWidth = h * 0.008;
            ctx.stroke();
            ctx.save();
            rounded(ctx, x, h * 0.08, pw, h * 0.86, h * 0.025);
            ctx.clip();
            ctx.fillStyle = '#c81e25';
            ctx.fillRect(x, h * 0.08, pw, h * 0.2);
            ctx.restore();
            ctx.fillStyle = '#3a3a3a';
            for (const rx of [x + pw * 0.28, x + pw * 0.72]) {
                rounded(ctx, rx - h * 0.014, h * 0.02, h * 0.028, h * 0.13, h * 0.014);
                ctx.fill();
            }
            return { ink: '#1b1b1b', accent: '#c81e25', box: [x + pw * 0.08, h * 0.32, pw * 0.84, h * 0.56] };
        },
        // An enamel plate on a wall or a lamp post.
        plate(ctx, w, h) {
            rounded(ctx, w * 0.06, h * 0.14, w * 0.88, h * 0.72, h * 0.035);
            ctx.fillStyle = '#17513f';
            ctx.fill();
            ctx.strokeStyle = '#f2f0e4';
            ctx.lineWidth = h * 0.016;
            rounded(ctx, w * 0.06 + h * 0.035, h * 0.175, w * 0.88 - h * 0.07, h * 0.65, h * 0.02);
            ctx.stroke();
            return { ink: '#f6f4ea', accent: '#bfe5d2', box: [w * 0.13, h * 0.24, w * 0.74, h * 0.52] };
        },
    };

    // ---- A card face -----------------------------------------------------------

    // How big each role is written, as a share of the card's height.
    const SIZES = { main: 0.4, small: 0.13, kana: 0.15, romaji: 0.105, meaning: 0.115, example: 0.07, readings: 0.075 };
    const GAP = 0.035;

    // Bake one face. `spec`:
    //   { width, height, margin, dpr, config, lines, sign, label, seal, count, jpFont, latinFont }
    // The canvas is (width + 2 margin) × (height + 2 margin) CSS px.
    function face(spec) {
        const { width: w, height: h, margin, dpr, config, lines } = spec;
        const t = theme(config);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((w + margin * 2) * dpr));
        canvas.height = Math.max(1, Math.round((h + margin * 2) * dpr));
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, margin * dpr, margin * dpr);
        const random = seeded(7 + (spec.seed | 0));
        const jp = px => `${config.jpWeight} ${px}px ${spec.jpFont}`;
        const latin = px => `${config.latinWeight} ${px}px ${spec.latinFont}`;
        const fontOf = line => line.latin || !HAS_JP.test(line.text) ? latin : jp;

        let ink = t.ink, soft = t.soft, accent = t.accent, box = [w * 0.07, h * 0.17, w * 0.86, h * 0.72], vertical = false;
        if (spec.sign) {
            // The sign is the card: its shadow on the wall, then the plate.
            const plate = document.createElement('canvas');
            plate.width = Math.round(w * dpr);
            plate.height = Math.round(h * dpr);
            const p = plate.getContext('2d');
            p.setTransform(dpr, 0, 0, dpr, 0, 0);
            const style = (SIGNS[spec.sign] || SIGNS.plate)(p, w, h, random);
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
            ctx.shadowBlur = h * 0.06 * dpr;
            ctx.shadowOffsetY = h * 0.025 * dpr;
            ctx.drawImage(plate, 0, 0, w, h);
            ctx.restore();
            ({ ink, accent, box } = style);
            soft = accent;
            vertical = !!style.vertical;
        } else if (t.paper) {
            ctx.save();
            ctx.shadowColor = t.shadow;
            ctx.shadowBlur = h * 0.09 * dpr;
            ctx.shadowOffsetY = h * 0.035 * dpr;
            rounded(ctx, 0, 0, w, h, h * 0.045);
            ctx.fillStyle = t.paper;
            ctx.fill();
            ctx.restore();
            // A few fibres in the paper, and a ruled border.
            ctx.save();
            rounded(ctx, 0, 0, w, h, h * 0.045);
            ctx.clip();
            ctx.strokeStyle = t.fibre;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let i = 0; i < 34; i++) {
                const x = random() * w, y = random() * h, a = random() * Math.PI, l = 6 + random() * h * 0.08;
                ctx.moveTo(x, y);
                ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
            }
            ctx.stroke();
            ctx.restore();
            ctx.strokeStyle = t.edge;
            ctx.lineWidth = Math.max(1, h * 0.005);
            rounded(ctx, h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06, h * 0.03);
            ctx.stroke();
        } else {
            // Chalk: the card is an outline drawn twice by an unsteady hand.
            ctx.strokeStyle = t.edge;
            ctx.lineCap = 'round';
            for (let pass = 0; pass < 2; pass++) {
                ctx.lineWidth = Math.max(1.5, h * 0.008) * (pass ? 0.6 : 1);
                ctx.globalAlpha = pass ? 0.45 : 0.85;
                const j = () => (random() - 0.5) * h * 0.012;
                rounded(ctx, j(), j(), w + j(), h + j(), h * 0.05);
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
        }

        if (!spec.sign) {
            // The deck's name, the count, and its seal.
            const size = h * 0.055;
            ctx.textBaseline = 'middle';
            if (config.label && spec.label) {
                ctx.textAlign = 'left';
                ctx.fillStyle = soft;
                ctx.font = jp(size);
                ctx.fillText(spec.label, h * 0.075, h * 0.105);
            }
            if (config.label && spec.count) {
                ctx.textAlign = 'left';
                ctx.fillStyle = soft;
                ctx.font = latin(size * 0.85);
                ctx.fillText(spec.count, h * 0.075, h - h * 0.095);
            }
            if (config.seal && spec.seal) {
                const s = h * 0.115, x = w - h * 0.075 - s, y = h * 0.065;
                rounded(ctx, x, y, s, s, s * 0.16);
                if (t.paper) {
                    ctx.fillStyle = accent;
                    ctx.fill();
                    ctx.fillStyle = t.paper;
                } else {
                    ctx.strokeStyle = accent;
                    ctx.lineWidth = Math.max(1.5, h * 0.007);
                    ctx.stroke();
                    ctx.fillStyle = accent;
                }
                ctx.textAlign = 'center';
                const latinSeal = !HAS_JP.test(spec.seal);
                ctx.font = latinSeal ? `700 ${s * 0.46}px ${spec.latinFont}` : `600 ${s * 0.66}px ${spec.jpFont}`;
                ctx.fillText(spec.seal, x + s / 2, y + s * (latinSeal ? 0.53 : 0.54));
            }
        }

        if (vertical) {
            const text = lines[0].text, n = [...text].length;
            const size = Math.min(box[2] * 0.62, box[3] / (n * 1.04)) * Math.min(1.15, config.textSize);
            ctx.fillStyle = ink;
            ctx.font = jp(size);
            column(ctx, text, box[0] + box[2] / 2, box[1] + (box[3] - n * size * 1.04) / 2, size);
            return canvas;
        }

        // Fit every line, then shrink them all together if they overflow.
        const [bx, by, bw, bh] = box;
        const laid = lines.map(line => {
            const size = h * SIZES[line.role] * config.textSize * (line.role === 'main' && (line.latin || !HAS_JP.test(line.text)) ? (line.text.length <= 4 ? 0.8 : 0.5) : 1);
            return { line, font: fontOf(line), ...fit(ctx, line, fontOf(line), size, bw, config.spaces) };
        });
        const tall = () => laid.reduce((sum, l) => sum + l.size * 1.18 * l.parted.length, 0) + h * GAP * (laid.length - 1);
        const over = tall() / bh;
        if (over > 1) for (const l of laid) l.size /= over;
        let y = by + (bh - tall()) / 2;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        for (const l of laid) {
            const colour = l.line.role === 'main' || l.line.role === 'kana' ? ink : l.line.role === 'romaji' ? accent : l.line.role === 'meaning' ? ink : soft;
            ctx.font = l.font(l.size);
            for (const row of l.parted) {
                let x = bx + (bw - l.rowWidth(row) * l.size) / 2;
                row.forEach((i, k) => {
                    const piece = l.list[i];
                    if (k > 0 && piece.space) x += l.space * l.size;
                    ctx.fillStyle = piece.particle && config.particles ? accent : colour;
                    ctx.fillText(piece.text, x, y + l.size * 0.59);
                    x += l.widths[i] * l.size;
                });
                y += l.size * 1.18;
            }
            y += h * GAP;
        }
        return canvas;
    }

    // True when this device can write Japanese: two kanji that a font
    // without them would draw as the same box.
    function hasJapanese(font) {
        const draw = ch => {
            const c = document.createElement('canvas');
            c.width = c.height = 24;
            const x = c.getContext('2d', { willReadFrequently: true });
            x.font = `20px ${font}`;
            x.textBaseline = 'top';
            x.fillText(ch, 2, 2);
            return x.getImageData(0, 0, 24, 24).data;
        };
        const a = draw('山'), b = draw('龍');
        let ink = 0, differ = 0;
        for (let i = 3; i < a.length; i += 4) { ink += a[i] > 0; differ += a[i] !== b[i]; }
        return ink > 10 && differ > 10;
    }

    return { THEMES, ACCENTS, PATTERNS, SIGNS, theme, background, face, fit, pieces, hasJapanese };
})();
