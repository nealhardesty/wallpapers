// Playback controls for the Jellyfin wallpaper (SPEC §10.21 "Controls"):
// the knobs, buttons and levers each frame draws as part of its own art,
// and the shared rules for hitting and drawing them.
//
// A frame's layout() returns L.controls, a list of
//
//   { id, x, y, w, h,                  the drawn rect, in CSS px
//     action: 'play',                  one of ACTIONS; or, for a knob or stick that goes two ways,
//     actions: ['prev', 'next'], split: 'x' | 'y',   the first for the left (top) half, the second for the other
//     label?,                          the hover tip, else the action's own words
//     draw(ctx, state, env, control),  the control on the overlay while it's hovered or pressed, over its
//                                        still self in the art (state: { press 0..1, hover, action, side, rest })
//     overlay?: true }                 drawn only on the overlay (the transport bar), never in the art
//
// and paints the controls at rest in paint() (JellyfinControls.on(env) says
// whether to: the setting showControls). The manager hit-tests taps against
// them before anything else, presses them for keys too, and draws the
// feedback flash; frame.flash(ctx, flash, L, env, k), if a frame has one,
// draws that in the frame's own style.

const JellyfinControls = (() => {
    'use strict';

    const MIN = 44;                 // a finger's worth: no target is smaller, whatever the art
    const PRESS_MS = 420;           // a press: down quickly, held, then back up
    const FLASH_MS = 1100;
    const REVEAL_MS = 3200;         // the transport bar, after the pointer last moved
    const ACTIONS = ['play', 'back', 'fwd', 'prev', 'next', 'mute'];
    const LABELS = {
        play: 'Play or pause (Space)', back: 'Back 15 seconds (← or J)', fwd: 'Forward 15 seconds (→ or L)',
        prev: 'Previous (P)', next: 'Next (N)', mute: 'Sound on or off (M)',
    };

    const on = env => env.config?.showControls !== false;

    // ---- Hitting ------------------------------------------------------------------

    // The rect a finger can hit: the drawn one, grown to MIN each way (twice
    // MIN along a split, so each half is MIN), about the same centre.
    function zone(c, min = MIN) {
        const w = Math.max(c.w, c.split === 'x' ? min * 2 : min), h = Math.max(c.h, c.split === 'y' ? min * 2 : min);
        return { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h };
    }

    const within = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

    // Which control a point is on, and which of its actions: a drawn rect
    // first, else the nearest centre among the grown zones that hold it
    // (close neighbours' zones overlap, and the nearer one wins).
    function hit(controls, x, y, min = MIN) {
        let best = null, score = Infinity;
        for (const c of controls || []) {
            if (!within(zone(c, min), x, y)) continue;
            const d = (within(c, x, y) ? 0 : 1e6) + Math.hypot(x - (c.x + c.w / 2), y - (c.y + c.h / 2));
            if (d < score) { score = d; best = c; }
        }
        return best ? { control: best, action: actionAt(best, x, y) } : null;
    }

    function actionAt(c, x, y) {
        if (!c.split) return c.action;
        const first = c.split === 'x' ? x < c.x + c.w / 2 : y < c.y + c.h / 2;
        return c.actions[first ? 0 : 1];
    }

    const actionsOf = c => c.split ? c.actions : [c.action];
    const find = (controls, action) => (controls || []).find(c => actionsOf(c).includes(action)) || null;

    // Where to tap for an action: the middle of the control, or of its half.
    function point(c, action) {
        const z = zone(c);
        if (!c.split) return { x: c.x + c.w / 2, y: c.y + c.h / 2 };
        const first = c.actions[0] === action;
        return c.split === 'x' ? { x: first ? z.x + z.w * 0.25 : z.x + z.w * 0.75, y: c.y + c.h / 2 }
            : { x: c.x + c.w / 2, y: first ? z.y + z.h * 0.25 : z.y + z.h * 0.75 };
    }

    // How pressed a control is at time t (0 up, 1 fully down), and whether it's hovered.
    function state(env, c, t = performance.now()) {
        const p = env.press, h = env.hover;
        let press = 0, action = null;
        if (p && p.id === c.id) {
            const age = t - p.at;
            press = age < 0 ? 0 : age < 70 ? age / 70 : age < 200 ? 1 : age < PRESS_MS ? 1 - (age - 200) / (PRESS_MS - 200) : 0;
            if (press > 0) action = p.action;
        }
        const hover = !!h && h.id === c.id;
        action = action || (hover ? h.action : null);
        return { press, hover, action, side: c.split && action ? c.actions.indexOf(action) : -1, rest: !press && !hover };
    }
    const REST = { press: 0, hover: false, action: null, side: -1, rest: true };

    // ---- Glyphs ------------------------------------------------------------------

    // The transport marks, drawn as paths so every face and size looks the
    // same: play, pause, both, rew, ff, back (15), fwd (15), prev, next,
    // mute, sound, eject, up, down. size is the mark's height.
    function glyph(ctx, name, cx, cy, size, color) {
        const s = size / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = ctx.strokeStyle = color;
        ctx.lineJoin = ctx.lineCap = 'round';
        const tri = (x, dir, w = s * 0.9, h = s) => { ctx.moveTo(x, -h); ctx.lineTo(x + dir * w, 0); ctx.lineTo(x, h); ctx.closePath(); };
        ctx.beginPath();
        switch (name) {
            case 'play': tri(-s * 0.55, 1, s * 1.35); break;
            case 'pause': ctx.rect(-s * 0.7, -s, s * 0.5, s * 2); ctx.rect(s * 0.2, -s, s * 0.5, s * 2); break;
            case 'both': tri(-s * 1.15, 1, s * 0.95, s * 0.75); ctx.rect(s * 0.1, -s * 0.75, s * 0.32, s * 1.5); ctx.rect(s * 0.65, -s * 0.75, s * 0.32, s * 1.5); break;
            case 'ff': tri(-s * 1.1, 1, s); tri(-s * 0.05, 1, s); break;
            case 'rew': tri(s * 1.1, -1, s); tri(s * 0.05, -1, s); break;
            case 'next': tri(-s * 1.05, 1, s * 0.85, s * 0.8); tri(-s * 0.2, 1, s * 0.85, s * 0.8); ctx.rect(s * 0.68, -s * 0.8, s * 0.3, s * 1.6); break;
            case 'prev': tri(s * 1.05, -1, s * 0.85, s * 0.8); tri(s * 0.2, -1, s * 0.85, s * 0.8); ctx.rect(-s * 0.98, -s * 0.8, s * 0.3, s * 1.6); break;
            case 'eject': ctx.moveTo(-s, s * 0.1); ctx.lineTo(0, -s); ctx.lineTo(s, s * 0.1); ctx.closePath(); ctx.rect(-s, s * 0.45, s * 2, s * 0.4); break;
            case 'up': ctx.moveTo(-s * 0.9, s * 0.55); ctx.lineTo(0, -s * 0.65); ctx.lineTo(s * 0.9, s * 0.55); ctx.closePath(); break;
            case 'down': ctx.moveTo(-s * 0.9, -s * 0.55); ctx.lineTo(0, s * 0.65); ctx.lineTo(s * 0.9, -s * 0.55); ctx.closePath(); break;
            case 'back': case 'fwd': {
                // A circular arrow round "15".
                const dir = name === 'fwd' ? 1 : -1, r = s * 0.88;
                ctx.lineWidth = Math.max(1.2, s * 0.17);
                ctx.arc(0, 0, r, dir > 0 ? -Math.PI * 0.35 : Math.PI * 1.35, dir > 0 ? Math.PI * 1.45 : -Math.PI * 0.45, dir < 0);
                ctx.stroke();
                ctx.beginPath();
                const ax = Math.cos(-Math.PI * 0.5 + dir * 0.18) * r, ay = Math.sin(-Math.PI * 0.5) * r;
                ctx.moveTo(ax + dir * s * 0.42, ay);
                ctx.lineTo(ax - dir * s * 0.12, ay - s * 0.36);
                ctx.lineTo(ax - dir * s * 0.12, ay + s * 0.36);
                ctx.closePath();
                ctx.fill();
                ctx.font = `700 ${(s * 0.82).toFixed(1)}px system-ui, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('15', 0, s * 0.1);
                ctx.restore();
                return;
            }
            case 'mute': case 'sound': {
                ctx.moveTo(-s, -s * 0.38); ctx.lineTo(-s * 0.5, -s * 0.38); ctx.lineTo(0, -s * 0.85); ctx.lineTo(0, s * 0.85); ctx.lineTo(-s * 0.5, s * 0.38); ctx.lineTo(-s, s * 0.38); ctx.closePath();
                ctx.fill();
                ctx.beginPath();
                ctx.lineWidth = Math.max(1.2, s * 0.16);
                if (name === 'mute') { ctx.moveTo(s * 0.3, -s * 0.4); ctx.lineTo(s * 1.05, s * 0.4); ctx.moveTo(s * 1.05, -s * 0.4); ctx.lineTo(s * 0.3, s * 0.4); }
                else { ctx.arc(s * 0.05, 0, s * 0.45, -0.8, 0.8); ctx.moveTo(s * 0.37, -s * 0.69); ctx.arc(s * 0.05, 0, s * 0.8, -0.9, 0.9); }
                ctx.stroke();
                ctx.restore();
                return;
            }
        }
        ctx.fill();
        ctx.restore();
    }

    // The mark for an action, as a control shows it at rest.
    const MARK = { play: 'both', back: 'back', fwd: 'fwd', prev: 'prev', next: 'next', mute: 'mute' };

    // ---- Shared drawing -------------------------------------------------------------

    // A soft ring of light round a hovered control.
    function halo(ctx, c, color = 'rgba(255, 240, 200, 0.55)', round = false) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.setLineDash([]);
        ctx.beginPath();
        if (round) ctx.arc(c.x + c.w / 2, c.y + c.h / 2, Math.max(c.w, c.h) / 2 + 3, 0, Math.PI * 2);
        else ctx.roundRect(c.x - 3, c.y - 3, c.w + 6, c.h + 6, Math.min(c.w, c.h) * 0.3);
        ctx.stroke();
        ctx.restore();
    }

    // A push button in a well: the cap sinks as it's pressed. face: the cap's
    // colours top to bottom; mark: a glyph name, or text; round or not.
    function button(ctx, c, st, { face = ['#5b5650', '#2d2a27'], rim = 'rgba(0, 0, 0, 0.55)', mark = null, ink = 'rgba(240, 232, 214, 0.85)', round = false, travel = 0.12, lit = null, markSize = 0.5, hover = 'rgba(255, 240, 200, 0.6)' } = {}) {
        const { x, y, w, h } = c, r = round ? Math.min(w, h) / 2 : Math.min(w, h) * 0.22;
        const dip = st.press * Math.min(w, h) * travel;
        ctx.save();
        // The well, a little bigger than the cap, so a pressed cap covers its resting self.
        ctx.fillStyle = rim;
        ctx.beginPath();
        ctx.roundRect(x - 1.5, y - 1.5, w + 3, h + 3 + Math.min(w, h) * travel, r + 1.5);
        ctx.fill();
        // The cap's side, then its face.
        const side = Math.min(w, h) * travel * (1 - st.press);
        ctx.fillStyle = face[1];
        ctx.beginPath();
        ctx.roundRect(x, y + dip, w, h + side, r);
        ctx.fill();
        const g = ctx.createLinearGradient(0, y + dip, 0, y + dip + h);
        g.addColorStop(0, face[0]);
        g.addColorStop(1, face[1]);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(x, y + dip, w, h, r);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 255, 255, ${0.16 - st.press * 0.1})`;
        ctx.beginPath();
        ctx.roundRect(x + w * 0.12, y + dip + h * 0.08, w * 0.76, h * 0.22, r * 0.6);
        ctx.fill();
        if (lit) {
            ctx.fillStyle = lit;
            ctx.beginPath();
            ctx.arc(x + w / 2, y + dip + h * 0.24, Math.max(1.5, Math.min(w, h) * 0.07), 0, Math.PI * 2);
            ctx.fill();
        }
        if (mark) {
            const size = Math.min(w, h) * markSize, cy = y + dip + h / 2 + (lit ? h * 0.08 : 0);
            if (GLYPHS.has(mark)) glyph(ctx, mark, x + w / 2, cy, size, ink);
            else {
                ctx.fillStyle = ink;
                ctx.font = `700 ${(size * 0.8).toFixed(1)}px system-ui, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(mark, x + w / 2, cy, w * 0.9);
            }
        }
        if (st.press) {
            ctx.fillStyle = `rgba(0, 0, 0, ${st.press * 0.18})`;
            ctx.beginPath();
            ctx.roundRect(x, y + dip, w, h, r);
            ctx.fill();
        }
        ctx.restore();
        if (st.hover && hover) halo(ctx, { x, y: y + dip, w, h }, hover, round);
    }
    const GLYPHS = new Set(['play', 'pause', 'both', 'ff', 'rew', 'next', 'prev', 'eject', 'up', 'down', 'back', 'fwd', 'mute', 'sound']);

    // A knob's hover: an arc arrow each way round it, the hovered way bright.
    function turnArrows(ctx, cx, cy, r, st, color = 'rgba(255, 240, 200, 0.9)') {
        ctx.save();
        ctx.lineWidth = Math.max(1.5, r * 0.09);
        ctx.lineCap = 'round';
        const R = r * 1.28;
        for (const dir of [-1, 1]) {
            const lit = st.side >= 0 && ((dir < 0) === (st.side === 0));
            ctx.strokeStyle = ctx.fillStyle = lit ? color : color.replace(/[\d.]+\)$/, '0.35)');
            const a0 = -Math.PI / 2 + dir * 0.35, a1 = -Math.PI / 2 + dir * 1.25;
            ctx.beginPath();
            ctx.arc(cx, cy, R, Math.min(a0, a1), Math.max(a0, a1));
            ctx.stroke();
            const hx = cx + Math.cos(a1) * R, hy = cy + Math.sin(a1) * R, t = a1 + dir * Math.PI / 2, k = Math.max(3, r * 0.2);
            ctx.beginPath();
            ctx.moveTo(hx + Math.cos(t) * k, hy + Math.sin(t) * k);
            ctx.lineTo(hx + Math.cos(t + 2.4) * k, hy + Math.sin(t + 2.4) * k);
            ctx.lineTo(hx + Math.cos(t - 2.4) * k, hy + Math.sin(t - 2.4) * k);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    // The flash on the screen when a control is used: a round dark badge with
    // the mark, and a word under it. Frames with their own style draw their own.
    function flash(ctx, f, screen, k) {
        const size = Math.max(34, Math.min(76, Math.min(screen.w, screen.h) * 0.16));
        const cx = screen.x + screen.w / 2, cy = screen.y + screen.h * 0.42;
        ctx.save();
        ctx.globalAlpha = k;
        ctx.fillStyle = 'rgba(8, 8, 12, 0.55)';
        ctx.beginPath();
        ctx.arc(cx, cy, size * (0.92 + (1 - k) * 0.12), 0, Math.PI * 2);
        ctx.fill();
        glyph(ctx, f.glyph, cx, cy, size * 0.82, 'rgba(255, 255, 255, 0.95)');
        if (f.text) {
            const px = Math.max(12, size * 0.3);
            ctx.font = `600 ${px.toFixed(1)}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            const tw = ctx.measureText(f.text).width + px;
            ctx.fillStyle = 'rgba(8, 8, 12, 0.55)';
            ctx.beginPath();
            ctx.roundRect(cx - tw / 2, cy + size * 1.08, tw, px * 1.5, px * 0.75);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.fillText(f.text, cx, cy + size * 1.08 + px * 0.27);
        }
        ctx.restore();
    }

    // The hover tip: what a control does, and its key.
    function tip(ctx, text, c, viewport) {
        ctx.save();
        ctx.font = '500 12px system-ui, sans-serif';
        const w = ctx.measureText(text).width + 16, h = 22;
        let x = c.x + c.w / 2 - w / 2, y = c.y - h - 8;
        if (y < 4) y = c.y + c.h + 8;
        x = Math.max(4, Math.min(viewport.w - w - 4, x));
        ctx.fillStyle = 'rgba(12, 12, 18, 0.82)';
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 6);
        ctx.fill();
        ctx.fillStyle = '#ece8f4';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + 8, y + h / 2 + 0.5);
        ctx.restore();
    }

    // ---- The transport bar (None, Ambilight) ----------------------------------------

    // Six round glass buttons on a translucent pill, low in the screen and
    // clear of the host's inset; only on the overlay, faded in by the pointer.
    function bar(screen, insets, viewport) {
        const bottom = Math.min(screen.y + screen.h, viewport.h - insets.bottom);
        const size = Math.max(MIN, Math.min(56, screen.w * 0.06)), gap = size * 0.28;
        const order = ['prev', 'back', 'play', 'fwd', 'next', 'mute'];
        const w = order.length * size + (order.length - 1) * gap + size * 0.6;
        const x0 = screen.x + (screen.w - w) / 2, y = bottom - size - Math.max(14, size * 0.4);
        const pill = { x: x0, y: y - size * 0.18, w, h: size * 1.36 };
        return order.map((action, i) => ({
            id: `bar-${action}`, action, overlay: true, pill,
            x: x0 + size * 0.3 + i * (size + gap), y: y, w: size, h: size,
            draw: barButton,
        }));
    }

    function barButton(ctx, st, env, c) {
        const { x, y, w, h } = c, cx = x + w / 2, cy = y + h / 2;
        const mark = c.action === 'play' ? (env.paused ? 'play' : 'pause') : c.action === 'mute' ? (env.muted ? 'mute' : 'sound') : c.action;
        const scale = 1 - st.press * 0.1;
        ctx.save();
        ctx.fillStyle = st.press ? 'rgba(255, 255, 255, 0.34)' : st.hover ? 'rgba(255, 255, 255, 0.22)' : c.action === 'play' ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0)';
        ctx.beginPath();
        ctx.arc(cx, cy, (w / 2) * scale, 0, Math.PI * 2);
        ctx.fill();
        glyph(ctx, mark, cx, cy, h * (c.action === 'play' ? 0.42 : 0.36) * scale, 'rgba(255, 255, 255, 0.94)');
        ctx.restore();
    }

    // The pill behind the bar's buttons, drawn once per overlay frame.
    function barBack(ctx, pill) {
        ctx.save();
        ctx.fillStyle = 'rgba(14, 14, 20, 0.5)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(pill.x, pill.y, pill.w, pill.h, pill.h / 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    return { MIN, PRESS_MS, FLASH_MS, REVEAL_MS, ACTIONS, LABELS, MARK, REST, on, zone, hit, actionAt, actionsOf, find, point, state,
        glyph, halo, button, turnArrows, flash, tip, bar, barBack };
})();

globalThis.JellyfinControls = JellyfinControls;   // for the unit tests, which load this in a vm
