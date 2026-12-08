// ============================================================================
// Nine Lives Run: the on-screen controller (SPEC §10.50)
//
// Pixel Quest's shared controller (quest/quest-touch.js, QuestTouch), with a
// platformer's buttons: the pad walks (up jumps, held higher; down goes into a mouse
// hole or a chute); the big button jumps (held, higher); the wind runs (a tap on, a tap
// off); the paw gives the hero back to the stroll; pause and settings sit
// above. The same settings as Quest's: touchControls, touchScale,
// touchPosition, touchSwap. Pad presses never reach the page's gestures.
//
//   new NineTouch({ pad(dirs), jump(), jumpUp(), run(on), auto(), pause(), settings(), paused() })
//   .mount(config, bottomInset)  .destroy()  .height()  (CSS px it covers at the bottom)
// ============================================================================

class NineTouch {
    constructor(on) {
        this.on = on;
        this.ctl = null;
        this.running = false;
    }

    mount(c, bottom = 0) {
        this.destroy();
        if (!c.touchControls) return;
        this.running = false;
        this.ctl = QuestTouch.create({
            id: 'nine-touch',
            settings: c,
            isolate: true,
            bottom,
            pad: {
                press: () => {},
                move: () => {},
                set: d => this.on.pad(d),
                release: () => this.on.pad({ left: false, right: false, up: false, down: false }),
            },
            rows: [
                [
                    { name: 'pause', cls: 'qt-mini', glyph: '⏸️', label: 'Pause', press: () => { this.on.pause(); this.sync(); } },
                    { cls: 'qt-mini', glyph: '⚙️', label: 'Settings', press: () => this.on.settings() },
                ],
                [
                    { name: 'auto', cls: 'qt-mini qt-bomb', glyph: '🐾', label: 'Let it stroll (the autoplay takes over)', press: () => { this.setRun(false); this.on.auto(); } },
                    { name: 'run', cls: 'qt-act qt-interact', glyph: '💨', label: 'Run (tap on, tap off)', press: () => this.setRun(!this.running) },
                    { name: 'jump', cls: 'qt-act qt-attack', glyph: '⬆️', label: 'Jump (hold for higher)', press: () => this.on.jump(), release: () => this.on.jumpUp?.() },
                ],
            ],
        });
        this.sync();
    }

    setRun(on) {
        this.running = on;
        this.on.run(on);
        this.ctl?.buttons.run?.classList.toggle('on', on);
    }

    sync() {
        const b = this.ctl?.buttons.pause;
        if (!b) return;
        const p = this.on.paused();
        b.textContent = p ? '▶️' : '⏸️';
        b.title = p ? 'Resume' : 'Pause';
        b.setAttribute('aria-label', b.title);
    }

    // How much of the bottom of the window the controls cover (0 unless they sit at the bottom)
    height() {
        if (!this.ctl || this.ctl.root.dataset.pos !== 'bottom') return 0;
        const r = this.ctl.root;
        const top = Math.min(r.querySelector('.qt-pad').getBoundingClientRect().top, r.querySelector('.qt-acts').getBoundingClientRect().top);
        return Math.max(0, innerHeight - top + 4);
    }

    destroy() {
        if (this.ctl) { this.ctl.destroy(); this.ctl = null; }
    }
}

if (typeof module !== 'undefined') module.exports = NineTouch;
