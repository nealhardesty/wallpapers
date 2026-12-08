// ============================================================================
// Pixel Quest's on-screen touch controller, shared (SPEC §10.49.4)
//
// A D-pad on one side and round buttons on the other, for playing on a phone
// or tablet where there is no keyboard at all. Pixel Quest built it; the
// Im-paw-sible Tower borrows it. The page decides what the pad and each
// button mean; this file only builds, places, styles and tears it down.
//
//   QuestTouch.create({
//       id: 'quest-touch',                      // the root's id; its CSS hangs off it
//       settings: { touchScale, touchPosition, touchSwap },
//       pad: { press(), move(), set({ left, right, up, down }), release() },
//       rows: [[button, ...], [button, ...]],   // top row first; button: { name, cls, glyph, label, press(), release()? }
//       isolate: false,                         // true: a pad press never reaches the page (taps, drags, corners)
//       bottom: 0,                              // CSS px to keep clear below it (Android's gesture bar)
//   }) → { root, buttons: { name: element }, destroy() }
// ============================================================================

const QuestTouch = (() => {
    'use strict';
    const DIRS = ['up', 'down', 'left', 'right'];
    // Anything closer to the middle than this counts as no direction at
    // all, so resting a thumb on the pad does not walk the hero off
    const DEAD = 0.3;

    function create(o) {
        injectStyles(o.id);
        const root = document.createElement('div');
        root.id = o.id;
        style(root, o.settings);
        if (o.bottom) root.style.paddingBottom = `calc(12px + ${o.bottom}px + env(safe-area-inset-bottom, 0px))`;

        // --- D-pad. The four arrows form the plus, but the whole 3x3 grid
        // takes the pointer rather than each arrow on its own: that way a
        // thumb sliding from up to left changes direction without lifting,
        // and the corners read as diagonals, the way a real pad does.
        const pad = document.createElement('div');
        pad.className = 'qt-pad';
        const cells = {};
        for (const [dir, glyph] of [['up', '▲'], ['left', '◀'], ['right', '▶'], ['down', '▼']]) {
            const cell = document.createElement('div');
            cell.className = 'qt-cell qt-' + dir;
            cell.textContent = glyph;
            pad.appendChild(cell);
            cells[dir] = cell;
        }
        const centre = document.createElement('div');
        centre.className = 'qt-centre';
        pad.appendChild(centre);

        let padId = null;
        const applyPad = (x, y) => {
            const r = pad.getBoundingClientRect();
            const nx = (x - (r.left + r.width / 2)) / (r.width / 2);
            const ny = (y - (r.top + r.height / 2)) / (r.height / 2);
            const k = { left: nx < -DEAD, right: nx > DEAD, up: ny < -DEAD, down: ny > DEAD };
            o.pad.set(k);
            for (const d of DIRS) cells[d].classList.toggle('on', !!k[d]);
        };
        const releasePad = () => {
            padId = null;
            o.pad.release();
            for (const d of DIRS) cells[d].classList.remove('on');
        };
        pad.addEventListener('pointerdown', (e) => {
            if (padId !== null) return;
            padId = e.pointerId;
            // Capture so a thumb that wanders off the pad keeps steering
            try { pad.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
            e.preventDefault();
            if (o.isolate) e.stopPropagation();
            o.pad.press();
            applyPad(e.clientX, e.clientY);
        });
        pad.addEventListener('pointermove', (e) => {
            if (e.pointerId !== padId) return;
            e.preventDefault();
            o.pad.move();
            applyPad(e.clientX, e.clientY);
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            pad.addEventListener(type, (e) => { if (e.pointerId === padId) releasePad(); });
        }

        // --- Actions: rows stacked top to bottom, the big ones lowest, under
        // the thumb; small ones out of the way above.
        const acts = document.createElement('div');
        acts.className = 'qt-acts';
        const buttons = {};
        const button = (parent, b) => {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'qt-btn ' + b.cls;
            el.textContent = b.glyph;
            el.title = b.label;
            el.setAttribute('aria-label', b.label);
            // Never focusable: a focused button would answer Space and Enter
            // as well, double-firing against the keyboard controls
            el.tabIndex = -1;
            // pointerdown, not click: a tap has to register immediately
            el.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                el.classList.add('on');
                b.press();
            });
            // release() (optional): the finger lifted, for a press held to mean more (a higher jump)
            const off = () => { if (el.classList.contains('on')) b.release?.(); el.classList.remove('on'); };
            for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, off);
            el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
            parent.appendChild(el);
            if (b.name) buttons[b.name] = el;
        };
        for (const row of o.rows) {
            const r = document.createElement('div');
            r.className = 'qt-row';
            acts.appendChild(r);
            for (const b of row) button(r, b);
        }

        root.appendChild(pad);
        root.appendChild(acts);
        document.body.appendChild(root);

        // A backgrounded tab never sends the matching pointerup
        const onBlur = () => releasePad();
        window.addEventListener('blur', onBlur);
        document.addEventListener('visibilitychange', onBlur);

        return {
            root, buttons,
            destroy() {
                window.removeEventListener('blur', onBlur);
                document.removeEventListener('visibilitychange', onBlur);
                if (root.parentNode) root.parentNode.removeChild(root);
            },
        };
    }

    // Size, corner and side, applied to a controller that already exists, so
    // a size slider restyles the real thing rather than rebuilding it.
    function style(root, opts) {
        if (!root) return;
        root.dataset.pos = opts.touchPosition || 'bottom';
        if (opts.touchSwap) root.dataset.swap = '1';
        else delete root.dataset.swap;
        root.style.setProperty('--qt-s', String(opts.touchScale || 1));
    }

    function injectStyles(id) {
        if (document.getElementById(id + '-style')) return;
        const R = '#' + id;
        const style = document.createElement('style');
        style.id = id + '-style';
        // Sizes hang off --qt-s, the configured scale, but are also capped in
        // vw so that cranking the slider up on a narrow phone cannot slide the
        // two clusters into each other. The two sides come to
        //   3 cells + 2 gaps (0.16 cell each) + 2 buttons + a 0.62 bomb
        //   = 3.32 cells + 2.62 buttons,
        // so 13vw and 16vw leave room to spare even on a 320px screen. In
        // landscape -- how anyone actually plays -- the cap is far above the
        // top of the slider and the scale is whatever was asked for.
        style.textContent = `
            ${R} {
                --qt-s: 1;
                --qt-cell: min(calc(46px * var(--qt-s)), 13vw);
                --qt-act: min(calc(62px * var(--qt-s)), 16vw);
                --qt-mini: calc(var(--qt-act) * 0.62);
                --qt-gap: calc(var(--qt-cell) * 0.16);
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                box-sizing: border-box;
                z-index: 999;
                display: flex;
                justify-content: space-between;
                align-items: flex-end;
                padding:
                    calc(10px + env(safe-area-inset-top, 0px))
                    calc(12px + env(safe-area-inset-right, 0px))
                    calc(12px + env(safe-area-inset-bottom, 0px))
                    calc(12px + env(safe-area-inset-left, 0px));
                pointer-events: none;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI Emoji", sans-serif;
                -webkit-user-select: none;
                user-select: none;
                -webkit-tap-highlight-color: transparent;
            }
            ${R}[data-pos="middle"] { align-items: center; }
            ${R}[data-pos="top"] { align-items: flex-start; }
            ${R}[data-swap] { flex-direction: row-reverse; }
            ${R} > * { pointer-events: auto; touch-action: none; }

            ${R} .qt-pad {
                display: grid;
                grid-template-columns: repeat(3, var(--qt-cell));
                grid-template-rows: repeat(3, var(--qt-cell));
                grid-template-areas: ". u ." "l c r" ". d .";
            }
            ${R} .qt-up { grid-area: u; }
            ${R} .qt-down { grid-area: d; }
            ${R} .qt-left { grid-area: l; }
            ${R} .qt-right { grid-area: r; }
            ${R} .qt-centre {
                grid-area: c;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            ${R} .qt-centre::after {
                content: '';
                width: calc(var(--qt-cell) * 0.18);
                height: calc(var(--qt-cell) * 0.18);
                border-radius: 50%;
                background: rgba(255, 255, 255, 0.18);
            }

            ${R} .qt-cell,
            ${R} .qt-btn {
                display: flex;
                align-items: center;
                justify-content: center;
                background: rgba(16, 18, 26, 0.5);
                border: 1px solid rgba(255, 255, 255, 0.2);
                color: rgba(255, 255, 255, 0.82);
                box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
                transition: background 60ms linear, transform 60ms linear;
            }
            ${R} .qt-cell {
                border-radius: calc(var(--qt-cell) * 0.2);
                font-size: calc(var(--qt-cell) * 0.36);
                line-height: 1;
            }
            ${R} .qt-cell.on {
                background: rgba(94, 136, 220, 0.85);
                border-color: rgba(255, 255, 255, 0.55);
                color: #fff;
            }

            ${R} .qt-acts {
                display: flex;
                flex-direction: column;
                gap: var(--qt-gap);
            }
            ${R} .qt-row {
                display: flex;
                gap: var(--qt-gap);
                justify-content: flex-end;
                align-items: flex-end;
            }
            ${R}[data-swap] .qt-row { flex-direction: row-reverse; }
            ${R} .qt-btn {
                padding: 0;
                border-radius: 50%;
                cursor: pointer;
                font-family: inherit;
                line-height: 1;
                -webkit-appearance: none;
                appearance: none;
            }
            ${R} .qt-act {
                width: var(--qt-act);
                height: var(--qt-act);
                font-size: calc(var(--qt-act) * 0.38);
            }
            ${R} .qt-mini {
                width: var(--qt-mini);
                height: var(--qt-mini);
                font-size: calc(var(--qt-mini) * 0.42);
            }
            ${R} .qt-attack { background: rgba(142, 46, 56, 0.6); }
            ${R} .qt-interact { background: rgba(32, 78, 136, 0.6); }
            ${R} .qt-bomb { background: rgba(70, 62, 44, 0.6); }
            ${R} .qt-jump { background: rgba(176, 108, 32, 0.62); }
            ${R} .qt-auto { background: rgba(46, 98, 72, 0.6); }
            ${R} .qt-btn.on {
                transform: scale(0.92);
                filter: brightness(1.5);
            }
        `;
        document.head.appendChild(style);
    }

    return { create, style, injectStyles };
})();

if (typeof module !== 'undefined') module.exports = QuestTouch;
