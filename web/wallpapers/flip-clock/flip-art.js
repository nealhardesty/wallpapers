// Flip Clock's art, all drawn in code and baked into sprites when something
// changes (never per frame): the cards, the glyph faces (seven segments as an
// LED, a VFD or an LCD, fourteen for their letters; Nixie tubes; a
// dot-matrix; a CRT), a 5x7 pixel font, pixel weather icons, a moon, and
// lines of text with icons in them.

const FlipArt = (() => {
    'use strict';

    // ---- Colours ---------------------------------------------------------------------

    // ink: the digits; card: the cards (or the panel behind a glyph face); bg: the screen.
    const THEMES = {
        classic: { ink: '#ececec', card: '#1b1b1d', bg: '#000000' },
        noir: { ink: '#ffffff', card: '#000000', bg: '#000000' },
        paper: { ink: '#1f1c18', card: '#ebe4d2', bg: '#000000' },
        amber: { ink: '#ffb000', card: '#1a1206', bg: '#000000' },
        green: { ink: '#3dff7a', card: '#06160b', bg: '#000000' },
        red: { ink: '#ff3b2f', card: '#1a0605', bg: '#000000' },
        ice: { ink: '#bfe6ff', card: '#0b1622', bg: '#000000' },
        cyan: { ink: '#5ff6d8', card: '#03110f', bg: '#000000' },
        nixie: { ink: '#ff8a2a', card: '#100703', bg: '#000000' },
        lcd: { ink: '#1c2618', card: '#8fa37a', bg: '#000000' },
        solari: { ink: '#f4f1e6', card: '#141414', bg: '#000000' },
        mustard: { ink: '#1a1a1a', card: '#e8b931', bg: '#000000' },
    };
    // Each face's own colours, for theme 'auto'.
    const FACE_THEME = { flip: 'classic', solari: 'solari', segment: 'red', vfd: 'cyan', lcd: 'lcd', nixie: 'nixie', dots: 'amber', crt: 'green' };
    // What the dimmer turns things to at night.
    const NIGHT = {
        red: { ink: '#ff2a12', card: '#160402' },
        amber: { ink: '#ff9636', card: '#170b03' },
        candle: { ink: '#ffae5c', card: '#1a0d04' },
    };

    const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
    const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
    const alpha = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; };
    const lum = h => { const [r, g, b] = rgb(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

    // The palette for a config, `night` (0..1) of the way to the dimmer's colours.
    function palette(config, night = 0) {
        const name = config.theme === 'auto' ? FACE_THEME[config.face] || 'classic' : config.theme;
        const base = name === 'custom' ? { ink: config.ink, card: config.card, bg: config.background } : THEMES[name] || THEMES.classic;
        let { ink, card } = base;
        const style = config.dimStyle, to = NIGHT[style];
        if (to && night > 0) {
            // A light card (paper, LCD) goes dark too: at night the ink lights the room, not the card.
            ink = mix(ink, to.ink, night);
            card = mix(card, to.card, night);
        }
        // The brightest white allowed (burn-in): only the ink is capped.
        if (config.inkCap < 1) ink = hex(rgb(ink).map(v => v * config.inkCap));
        // Text on the screen itself: the ink, or on a light card (paper, an LCD) the card's colour.
        const text = lum(card) > lum(ink) + 0.2 ? card : ink;
        return { ink, card, bg: base.bg, text, outline: style === 'outline' && night > 0.5, name };
    }

    // ---- Fonts --------------------------------------------------------------------------

    const FONTS = {
        sans: '"Helvetica Neue", Helvetica, Arial, system-ui, sans-serif',
        condensed: '"Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", "Helvetica Neue", sans-serif',
        rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Varela Round", system-ui, sans-serif',
        serif: 'Didot, "Bodoni 72", "Bodoni MT", Georgia, "Times New Roman", serif',
        mono: 'ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", monospace',
        typewriter: '"American Typewriter", "Courier New", Courier, monospace',
        system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    };
    const fontFor = name => FONTS[name] || FONTS.sans;

    // 5x7, a row a number, the high bit on the left (after the HD44780's ROM).
    const PIXEL = {
        '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14], '2': [14, 17, 1, 2, 4, 8, 31], '3': [31, 2, 4, 2, 1, 17, 14],
        '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14], '6': [6, 8, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8],
        '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 2, 12],
        A: [14, 17, 17, 17, 31, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [28, 18, 17, 17, 17, 18, 28],
        E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
        I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
        M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
        Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
        U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
        Y: [17, 17, 17, 10, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
        ' ': [0, 0, 0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12], ',': [0, 0, 0, 0, 12, 4, 8], ':': [0, 12, 12, 0, 12, 12, 0],
        ';': [0, 12, 12, 0, 12, 4, 8], '-': [0, 0, 0, 31, 0, 0, 0], '+': [0, 4, 4, 31, 4, 4, 0], '/': [0, 1, 2, 4, 8, 16, 0],
        '!': [4, 4, 4, 4, 4, 0, 4], '?': [14, 17, 1, 2, 4, 0, 4], '\'': [12, 4, 8, 0, 0, 0, 0], '"': [10, 10, 10, 0, 0, 0, 0],
        '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8], '%': [24, 25, 2, 4, 8, 19, 3], '°': [12, 18, 18, 12, 0, 0, 0],
        '&': [12, 18, 20, 8, 21, 18, 13], '#': [10, 10, 31, 10, 31, 10, 10], '$': [4, 15, 20, 14, 5, 30, 4], '=': [0, 0, 31, 0, 31, 0, 0],
        '<': [2, 4, 8, 16, 8, 4, 2], '>': [8, 4, 2, 1, 2, 4, 8], '*': [0, 4, 21, 14, 21, 4, 0], '·': [0, 0, 0, 12, 12, 0, 0],
        '_': [0, 0, 0, 0, 0, 0, 31], '@': [14, 17, 1, 13, 21, 21, 14], '[': [14, 8, 8, 8, 8, 8, 14], ']': [14, 2, 2, 2, 2, 2, 14],
        '…': [0, 0, 0, 0, 0, 0, 21], '█': [31, 31, 31, 31, 31, 31, 31],
    };

    // Text as the pixel font sees it: upper case, accents off, dashes and quotes plain. null if any character is missing.
    function pixelText(text) {
        const s = String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
            .replace(/[–—]/g, '-').replace(/[‘’]/g, '\'').replace(/[“”]/g, '"');
        for (const ch of s) if (!PIXEL[ch]) return null;
        return s;
    }

    // ---- Canvases ---------------------------------------------------------------------

    const canvas = (w, h) => {
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w));
        c.height = Math.max(1, Math.round(h));
        return c;
    };

    function round(g, x, y, w, h, r) {
        r = Math.max(0, Math.min(r, w / 2, h / 2));
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + w, y, x + w, y + h, r);
        g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r);
        g.arcTo(x, y, x + w, y, r);
        g.closePath();
    }

    // Pixel-font text at `px` device pixels a dot, from (x, y) at the top left.
    function pixelDraw(g, text, x, y, px, colour) {
        g.fillStyle = colour;
        let cx = x;
        for (const ch of text) {
            const rows = PIXEL[ch] || PIXEL['?'];
            for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (rows[r] & (16 >> c)) g.fillRect(cx + c * px, y + r * px, px, px);
            cx += 6 * px;
        }
    }

    // ---- Cards ---------------------------------------------------------------------------

    // A whole card, w x h device pixels: its body, the text (or a weather
    // icon, or the moon) in the middle, the hinge across the middle.
    // o: { text, font, weight, ink, card, radius (fraction of h), hinge,
    //      outline, solari, fit (fraction of h for the text), seg,
    //      icon ({ icon, night } or { moon }), icons (the icon style),
    //      cap (sit on a capital's baseline, so a comma hangs low as in print) }
    function card(o, w, h) {
        const c = canvas(w, h), g = c.getContext('2d');
        const r = o.radius * h;
        if (o.outline) {
            g.lineWidth = Math.max(1, h * 0.012);
            g.strokeStyle = alpha(o.ink, 0.35);
            round(g, g.lineWidth, g.lineWidth, w - 2 * g.lineWidth, h - 2 * g.lineWidth, r);
            g.stroke();
        } else {
            // Lit from above, a touch darker below the hinge.
            const grad = g.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, mix(o.card, '#ffffff', 0.06));
            grad.addColorStop(0.5, o.card);
            grad.addColorStop(0.5, mix(o.card, '#000000', 0.12));
            grad.addColorStop(1, mix(o.card, '#000000', 0.04));
            g.fillStyle = grad;
            round(g, 0, 0, w, h, r);
            g.fill();
            if (o.solari) {
                // The flap's edge and the pins it hangs on.
                g.fillStyle = alpha('#000000', 0.5);
                g.fillRect(w * 0.03, h * 0.47, w * 0.05, h * 0.06);
                g.fillRect(w * 0.92, h * 0.47, w * 0.05, h * 0.06);
            }
        }
        const text = String(o.text);
        if (o.icon) {
            g.save();
            g.beginPath();
            round(g, 0, 0, w, h, r);
            g.clip();
            iconIn(g, o.icon, w, h, o);
            g.restore();
        } else if (text.trim()) {
            g.save();
            g.beginPath();
            round(g, 0, 0, w, h, r);
            g.clip();
            if (o.seg) segText(g, text, w, h, o);
            else if (o.font === 'pixel') {
                const t = pixelText(text) || text;
                const px = Math.max(1, Math.floor(Math.min(h * o.fit / 7, (w * 0.86) / (t.length * 6 - 1))));
                const tw = (t.length * 6 - 1) * px;
                pixelDraw(g, t, Math.round((w - tw) / 2), Math.round((h - 7 * px) / 2), px, o.ink);
            } else {
                let size = h * o.fit;
                g.font = `${o.weight} ${size}px ${fontFor(o.font)}`;
                const width = g.measureText(text).width;
                if (width > w * 0.86) { size *= w * 0.86 / width; g.font = `${o.weight} ${size}px ${fontFor(o.font)}`; }
                const m = g.measureText(o.cap ? 'H' : text);
                const asc = m.actualBoundingBoxAscent || size * 0.72, desc = m.actualBoundingBoxDescent || 0;
                g.textAlign = 'center';
                g.textBaseline = 'alphabetic';
                const y = h / 2 + (asc - desc) / 2;
                if (o.outline) {
                    g.lineWidth = Math.max(1, size * 0.025);
                    g.strokeStyle = o.ink;
                    g.strokeText(text, w / 2, y);
                } else {
                    g.fillStyle = o.ink;
                    g.fillText(text, w / 2, y);
                }
            }
            g.restore();
        }
        if (o.hinge) {
            const t = Math.max(1, Math.round(h * 0.01));
            g.clearRect(0, Math.round(h / 2 - t / 2), w, t);
            if (!o.outline) {
                // The top flap's shadow on the one below, fading out.
                const sh = g.createLinearGradient(0, h / 2 + t / 2, 0, h / 2 + t / 2 + h * 0.03);
                sh.addColorStop(0, 'rgba(0,0,0,0.28)');
                sh.addColorStop(1, 'rgba(0,0,0,0)');
                g.fillStyle = sh;
                g.fillRect(0, Math.round(h / 2 + t / 2), w, h * 0.03);
            }
        }
        return c;
    }

    // ---- Seven segments ---------------------------------------------------------------------

    const SEGS = { '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', ' ': '' };
    // Fourteen segments, for letters, as alphanumeric LED and VFD displays
    // spelled them: a-f the outside, g and h the middle's halves, i and j the
    // centre's upper and lower stems, k-n the diagonals (k to the top left,
    // l the top right, m the bottom left, n the bottom right).
    const SEG14 = {
        '0': 'abcdeflm', '1': 'bcl', '2': 'abdegh', '3': 'abcdh', '4': 'bcfgh', '5': 'acdfgh', '6': 'acdefgh', '7': 'abc', '8': 'abcdefgh', '9': 'abcdfgh',
        A: 'abcefgh', B: 'abcdhij', C: 'adef', D: 'abcdij', E: 'adefg', F: 'aefg', G: 'acdefh', H: 'bcefgh', I: 'adij', J: 'bcde',
        K: 'efgln', L: 'def', M: 'bcefkl', N: 'bcefkn', O: 'abcdef', P: 'abefgh', Q: 'abcdefn', R: 'abefghn', S: 'acdfgh', T: 'aij',
        U: 'bcdef', V: 'eflm', W: 'bcefmn', X: 'klmn', Y: 'klj', Z: 'adlm',
        '-': 'gh', '+': 'ghij', '/': 'lm', '\\': 'kn', '*': 'ghijklmn', '°': 'abfgh', '\'': 'i', '"': 'bi', '=': 'dgh', '_': 'd',
        '<': 'ln', '>': 'km', '(': 'ln', ')': 'km', '[': 'adef', ']': 'abcd', '$': 'acdfghij', '%': 'cflmgh', '&': 'adeklgn', '?': 'abhj', '@': 'abcdehi',
        ' ': '',
    };

    function segPath(g, seg, w, h, t, wide) {
        const m = t / 2 + w * 0.04, gap = t * 0.12;
        const L = m, R = w - m, T = m, M = h / 2, B = h - m, C = w / 2;
        const H = (x0, x1, y) => { g.moveTo(x0, y); g.lineTo(x0 + t / 2, y - t / 2); g.lineTo(x1 - t / 2, y - t / 2); g.lineTo(x1, y); g.lineTo(x1 - t / 2, y + t / 2); g.lineTo(x0 + t / 2, y + t / 2); g.closePath(); };
        const V = (x, y0, y1) => { g.moveTo(x, y0); g.lineTo(x + t / 2, y0 + t / 2); g.lineTo(x + t / 2, y1 - t / 2); g.lineTo(x, y1); g.lineTo(x - t / 2, y1 - t / 2); g.lineTo(x - t / 2, y0 + t / 2); g.closePath(); };
        // A diagonal: a slim bar between the inside corners of its quarter.
        const D = (x0, y0, x1, y1) => {
            const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, s = t * 0.3, inset = t * 0.75;
            const ax = x0 + ux * inset, ay = y0 + uy * inset, bx = x1 - ux * inset, by = y1 - uy * inset;
            g.moveTo(ax - uy * s, ay + ux * s); g.lineTo(bx - uy * s, by + ux * s); g.lineTo(bx + uy * s, by - ux * s); g.lineTo(ax + uy * s, ay - ux * s); g.closePath();
        };
        if (wide) {
            const S = {
                g: () => H(L + gap, C - gap, M), h: () => H(C + gap, R - gap, M),
                i: () => V(C, T + gap * 3, M - gap), j: () => V(C, M + gap, B - gap * 3),
                k: () => D(L, T, C, M), l: () => D(R, T, C, M), m: () => D(L, B, C, M), n: () => D(R, B, C, M),
            }[seg];
            if (S) return S();
        }
        ({
            a: () => H(L + gap, R - gap, T), g: () => H(L + gap, R - gap, M), d: () => H(L + gap, R - gap, B),
            f: () => V(L, T + gap, M - gap), b: () => V(R, T + gap, M - gap), e: () => V(L, M + gap, B - gap), c: () => V(R, M + gap, B - gap),
        })[seg]();
    }

    // Characters across a card or a cell in seven segments; others in the pixel font.
    function segText(g, text, w, h, o) {
        const n = text.length, cw = Math.min(w * 0.86 / n, h * 0.7 * 0.6), ch = cw / 0.6;
        const x0 = (w - cw * n) / 2, y0 = (h - ch) / 2;
        for (let i = 0; i < n; i++) {
            g.save();
            g.translate(x0 + i * cw + cw * 0.08, y0);
            segGlyph(g, text[i], cw * 0.84, ch, { ...o, ghost: 0.06, skew: 0.06 });
            g.restore();
        }
    }

    // One glyph in a w x h box at the origin: seven segments for the time's
    // digits, fourteen for letters (and for everything, with o.alpha, so a
    // line of text keeps one look). o: { ink, ghost, glow, shadow, skew, alpha }
    function segGlyph(g, chr, w, h, o) {
        const up = String(chr).toUpperCase();
        const wide = o.alpha ? SEG14[up] !== undefined : SEGS[chr] === undefined && SEG14[up] !== undefined;
        const t = w * (wide ? 0.13 : 0.17), lit = wide ? SEG14[up] : SEGS[chr];
        if (lit === undefined) {
            const p = pixelText(chr);
            if (p) { const px = Math.max(1, Math.floor(Math.min(w / 5, h / 7))); pixelDraw(g, p, (w - 5 * px) / 2, (h - 7 * px) / 2, px, o.ink); }
            return;
        }
        g.save();
        if (o.skew) g.transform(1, 0, -o.skew, 1, o.skew * h * 0.5, 0);
        const draw = (segs, style) => {
            g.beginPath();
            for (const s of segs) segPath(g, s, w, h, t, wide);
            g.fillStyle = style;
            g.fill();
        };
        if (o.ghost) draw(wide ? 'abcdefghijklmn' : 'abcdefg', alpha(o.ink, o.ghost));
        if (o.shadow && lit) {
            g.save();
            g.translate(t * 0.3, t * 0.3);
            draw(lit, 'rgba(0,0,0,0.2)');
            g.restore();
        }
        if (lit) {
            if (o.glow) { g.shadowColor = o.ink; g.shadowBlur = t * o.glow; }
            draw(lit, o.ink);
            if (o.glow) { g.shadowBlur = 0; draw(lit, mix(o.ink, '#ffffff', 0.25)); }
        }
        g.restore();
    }

    // ---- Glyph faces: one baked cell per character ------------------------------------------------

    // The cell's width for a height, per face.
    const ASPECT = { segment: 0.6, vfd: 0.6, lcd: 0.6, nixie: 0.58, dots: 0.66, crt: 0.66 };

    // o: { alpha (fourteen segments for every character: lines, AM and PM),
    //      icon, icons } as card()'s.
    function glyph(face, chr, w, h, pal, o = {}) {
        const pad = Math.ceil(h * 0.12);   // room for the glow
        const c = canvas(w + 2 * pad, h + 2 * pad), g = c.getContext('2d');
        g.translate(pad, pad);
        if (o.icon) iconIn(g, o.icon, w, h, { ink: pal.ink, icons: o.icons });
        else if (face === 'nixie') nixie(g, chr, w, h, pal);
        else if (face === 'dots' || face === 'crt') matrix(g, face, chr, w, h, pal);
        else {
            const style = {
                segment: { ghost: 0.07, glow: 0.9, skew: 0.07 },
                vfd: { ghost: 0.08, glow: 1.4, skew: 0 },
                lcd: { ghost: 0.05, shadow: true, skew: 0.05 },
            }[face];
            segGlyph(g, chr, w, h, { ...style, ink: pal.ink, glow: pal.outline ? 0 : style.glow, alpha: o.alpha });
        }
        return { canvas: c, pad };
    }

    // A Nixie tube: the other cathodes dark behind the lit one, the mesh in front, the glow.
    function nixie(g, chr, w, h, pal) {
        g.save();
        round(g, 0, 0, w, h, w * 0.42);
        g.clip();
        const glass = g.createLinearGradient(0, 0, w, 0);
        glass.addColorStop(0, 'rgba(60,50,45,0.55)');
        glass.addColorStop(0.5, 'rgba(25,20,18,0.35)');
        glass.addColorStop(1, 'rgba(60,50,45,0.55)');
        g.fillStyle = glass;
        g.fillRect(0, 0, w, h);
        const size = h * 0.74;
        g.font = `300 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineWidth = Math.max(1, w * 0.025);
        g.strokeStyle = 'rgba(120,100,90,0.18)';
        for (const d of '0123456789') g.strokeText(d, w / 2, h * 0.52);
        if (chr.trim()) {
            g.shadowColor = pal.ink;
            g.shadowBlur = w * 0.22;
            g.lineWidth = Math.max(1, w * 0.045);
            g.strokeStyle = pal.ink;
            g.strokeText(chr, w / 2, h * 0.52);
            g.shadowBlur = 0;
            g.lineWidth = Math.max(1, w * 0.018);
            g.strokeStyle = mix(pal.ink, '#fff3d8', 0.6);
            g.strokeText(chr, w / 2, h * 0.52);
        }
        // The anode mesh: a fine hex grid.
        g.strokeStyle = 'rgba(0,0,0,0.25)';
        g.lineWidth = Math.max(1, w * 0.008);
        const s = w * 0.09;
        g.beginPath();
        for (let y = 0; y < h; y += s * 0.86) for (let x = (Math.round(y / (s * 0.86)) % 2) * s / 2; x < w; x += s) {
            g.moveTo(x, y); g.lineTo(x + s / 2, y);
        }
        g.stroke();
        g.restore();
        // The glass's highlight.
        g.strokeStyle = 'rgba(255,240,225,0.12)';
        g.lineWidth = Math.max(1, w * 0.02);
        round(g, w * 0.02, w * 0.02, w * 0.96, h - w * 0.04, w * 0.4);
        g.stroke();
    }

    // Dot matrix (round LEDs, the unlit ones faint) or a CRT (square phosphor with scanlines).
    function matrix(g, face, chr, w, h, pal) {
        const p = pixelText(chr) || '?';
        const rows = PIXEL[p[0]] || PIXEL['?'];
        const cell = Math.min(w / 5.4, h / 7.4), ox = (w - cell * 5) / 2, oy = (h - cell * 7) / 2;
        for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
            const on = rows[r] & (16 >> c), x = ox + c * cell, y = oy + r * cell;
            if (face === 'dots') {
                g.beginPath();
                g.arc(x + cell / 2, y + cell / 2, cell * 0.38, 0, Math.PI * 2);
                if (on && !pal.outline) { g.shadowColor = pal.ink; g.shadowBlur = cell * 0.6; }
                g.fillStyle = on ? pal.ink : alpha(pal.ink, 0.07);
                g.fill();
                g.shadowBlur = 0;
            } else if (on) {
                if (!pal.outline) { g.shadowColor = pal.ink; g.shadowBlur = cell * 0.8; }
                g.fillStyle = pal.ink;
                g.fillRect(x, y, cell * 0.94, cell * 0.42);
                g.fillRect(x, y + cell * 0.5, cell * 0.94, cell * 0.42);
                g.shadowBlur = 0;
            }
        }
    }

    // ---- Icons -------------------------------------------------------------------------------

    const ICON_COLOURS = { y: '#ffd23a', w: '#eef1f6', g: '#9aa3b2', d: '#5f6878', b: '#4aa8ff', c: '#d4f0ff', l: '#ffe14a', m: '#e8e3c8', f: '#b8bec8' };
    const PARTS = {
        sun: ['....y..y....', '.y........y.', '....yyyy....', '...yyyyyy...', 'y.yyyyyyyy.y', '..yyyyyyyy..', '..yyyyyyyy..', 'y.yyyyyyyy.y', '...yyyyyy...', '....yyyy....', '.y........y.', '....y..y....'],
        moon: ['...mmmm.....', '..mmm.......', '.mmm........', '.mm.........', 'mmm.........', 'mmm.........', 'mmm.........', 'mmmm......m.', '.mmmm....mm.', '.mmmmmmmmm..', '...mmmmmm...', '............'],
        sunSmall: ['y..y..y', '.yyyyy.', '.yyyyy.', 'yyyyyyy', '.yyyyy.', '.yyyyy.', 'y..y..y'],
        moonSmall: ['.mmm..', 'mm....', 'm.....', 'm.....', 'mm...m', '.mmmm.'],
        cloud: ['....www.....', '..wwwwww....', '.wwwwwwwww..', 'wwwwwwwwwww.', 'wwwwwwwwwwww', 'wwwwwwwwwwww', '.gggggggggg.'],
        cloudSmall: ['..www..', '.wwwww.', 'wwwwwww', '.ggggg.'],
        dark: ['....ggg.....', '..gggggg....', '.ggggggggg..', 'ggggggggggg.', 'gggggggggggg', 'gggggggggggg', '.dddddddddd.'],
        drizzle: ['..b.....b...', '............', '.....b.....b', 'b...........', '.......b....'],
        rain: ['.b..b..b..b.', 'b..b..b..b..', '.b..b..b..b.', 'b..b..b..b..', '............'],
        pour: ['bb.bb.bb.bb.', 'b.bb.bb.bb.b', '.bb.bb.bb.bb', 'bb.bb.bb.bb.', 'b.bb.bb.bb.b'],
        snow: ['.c...c...c..', '...c...c...c', 'c...c...c...', '..c...c...c.', '............'],
        sleet: ['.b...c...b..', '...c...b...c', 'b...c...b...', '..c...b...c.', '............'],
        bolt: ['..ll.', '.ll..', 'llll.', '..ll.', '.l...'],
        hail: ['c...........', '..........c.', '...c........', '.........c..', '.c..........'],
        fog: ['............', 'ffffffffff..', '............', '..ffffffffff', '............', 'ffffffffff..', '............', '..ffffffff..', '............', 'ffffffffff..', '............', '............'],
    };

    // A 12x12 grid for a weather kind (WeatherData.kind), as letters.
    function iconRows(kind, night) {
        const grid = Array.from({ length: 12 }, () => Array(12).fill('.'));
        const put = (part, x, y) => PARTS[part].forEach((row, r) => [...row].forEach((ch, c) => {
            if (ch !== '.' && y + r < 12 && x + c < 12) grid[y + r][x + c] = ch;
        }));
        const orb = night ? 'moonSmall' : 'sunSmall';
        switch (kind) {
            case 'clear': put(night ? 'moon' : 'sun', 0, 0); break;
            case 'mostly-clear': put(night ? 'moon' : 'sun', 0, 0); put('cloudSmall', 5, 8); break;
            case 'partly-cloudy': put(orb, 0, 0); put('cloud', 0, 4); break;
            case 'cloudy': put('cloud', 0, 3); break;
            case 'fog': put('fog', 0, 0); break;
            case 'drizzle': put('cloud', 0, 0); put('drizzle', 0, 7); break;
            case 'showers': put(orb, 5, 0); put('cloud', 0, 1); put('rain', 0, 8); break;
            case 'rain': put('cloud', 0, 0); put('rain', 0, 7); break;
            case 'heavy-rain': put('dark', 0, 0); put('pour', 0, 7); break;
            case 'freezing-rain': put('cloud', 0, 0); put('sleet', 0, 7); break;
            case 'snow-showers': put(orb, 5, 0); put('cloud', 0, 1); put('snow', 0, 8); break;
            case 'snow': case 'heavy-snow': put('cloud', 0, 0); put('snow', 0, 7); break;
            case 'thunder': put('dark', 0, 0); put('rain', 0, 7); put('bolt', 4, 7); break;
            case 'hail': put('dark', 0, 0); put('hail', 0, 7); put('bolt', 5, 7); break;
            default: put('cloud', 0, 3);
        }
        return grid.map(r => r.join(''));
    }

    function paintRows(rows, px, colourOf) {
        const c = canvas(rows[0].length * px, rows.length * px), g = c.getContext('2d');
        rows.forEach((row, y) => [...row].forEach((ch, x) => {
            if (ch === '.') return;
            g.fillStyle = colourOf(ch);
            g.fillRect(x * px, y * px, px, px);
        }));
        return c;
    }

    // The moon tonight, lit from the right while waxing: a disc of 11 px.
    function moonRows(phase) {
        const k = Math.cos(2 * Math.PI * phase), rows = [];
        for (let y = 0; y < 11; y++) {
            let row = '';
            for (let x = 0; x < 11; x++) {
                const nx = (x - 5) / 5.3, ny = (y - 5) / 5.3, s = 1 - ny * ny;
                if (nx * nx + ny * ny > 1) { row += '.'; continue; }
                const edge = k * Math.sqrt(Math.max(0, s));
                row += (phase <= 0.5 ? nx > edge : nx < -edge) ? 'm' : 'n';
            }
            rows.push(row);
        }
        return rows;
    }

    // ---- Lines of text ------------------------------------------------------------------------

    const EMOJI = {
        'clear': '☀️', 'mostly-clear': '🌤️', 'partly-cloudy': '⛅', 'cloudy': '☁️', 'fog': '🌫️', 'drizzle': '🌦️', 'rain': '🌧️',
        'heavy-rain': '🌧️', 'freezing-rain': '🧊', 'snow': '🌨️', 'heavy-snow': '❄️', 'showers': '🌦️', 'snow-showers': '🌨️', 'thunder': '⛈️', 'hail': '⛈️',
    };
    const NIGHT_EMOJI = { 'clear': '🌙', 'mostly-clear': '🌙' };

    // A line baked to a canvas `h` device pixels tall. parts: strings and
    // { icon: kind, night } or { moon: phase }; o: { font, ink, icons:
    // 'pixel'|'mono'|'emoji'|'text', sep, upper }. Returns { canvas, w, h }.
    function line(parts, h, o) {
        const sep = o.sep ?? ' · ';
        const pixel = o.font === 'pixel';
        // Pixel text needs every character in the font; a headline in another script falls back to mono.
        const texts = parts.map(p => typeof p === 'string' ? (pixel ? pixelText(p) : (o.upper ? p.toUpperCase() : p)) : p);
        const usePixel = pixel && texts.every(t => t !== null);
        const font = usePixel ? null : `${o.weight || 500} ${Math.round(h * 0.78)}px ${fontFor(pixel ? 'mono' : o.font)}`;
        const px = Math.max(1, Math.floor(h / 9));
        const probe = canvas(1, 1).getContext('2d');
        if (font) probe.font = font;
        const measure = s => usePixel ? (pixelText(s).length * 6 - 1) * px : probe.measureText(s).width;
        const iconW = o.icons === 'text' ? 0 : h * 1.05;
        const pieces = [];
        parts.forEach((p, i) => {
            if (typeof p === 'string') {
                const s = usePixel ? pixelText(p) : (o.upper ? p.toUpperCase() : p);
                if (pieces.length && pieces[pieces.length - 1].kind !== 'icon') pieces.push({ kind: 'text', s: usePixel ? pixelText(sep) || ' ' : sep });
                else if (pieces.length) pieces.push({ kind: 'gap' });
                pieces.push({ kind: 'text', s });
            } else if (p && (p.icon || p.moon !== undefined)) {
                if (o.icons === 'text' && p.icon) { pieces.push({ kind: 'text', s: (usePixel ? pixelText : x => x)(labelOf(p.icon)) || '' }); return; }
                if (pieces.length) pieces.push({ kind: 'gap' });
                pieces.push({ kind: 'icon', p });
            }
        });
        const widths = pieces.map(pc => pc.kind === 'text' ? measure(pc.s) : pc.kind === 'gap' ? h * 0.35 : iconW);
        const W = Math.ceil(widths.reduce((a, b) => a + b, 0)) + 2;
        const c = canvas(W, h), g = c.getContext('2d');
        let x = 0;
        pieces.forEach((pc, i) => {
            if (pc.kind === 'text') {
                if (usePixel) pixelDraw(g, pc.s, Math.round(x), Math.round((h - 7 * px) / 2), px, o.ink);
                else {
                    g.font = font;
                    g.fillStyle = o.ink;
                    g.textBaseline = 'middle';
                    g.fillText(pc.s, x, h * 0.54);
                }
            } else if (pc.kind === 'icon') drawIcon(g, pc.p, x, h, o);
            x += widths[i];
        });
        return { canvas: c, w: W, h };
    }

    const labelOf = kind => ({ 'clear': 'Clear', 'mostly-clear': 'Fair', 'partly-cloudy': 'Partly cloudy', 'cloudy': 'Cloudy', 'fog': 'Fog', 'drizzle': 'Drizzle', 'rain': 'Rain', 'heavy-rain': 'Heavy rain', 'freezing-rain': 'Ice', 'snow': 'Snow', 'heavy-snow': 'Heavy snow', 'showers': 'Showers', 'snow-showers': 'Snow showers', 'thunder': 'Storm', 'hail': 'Hail' })[kind] || '';

    function drawIcon(g, p, x, h, o) {
        const size = Math.floor(h * 0.98);
        if (o.icons === 'emoji') {
            g.font = `${Math.round(h * 0.8)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
            g.textBaseline = 'middle';
            g.fillStyle = o.ink;
            const e = p.icon ? (p.night && NIGHT_EMOJI[p.icon]) || EMOJI[p.icon] || '☁️' : ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'][Math.round(p.moon * 8) % 8];
            g.fillText(e, x, h * 0.55);
            return;
        }
        const rows = p.icon ? iconRows(p.icon, p.night) : moonRows(p.moon);
        const px = Math.max(1, Math.floor(size / rows.length));
        const mono = o.icons === 'mono';
        const art = paintRows(rows, px, ch => ch === 'n' ? alpha(o.ink, 0.16) : mono || ch === 'm' && p.moon !== undefined ? o.ink : ICON_COLOURS[ch]);
        g.drawImage(art, Math.round(x), Math.round((h - art.height) / 2));
    }

    // An icon centred in a w x h tile (a card, a glyph's cell), filling most
    // of it: pixel art at the nearest whole scale, or an emoji.
    function iconIn(g, p, w, h, o) {
        const s = Math.min(w, h) * 0.82;
        if (o.icons === 'emoji') {
            g.save();
            g.translate(Math.round((w - s) / 2), Math.round((h - s) / 2));
            drawIcon(g, p, 0, s, o);
            g.restore();
            return;
        }
        const rows = p.icon ? iconRows(p.icon, p.night) : moonRows(p.moon);
        const px = Math.max(1, Math.round(s / rows.length));
        const mono = o.icons === 'mono';
        const art = paintRows(rows, px, ch => ch === 'n' ? alpha(o.ink, 0.16) : mono || ch === 'm' && p.moon !== undefined ? o.ink : ICON_COLOURS[ch]);
        g.drawImage(art, Math.round((w - art.width) / 2), Math.round((h - art.height) / 2));
    }

    return { THEMES, FACE_THEME, NIGHT, palette, mix, alpha, lum, fontFor, PIXEL, pixelText, pixelDraw, round, canvas, card, glyph, ASPECT, iconRows, moonRows, line, labelOf, SEGS, SEG14 };
})();
