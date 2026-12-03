// ============================================================================
// Nine Lives Run: the on-screen controller (SPEC §10.50)
//
// Pixel Quest's touch controller (quest.js, setupTouchControls), adapted for
// a platformer: a D-pad on one side; jump, run, pause and settings on the
// other. The same settings and the same behaviour as Quest's: off until
// asked for (touchControls), sized (touchScale), placed (touchPosition:
// bottom, middle or top corners) and swapped (touchSwap). It should move to
// a shared file once Quest's controller is extracted.
//
//   new NineTouch({ pad(dirs), jump(), run(down), pause(), settings(), paused() })
//   .mount(config)  .style(config)  .destroy()  .height()  (px it covers at the bottom)
//
// Presses never reach the page's gestures: each press stops at the control.
// ============================================================================

class NineTouch {
    constructor(on) {
        this.on = on;
        this.root = null;
    }

    mount(c) {
        this.destroy();
        if (!c.touchControls) return;
        NineTouch.styles();
        const root = document.createElement('div');
        root.id = 'nine-touch';
        this.style(c, root);
        // The D-pad: the whole grid takes the pointer, so a thumb sliding round
        // changes direction without lifting, and corners read as diagonals
        const pad = document.createElement('div');
        pad.className = 'nt-pad';
        const cells = {};
        for (const [dir, glyph] of [['up', '▲'], ['left', '◀'], ['right', '▶'], ['down', '▼']]) {
            const cell = document.createElement('div');
            cell.className = 'nt-cell nt-' + dir;
            cell.textContent = glyph;
            pad.appendChild(cell);
            cells[dir] = cell;
        }
        const centre = document.createElement('div');
        centre.className = 'nt-centre';
        pad.appendChild(centre);
        const DEAD = 0.3;
        let padId = null;
        const apply = (x, y) => {
            const r = pad.getBoundingClientRect();
            const nx = (x - (r.left + r.width / 2)) / (r.width / 2), ny = (y - (r.top + r.height / 2)) / (r.height / 2);
            const d = { left: nx < -DEAD, right: nx > DEAD, up: ny < -DEAD, down: ny > DEAD };
            for (const k of Object.keys(cells)) cells[k].classList.toggle('on', d[k]);
            this.on.pad(d);
        };
        const release = () => { padId = null; for (const k of Object.keys(cells)) cells[k].classList.remove('on'); this.on.pad({ left: false, right: false, up: false, down: false }); };
        pad.addEventListener('pointerdown', e => {
            e.stopPropagation();
            if (padId !== null) return;
            padId = e.pointerId;
            try { pad.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
            e.preventDefault();
            apply(e.clientX, e.clientY);
        });
        pad.addEventListener('pointermove', e => { if (e.pointerId !== padId) return; e.preventDefault(); e.stopPropagation(); apply(e.clientX, e.clientY); });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, e => { e.stopPropagation(); if (e.pointerId === padId) release(); });

        // Jump (big, under the thumb), run (held), and small pause and settings
        const acts = document.createElement('div');
        acts.className = 'nt-acts';
        const mini = document.createElement('div'), main = document.createElement('div');
        mini.className = main.className = 'nt-row';
        acts.append(mini, main);
        const button = (parent, cls, glyph, label, press, lift) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'nt-btn ' + cls;
            b.textContent = glyph;
            b.title = label;
            b.setAttribute('aria-label', label);
            b.tabIndex = -1;          // never focused: Space must not press it too
            b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } press(); });
            const off = e => { e.stopPropagation(); if (b.classList.contains('on')) { b.classList.remove('on'); lift?.(); } };
            for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
            b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); });
            parent.appendChild(b);
            return b;
        };
        const pause = button(mini, 'nt-mini', '⏸️', 'Pause', () => { this.on.pause(); this.sync(); });
        button(mini, 'nt-mini', '⚙️', 'Settings', () => this.on.settings());
        button(main, 'nt-act nt-run', '💨', 'Run (hold)', () => this.on.run(true), () => this.on.run(false));
        button(main, 'nt-act nt-jump', '🐾', 'Jump', () => this.on.jump());
        root.append(pad, acts);
        document.body.appendChild(root);
        const onBlur = () => release();
        window.addEventListener('blur', onBlur);
        document.addEventListener('visibilitychange', onBlur);
        this.root = root; this.pad = pad; this.acts = acts; this.pauseBtn = pause; this.onBlur = onBlur;
        this.sync();
    }

    style(c, root = this.root) {
        if (!root) return;
        root.dataset.pos = c.touchPosition || 'bottom';
        if (c.touchSwap) root.dataset.swap = '1'; else delete root.dataset.swap;
        root.style.setProperty('--nt-s', String(c.touchScale || 1));
    }

    sync() {
        if (!this.pauseBtn) return;
        const p = this.on.paused();
        this.pauseBtn.textContent = p ? '▶️' : '⏸️';
        this.pauseBtn.title = p ? 'Resume' : 'Pause';
        this.pauseBtn.setAttribute('aria-label', this.pauseBtn.title);
    }

    // How much of the bottom of the window the controls cover (0 unless they sit at the bottom)
    height() {
        if (!this.root || this.root.dataset.pos !== 'bottom') return 0;
        const top = Math.min(this.pad.getBoundingClientRect().top, this.acts.getBoundingClientRect().top);
        return Math.max(0, innerHeight - top);
    }

    destroy() {
        if (!this.root) return;
        window.removeEventListener('blur', this.onBlur);
        document.removeEventListener('visibilitychange', this.onBlur);
        this.root.remove();
        this.root = this.pad = this.acts = this.pauseBtn = null;
    }

    static styles() {
        if (document.getElementById('nine-touch-style')) return;
        const style = document.createElement('style');
        style.id = 'nine-touch-style';
        // As Quest's: sizes hang off --nt-s, capped in vw so a big setting on a
        // narrow phone can't push the two sides into each other
        style.textContent = `
            #nine-touch {
                --nt-s: 1;
                --nt-cell: min(calc(46px * var(--nt-s)), 13vw);
                --nt-act: min(calc(62px * var(--nt-s)), 16vw);
                --nt-mini: calc(var(--nt-act) * 0.62);
                --nt-gap: calc(var(--nt-cell) * 0.16);
                position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                box-sizing: border-box; z-index: 999;
                display: flex; justify-content: space-between; align-items: flex-end;
                padding: calc(10px + env(safe-area-inset-top, 0px)) calc(12px + env(safe-area-inset-right, 0px)) calc(12px + env(safe-area-inset-bottom, 0px)) calc(12px + env(safe-area-inset-left, 0px));
                pointer-events: none;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI Emoji", sans-serif;
                -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent;
            }
            #nine-touch[data-pos="middle"] { align-items: center; }
            #nine-touch[data-pos="top"] { align-items: flex-start; }
            #nine-touch[data-swap] { flex-direction: row-reverse; }
            #nine-touch > * { pointer-events: auto; touch-action: none; }
            #nine-touch .nt-pad { display: grid; grid-template-columns: repeat(3, var(--nt-cell)); grid-template-rows: repeat(3, var(--nt-cell)); grid-template-areas: ". u ." "l c r" ". d ."; }
            #nine-touch .nt-up { grid-area: u; } #nine-touch .nt-down { grid-area: d; } #nine-touch .nt-left { grid-area: l; } #nine-touch .nt-right { grid-area: r; }
            #nine-touch .nt-centre { grid-area: c; display: flex; align-items: center; justify-content: center; }
            #nine-touch .nt-centre::after { content: ''; width: calc(var(--nt-cell) * 0.18); height: calc(var(--nt-cell) * 0.18); border-radius: 50%; background: rgba(255, 255, 255, 0.18); }
            #nine-touch .nt-cell, #nine-touch .nt-btn {
                display: flex; align-items: center; justify-content: center;
                background: rgba(16, 18, 26, 0.5); border: 1px solid rgba(255, 255, 255, 0.2); color: rgba(255, 255, 255, 0.82);
                box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4); transition: background 60ms linear, transform 60ms linear;
            }
            #nine-touch .nt-cell { border-radius: calc(var(--nt-cell) * 0.2); font-size: calc(var(--nt-cell) * 0.36); line-height: 1; }
            #nine-touch .nt-cell.on { background: rgba(94, 136, 220, 0.85); border-color: rgba(255, 255, 255, 0.55); color: #fff; }
            #nine-touch .nt-acts { display: flex; flex-direction: column; gap: var(--nt-gap); }
            #nine-touch .nt-row { display: flex; gap: var(--nt-gap); justify-content: flex-end; align-items: flex-end; }
            #nine-touch[data-swap] .nt-row { flex-direction: row-reverse; }
            #nine-touch .nt-btn { padding: 0; border-radius: 50%; cursor: pointer; font-family: inherit; line-height: 1; -webkit-appearance: none; appearance: none; }
            #nine-touch .nt-act { width: var(--nt-act); height: var(--nt-act); font-size: calc(var(--nt-act) * 0.38); }
            #nine-touch .nt-mini { width: var(--nt-mini); height: var(--nt-mini); font-size: calc(var(--nt-mini) * 0.42); }
            #nine-touch .nt-jump { background: rgba(56, 120, 72, 0.6); }
            #nine-touch .nt-run { background: rgba(32, 78, 136, 0.6); }
            #nine-touch .nt-btn.on { transform: scale(0.92); filter: brightness(1.5); }
        `;
        document.head.appendChild(style);
    }
}

if (typeof module !== 'undefined') module.exports = NineTouch;
