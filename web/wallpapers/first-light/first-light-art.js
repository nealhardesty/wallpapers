// First Light's art, drawn once and kept (SPEC §10.51): the sky behind the
// globe, the atmosphere's rim, and the sprites the celebrations are made of.
// No gradient or glow is built per frame: each is a canvas made here, per
// size, and copied.

const FirstLightArt = (() => {
    'use strict';

    const canvas = (w, h) => FirstLightGlobe.canvas(w, h);
    const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
    const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

    // The night sky, W × H device px: a deep blue-black, a faint band of the
    // Milky Way across it, and stars of every brightness, a few with a glow.
    function sky(W, H, density, rng) {
        const c = canvas(W, H), g = c.getContext('2d');
        const bg = g.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.hypot(W, H) * 0.65);
        bg.addColorStop(0, '#0a1124');
        bg.addColorStop(0.55, '#050913');
        bg.addColorStop(1, '#020309');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        // The Milky Way: soft clouds along a tilted band, then its dust of stars.
        const band = (t, off) => [t * W, H * (0.85 - 0.7 * t) + off];
        const scale = Math.max(W, H);
        for (let i = 0; i < 70; i++) {
            const t = rng(), [x, y] = band(t, (rng() - 0.5) * scale * 0.16), r = scale * (0.04 + 0.08 * rng());
            const cloud = g.createRadialGradient(x, y, 0, x, y, r);
            const warm = rng() < 0.3;
            cloud.addColorStop(0, warm ? 'rgba(150,140,120,0.035)' : 'rgba(110,130,180,0.04)');
            cloud.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = cloud;
            g.fillRect(x - r, y - r, 2 * r, 2 * r);
        }
        const unit = Math.max(1, scale / 1400);
        const n = Math.round(W * H / 2600 * (0.5 + 0.5 * density));
        for (let i = 0; i < n; i++) {
            const inBand = rng() < 0.35;
            const [x, y] = inBand ? band(rng(), (rng() - 0.5) * scale * 0.12 * (rng() + rng())) : [rng() * W, rng() * H];
            const m = Math.pow(rng(), 3.2);
            const a = 0.15 + 0.85 * m, s = (0.6 + 1.1 * m) * unit;
            const tint = rng();
            g.fillStyle = tint < 0.15 ? `rgba(255,214,170,${a})` : tint < 0.4 ? `rgba(190,210,255,${a})` : `rgba(235,240,255,${a})`;
            g.fillRect(x, y, s, s);
            if (m > 0.75) {
                const r = s * 5, halo = g.createRadialGradient(x + s / 2, y + s / 2, 0, x + s / 2, y + s / 2, r);
                halo.addColorStop(0, `rgba(200,215,255,${0.18 * a})`);
                halo.addColorStop(1, 'rgba(0,0,0,0)');
                g.fillStyle = halo;
                g.fillRect(x - r, y - r, 2 * r, 2 * r);
            }
        }
        return c;
    }

    // The atmosphere round a globe of radius R device px: a cool rim all the
    // way round, as a sprite 2 × (R × 1.25) across.
    function rim(R) {
        const S = Math.ceil(R * 1.25), c = canvas(2 * S, 2 * S), g = c.getContext('2d'), f = r => r / S;
        const halo = g.createRadialGradient(S, S, 0, S, S, S);
        halo.addColorStop(f(R * 0.97), 'rgba(70,140,255,0)');
        halo.addColorStop(f(R * 1.005), 'rgba(120,185,255,0.55)');
        halo.addColorStop(f(R * 1.025), 'rgba(80,145,250,0.22)');
        halo.addColorStop(f(R * 1.09), 'rgba(40,85,200,0.07)');
        halo.addColorStop(1, 'rgba(20,40,120,0)');
        g.fillStyle = halo;
        g.fillRect(0, 0, 2 * S, 2 * S);
        return { canvas: c, S };
    }

    // Sunlight scattered round the limb on the sun's side, as from behind
    // the Earth in an eclipse: a thin ring of gold and amber, brightest at
    // angle 0 (to the right), as a sprite like rim's.
    function dawn(R) {
        const S = Math.ceil(R * 1.3), c = canvas(2 * S, 2 * S), g = c.getContext('2d'), f = r => r / S;
        const glow = g.createRadialGradient(S, S, 0, S, S, S);
        glow.addColorStop(f(R * 0.985), 'rgba(255,200,110,0)');
        glow.addColorStop(f(R * 1.004), 'rgba(255,226,160,0.95)');
        glow.addColorStop(f(R * 1.018), 'rgba(255,176,80,0.5)');
        glow.addColorStop(f(R * 1.06), 'rgba(220,120,40,0.12)');
        glow.addColorStop(f(R * 1.2), 'rgba(120,70,30,0.03)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = glow;
        g.fillRect(0, 0, 2 * S, 2 * S);
        // Keep only the arc: fade by angle from the right.
        g.globalCompositeOperation = 'destination-in';
        const steps = 90;
        for (let i = 0; i < steps; i++) {
            const a0 = (i / steps) * 2 * Math.PI - Math.PI, a1 = ((i + 1) / steps) * 2 * Math.PI - Math.PI;
            const mid = (a0 + a1) / 2, k = 0.08 + 0.92 * ((1 + Math.cos(mid)) / 2) ** 2.4;
            g.fillStyle = `rgba(0,0,0,${k})`;
            g.beginPath();
            g.moveTo(S, S);
            g.arc(S, S, S, a0, a1 + 0.02);
            g.closePath();
            g.fill();
        }
        return { canvas: c, S };
    }

    // A soft round mote of light, white at the core and tinted out to the
    // edge: `size` px across.
    function mote(size, rgb) {
        const c = canvas(size, size), g = c.getContext('2d'), r = size / 2;
        const grad = g.createRadialGradient(r, r, 0, r, r, r);
        grad.addColorStop(0, 'rgba(255,252,240,1)');
        grad.addColorStop(0.18, `rgba(${rgb},0.95)`);
        grad.addColorStop(0.45, `rgba(${rgb},0.3)`);
        grad.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        return c;
    }

    // A four-pointed glint, a star of light `size` px across.
    function glint(size, rgb) {
        const c = canvas(size, size), g = c.getContext('2d'), r = size / 2;
        g.translate(r, r);
        for (const [len, width, alpha] of [[r, r * 0.07, 0.9], [r * 0.55, r * 0.05, 0.6]]) {
            for (let k = 0; k < 2; k++) {
                g.save();
                g.rotate(k * Math.PI / 2 + (len < r ? Math.PI / 4 : 0));
                const grad = g.createLinearGradient(-len, 0, len, 0);
                grad.addColorStop(0, `rgba(${rgb},0)`);
                grad.addColorStop(0.5, `rgba(255,250,235,${alpha})`);
                grad.addColorStop(1, `rgba(${rgb},0)`);
                g.fillStyle = grad;
                g.beginPath();
                g.moveTo(-len, 0); g.lineTo(0, -width); g.lineTo(len, 0); g.lineTo(0, width);
                g.closePath();
                g.fill();
                g.restore();
            }
        }
        const core = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.3);
        core.addColorStop(0, 'rgba(255,255,245,1)');
        core.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = core;
        g.fillRect(-r, -r, size, size);
        return c;
    }

    // The close view's horizon, painted into its sky (`c`, device px): the
    // atmosphere seen edge-on from low orbit, a thin bright band of blue
    // along the limb of a globe at (cx, cy), radius R, fading up into space.
    function horizon(c, cx, cy, R) {
        const g = c.getContext('2d'), t = Math.max(24, R * 0.03);
        const top = Math.max(0, cy - R - t * 1.2);
        const air = g.createRadialGradient(cx, cy, R - 2, cx, cy, R + t);
        air.addColorStop(0, 'rgba(130,190,255,0.7)');
        air.addColorStop(0.12, 'rgba(100,165,255,0.42)');
        air.addColorStop(0.35, 'rgba(60,110,220,0.16)');
        air.addColorStop(0.7, 'rgba(30,60,160,0.05)');
        air.addColorStop(1, 'rgba(20,40,120,0)');
        g.fillStyle = air;
        g.fillRect(0, top, c.width, c.height - top);
        return c;
    }

    // A rounded panel for the HUD and the cards: smoked glass.
    function panel(g, x, y, w, h, r, alpha = 0.5) {
        g.save();
        g.beginPath();
        g.roundRect(x, y, w, h, r);
        g.fillStyle = `rgba(6,10,22,${alpha})`;
        g.fill();
        g.strokeStyle = 'rgba(255,220,150,0.16)';
        g.lineWidth = 1;
        g.stroke();
        g.restore();
    }

    return { SERIF, SANS, sky, rim, dawn, horizon, mote, glint, panel };
})();
