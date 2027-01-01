// ============================================================================
// Fringe Patrol — wallpaper manager (SPEC §10.61).
//
// Faithful Ben Haller "Lunatic Fringe" (1991) tribute with smart touch +
// classic 1991 rotate/thrust controls, zero on-screen buttons in autopilot,
// and persistent high-score records.
// ============================================================================

class FringePatrolAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.paused = false;
        this.frameId = 0;
        this.lastTime = 0;
        this.acc = 0;
        this.time = 0;
        this.width = 0;
        this.height = 0;
        this.listeners = [];

        // Input state
        this.heldKeys = new Set();
        this.nudgeDir = { x: 0, y: 0, until: 0 };
        this.shiftTurbo = false;
        this.spaceFire = false;
        this.mouseFire = false;
        this.touchTurbo = false;
        this.touchFire = false;
        this.touchTurn = 0;
        this.touchThrust = false;
        this.steerPointerId = null;
        this.pendingTouchId = null;
        this.lastPointerType = null;
        this.touchPoint = null;
        this.pointerSteer = { x: 0, y: 0, active: false };
        this.lastInputAt = 0;
        this.touchUi = null;

        this.renderer = new FringeArt.Renderer();
        this.records = FringeLogic.normalizeRecords(this.host.storage?.get?.('records'));
        this.world = null;
    }

    start() {
        if (this.running) return;
        this.running = true;

        const canvas = this.canvas = document.createElement('canvas');
        canvas.id = 'fringe-patrol-canvas';
        Object.assign(canvas.style, {
            position: 'fixed',
            inset: '0',
            width: '100%',
            height: '100%',
            zIndex: '-1',
            pointerEvents: 'none',
        });
        document.body.appendChild(canvas);
        this.ctx = canvas.getContext('2d', { alpha: false });

        this.world = new FringeLogic.World({
            seed: Math.floor(Math.random() * 2147483647) || 7,
            config: this.config,
            density: this.host.quality?.density ?? 1,
        });
        // Warm up 3 s so frame 1 is immediately lively with alien skirmishes
        for (let i = 0; i < 180; i++) this.world.step(FringeLogic.STEP_DT);
        this.world.recordsQueue.length = 0;

        this._resize();
        this._syncTouchAction();
        this._setupTouchUi();
        this._listen();
        this._pushRecordsFeed();
        this._draw();

        this.lastTime = 0;
        this.frameId = requestAnimationFrame(t => this._frame(t));
    }

    stop() {
        if (!this.running) return;
        this.running = false;
        cancelAnimationFrame(this.frameId);
        for (const off of this.listeners) off();
        this.listeners.length = 0;
        this._destroyTouchUi();
        document.documentElement.style.touchAction = '';
        document.body.style.touchAction = '';
        this.canvas?.remove();
        this.canvas = null;
        this.ctx = null;
    }

    onPause() {
        this.paused = true;
        this._clearHeldInputs();
    }

    onResume() {
        this.paused = false;
        this.lastTime = 0;
    }

    onQuality(quality) {
        this.world?.setDensity(quality.density);
        this._resize();
    }

    applySettings(config) {
        const prev = this.config;
        this.config = config;
        if (!this.world) return;
        this.world.config = { ...this.world.config, ...config };
        if (!config.touch) this._clearPointerInputs();
        this._syncTouchAction();
        if (!config.keyboard) { this.heldKeys.clear(); this.shiftTurbo = false; this.spaceFire = false; }
        if (prev.touchControls !== config.touchControls || prev.steerMode !== config.steerMode) {
            this._setupTouchUi();
        }
        this._syncTouchUi();
    }

    onAction(name) {
        if (name === 'resetRecords') {
            this.records = FringeLogic.emptyRecords();
            if (!this.host.params.thumb) this.host.storage?.set?.('records', this.records);
            this._pushRecordsFeed();
            this.host.toast?.('High scores cleared');
        }
    }

    _resize() {
        if (!this.canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        const cw = Math.max(1, Math.round(this.width * dpr));
        const ch = Math.max(1, Math.round(this.height * dpr));
        if (this.canvas.width !== cw) this.canvas.width = cw;
        if (this.canvas.height !== ch) this.canvas.height = ch;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this._syncTouchUiPosition();
    }

    _frame(now) {
        if (!this.running) return;
        const dt = this.lastTime ? Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000)) : 0;
        this.lastTime = now;
        this.time += dt;

        if (!this.paused && this.world) {
            if (this.world.manual && !this._hasActiveHold()) {
                const idleLimit = this.config.idleReturn || 12;
                if (this.time - this.lastInputAt >= idleLimit) {
                    this._releaseManual(false);
                }
            }
            this._pushInputToWorld();

            this.acc += dt;
            const step = FringeLogic.STEP_DT;
            let steps = 0;
            while (this.acc >= step && steps < 10) {
                this.world.step(step);
                this.acc -= step;
                steps++;
            }
            if (this.acc > step * 4) this.acc = 0;

            this._drainRecords();
            this._syncTouchUi();
        }
        this._draw();
        this.frameId = requestAnimationFrame(t => this._frame(t));
    }

    _draw() {
        if (!this.ctx || !this.world) return;
        this.renderer.draw(this.ctx, this.world, {
            width: this.width,
            height: this.height,
            config: this.config,
            insets: this.host.insets || { bottom: 0 },
            touchPoint: this.touchPoint,
        });
    }

    _drainRecords() {
        if (!this.world.recordsQueue.length) return;
        let updated = false;
        while (this.world.recordsQueue.length) {
            const run = this.world.recordsQueue.shift();
            const res = FringeLogic.mergeRunRecord(this.records, run);
            if (res.changed) {
                this.records = res.records;
                updated = true;
            }
        }
        if (updated) {
            if (!this.host.params.thumb) this.host.storage?.set?.('records', this.records);
            this._pushRecordsFeed();
        }
    }

    _pushRecordsFeed() {
        this.host.panel?.({
            status: { records: FringeLogic.formatRecordsStatus(this.records) },
        });
    }

    _hasActiveHold() {
        return this.heldKeys.size > 0 || this.time < this.nudgeDir.until
            || this.shiftTurbo || this.spaceFire || this.mouseFire
            || this.touchTurbo || this.touchFire || this.touchTurn !== 0 || this.touchThrust
            || this.steerPointerId !== null;
    }

    _engageManual() {
        if (!this.world) return;
        this.world.setManual(true);
        this.lastInputAt = this.time;
        this._syncTouchUi();
    }

    _releaseManual(announce = true) {
        if (!this.world || !this.world.manual) return;
        this._clearHeldInputs();
        this.world.setManual(false);
        this._syncTouchUi();
        if (announce) this.host.toast?.('🤖 Autopilot resumed');
    }

    _syncTouchAction() {
        const val = !this.host.params.thumb && this.config.touch ? 'none' : '';
        document.documentElement.style.touchAction = val;
        document.body.style.touchAction = val;
    }

    _clearPointerInputs() {
        this.mouseFire = false;
        this.touchTurbo = false;
        this.touchFire = false;
        this.touchTurn = 0;
        this.touchThrust = false;
        this.steerPointerId = null;
        this.pendingTouchId = null;
        this.touchPoint = null;
        this.pointerSteer.active = false;
    }

    _clearHeldInputs() {
        this.heldKeys.clear();
        this.nudgeDir.until = 0;
        this.shiftTurbo = false;
        this.spaceFire = false;
        this._clearPointerInputs();
    }

    _steerFromScreenPoint(clientX, clientY) {
        this.nudgeDir.until = 0;
        const dx = clientX - this.width * 0.5;
        const dy = clientY - this.height * 0.5;
        const dist = Math.hypot(dx, dy);
        if (dist <= 6) {
            this.pointerSteer.x = 0;
            this.pointerSteer.y = 0;
        } else {
            const reach = Math.max(40, Math.min(this.width, this.height) * 0.25);
            const norm = Math.max(reach, dist);
            this.pointerSteer.x = dx / norm;
            this.pointerSteer.y = dy / norm;
        }
        this.pointerSteer.active = true;
    }

    _pushInputToWorld() {
        if (!this.world || !this.world.manual) return;
        const mode = this.config.steerMode || 'smart';
        const autoFire = this.steerPointerId !== null && this.config.autoFireTouch !== false && mode === 'smart';

        if (mode === 'classic') {
            let turn = this.touchTurn;
            if (this.heldKeys.has('left')) turn -= 1;
            if (this.heldKeys.has('right')) turn += 1;
            this.world.setManualInput({
                mode: 'classic',
                turn: Math.max(-1, Math.min(1, turn)),
                thrust: this.heldKeys.has('up') || this.touchThrust,
                fire: this.spaceFire || this.mouseFire || this.touchFire,
                turbo: this.shiftTurbo || this.touchTurbo,
            });
            return;
        }

        let sx = 0, sy = 0;
        if (this.heldKeys.size > 0) {
            if (this.heldKeys.has('left')) sx -= 1;
            if (this.heldKeys.has('right')) sx += 1;
            if (this.heldKeys.has('up')) sy -= 1;
            if (this.heldKeys.has('down')) sy += 1;
            const len = Math.hypot(sx, sy);
            if (len > 1) { sx /= len; sy /= len; }
        } else if (this.time < this.nudgeDir.until) {
            sx = this.nudgeDir.x;
            sy = this.nudgeDir.y;
        } else if (this.pointerSteer.active) {
            sx = this.pointerSteer.x;
            sy = this.pointerSteer.y;
        }
        this.world.setManualInput({
            mode: 'smart',
            x: sx,
            y: sy,
            fire: this.spaceFire || this.mouseFire || this.touchFire || autoFire,
            turbo: this.shiftTurbo || this.touchTurbo,
        });
    }

    _listen() {
        const on = (target, type, fn, opts) => {
            target.addEventListener(type, fn, opts);
            this.listeners.push(() => target.removeEventListener(type, fn, opts));
        };
        on(window, 'resize', () => this._resize());
        on(window, 'blur', () => this._clearHeldInputs());
        if (this.host.params.thumb) return;

        const KEY_DIR = {
            w: 'up', arrowup: 'up',
            s: 'down', arrowdown: 'down',
            a: 'left', arrowleft: 'left',
            d: 'right', arrowright: 'right',
        };

        on(document, 'keydown', e => {
            if (!this.config.keyboard || e.metaKey || e.ctrlKey || e.altKey) return;
            if (e.target?.closest?.('input, select, textarea')) return;
            if (e.key === 'Escape') {
                if (this.world?.manual) { e.preventDefault(); this._releaseManual(true); }
                return;
            }
            if (e.key === 'Shift') {
                this._engageManual();
                this.shiftTurbo = true;
                this.lastInputAt = this.time;
                return;
            }
            if (e.key === ' ') {
                e.preventDefault();
                this._engageManual();
                this.spaceFire = true;
                this.lastInputAt = this.time;
                return;
            }
            const dir = KEY_DIR[e.key.toLowerCase()];
            if (!dir) return;
            e.preventDefault();
            this._engageManual();
            this.heldKeys.add(dir);
            this.lastInputAt = this.time;
        });

        on(document, 'keyup', e => {
            if (e.key === 'Shift') { this.shiftTurbo = false; return; }
            if (e.key === ' ') { this.spaceFire = false; return; }
            const dir = KEY_DIR[e.key.toLowerCase()];
            if (dir) this.heldKeys.delete(dir);
        });

        const isUiTarget = el => !!(el && el.closest && el.closest('#fringe-touch, button, input, select, textarea, a'));
        const isCornerHold = (x, y) => (x < 72 || x > this.width - 72) && (y < 72 || y > this.height - 72);

        on(document, 'pointerdown', e => {
            this.lastPointerType = e.pointerType;
            if (!this.config.touch || isUiTarget(e.target)) return;
            if (e.pointerType === 'touch') {
                const instant = this.world?.manual || (this.host.kind !== 'android' && !isCornerHold(e.clientX, e.clientY));
                if (instant && this.steerPointerId === null) {
                    if (!this.world?.manual) this._engageManual();
                    this.steerPointerId = e.pointerId;
                    if ((this.config.steerMode || 'smart') === 'smart') {
                        this.touchPoint = { x: e.clientX, y: e.clientY };
                        this._steerFromScreenPoint(e.clientX, e.clientY);
                    }
                    this.lastInputAt = this.time;
                } else if (this.pendingTouchId === null) {
                    this.pendingTouchId = e.pointerId;
                }
                return;
            }
            if (e.button === 0) {
                this._engageManual();
                this.mouseFire = true;
                this._steerFromScreenPoint(e.clientX, e.clientY);
                this.lastInputAt = this.time;
            } else if (e.button === 2 && this.world?.manual) {
                e.preventDefault();
                this.world.triggerHyperJump();
                this.lastInputAt = this.time;
            }
        });

        on(document, 'pointermove', e => {
            if (!this.config.touch || !this.world?.manual) return;
            if (e.pointerType === 'touch') {
                if ((this.config.steerMode || 'smart') !== 'smart') return;
                if (this.steerPointerId === null && !isUiTarget(e.target)) {
                    this.steerPointerId = e.pointerId;
                }
                if (e.pointerId === this.steerPointerId) {
                    this.touchPoint = { x: e.clientX, y: e.clientY };
                    this._steerFromScreenPoint(e.clientX, e.clientY);
                    this.lastInputAt = this.time;
                }
                return;
            }
            this._steerFromScreenPoint(e.clientX, e.clientY);
            this.lastInputAt = this.time;
        });

        on(document, 'touchmove', e => {
            if (this.config.touch && e.cancelable && !isUiTarget(e.target)) {
                e.preventDefault();
            }
        }, { passive: false });

        const endPointer = e => {
            if (e.pointerType === 'touch') {
                if (e.pointerId === this.pendingTouchId) this.pendingTouchId = null;
                if (e.pointerId === this.steerPointerId) {
                    this.steerPointerId = null;
                    this.touchPoint = null;
                    this.pointerSteer.active = false;
                }
            } else if (e.button === 0 || e.type === 'pointercancel') {
                this.mouseFire = false;
            }
        };
        on(document, 'pointerup', endPointer);
        on(document, 'pointercancel', endPointer);

        on(document, 'contextmenu', e => {
            if (this.config.touch && this.world?.manual && !isUiTarget(e.target)) {
                e.preventDefault();
            }
        });

        this.listeners.push(this.host.gestures({
            tap: (x, y) => {
                if (this.lastPointerType !== 'touch' || !this.config.touch || this.world?.manual || isCornerHold(x, y)) return;
                this._engageManual();
                const dx = x - this.width * 0.5, dy = y - this.height * 0.5;
                const dist = Math.hypot(dx, dy);
                if (dist > 6) this.nudgeDir = { x: dx / dist, y: dy / dist, until: this.time + 0.4 };
                this.lastInputAt = this.time;
            },
            start: (x, y) => {
                if (this.lastPointerType !== 'touch' || !this.config.touch || this.steerPointerId !== null) return;
                this._engageManual();
                if (this.pendingTouchId !== null) {
                    this.steerPointerId = this.pendingTouchId;
                    this.pendingTouchId = null;
                }
                if ((this.config.steerMode || 'smart') === 'smart') {
                    this.touchPoint = { x, y };
                    this._steerFromScreenPoint(x, y);
                }
                this.lastInputAt = this.time;
            },
            move: (x, y) => {
                if (this.lastPointerType !== 'touch' || !this.config.touch || !this.world?.manual || this.steerPointerId !== null) return;
                if ((this.config.steerMode || 'smart') === 'smart') {
                    this.touchPoint = { x, y };
                    this._steerFromScreenPoint(x, y);
                }
                this.lastInputAt = this.time;
            },
            end: () => {
                if (this.lastPointerType !== 'touch') return;
                if (this.steerPointerId === null) {
                    this.touchPoint = null;
                    this.pointerSteer.active = false;
                }
            },
        }));
    }

    // ---- On-screen Touch Buttons (hidden in autopilot; appear while playing) -
    _wantsTouchUi() {
        if (this.host.params.thumb) return false;
        const pref = this.config.touchControls || 'auto';
        if (pref === 'on') return true;
        if (pref === 'off') return false;
        return this.host.kind === 'android'
            || (typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches);
    }

    _setupTouchUi() {
        this._destroyTouchUi();
        if (!this._wantsTouchUi()) return;

        const root = document.createElement('div');
        root.id = 'fringe-touch';
        Object.assign(root.style, {
            position: 'fixed',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: '5',
            display: 'none',
            alignItems: 'center',
            gap: '8px',
            touchAction: 'none',
            userSelect: 'none',
            webkitUserSelect: 'none',
            pointerEvents: 'auto',
        });

        const makeBtn = ({ label, aria, accent, onDown, onUp }) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.tabIndex = -1;
            btn.textContent = label;
            btn.setAttribute('aria-label', aria);
            Object.assign(btn.style, {
                minWidth: '48px',
                minHeight: '46px',
                padding: '0 14px',
                borderRadius: '23px',
                border: `1px solid ${accent || 'rgba(130, 186, 255, 0.45)'}`,
                background: 'rgba(10, 16, 30, 0.72)',
                color: '#eef6ff',
                font: '600 13px system-ui, -apple-system, sans-serif',
                cursor: 'pointer',
                touchAction: 'none',
                backdropFilter: 'blur(8px)',
                webkitBackdropFilter: 'blur(8px)',
                boxShadow: '0 4px 14px rgba(0,0,0,0.38)',
            });
            let activePid = null;
            btn.addEventListener('pointerdown', e => {
                e.preventDefault();
                e.stopPropagation();
                activePid = e.pointerId;
                try { btn.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
                btn.style.transform = 'scale(0.94)';
                onDown();
            });
            btn.addEventListener('pointermove', e => {
                if (activePid !== null && e.pointerId === activePid) e.stopPropagation();
            });
            const release = e => {
                if (activePid === null || (e.pointerId !== undefined && e.pointerId !== activePid)) return;
                activePid = null;
                btn.style.transform = '';
                onUp?.();
            };
            for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
                btn.addEventListener(type, release);
            }
            btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); });
            return btn;
        };

        const classic = (this.config.steerMode || 'smart') === 'classic';
        const buttons = [];
        if (classic) {
            buttons.push(
                makeBtn({ label: '◀', aria: 'Rotate left', onDown: () => { this.touchTurn = -1; this.lastInputAt = this.time; }, onUp: () => { if (this.touchTurn < 0) this.touchTurn = 0; } }),
                makeBtn({ label: '▶', aria: 'Rotate right', onDown: () => { this.touchTurn = 1; this.lastInputAt = this.time; }, onUp: () => { if (this.touchTurn > 0) this.touchTurn = 0; } }),
                makeBtn({ label: '▲', aria: 'Thrust', accent: '#66f0c8', onDown: () => { this.touchThrust = true; this.lastInputAt = this.time; }, onUp: () => { this.touchThrust = false; } })
            );
        }

        const fireBtn = makeBtn({
            label: '🔥 Fire',
            aria: 'Hold to fire',
            accent: '#ffcf54',
            onDown: () => { this._engageManual(); this.touchFire = true; this.lastInputAt = this.time; },
            onUp: () => { this.touchFire = false; },
        });
        const turboBtn = makeBtn({
            label: '⚡ Turbo',
            aria: 'Hold for turbo thrusters',
            accent: '#66f2ff',
            onDown: () => { this._engageManual(); this.touchTurbo = true; this.lastInputAt = this.time; },
            onUp: () => { this.touchTurbo = false; },
        });
        const hyperBtn = makeBtn({
            label: '✨ Hyper',
            aria: 'Emergency hyper-jump',
            accent: '#c98aff',
            onDown: () => { this._engageManual(); this.world?.triggerHyperJump(); this.lastInputAt = this.time; },
        });
        const autoBtn = makeBtn({
            label: '🤖 Auto',
            aria: 'Return to autopilot',
            onDown: () => this._releaseManual(true),
        });

        buttons.push(fireBtn, turboBtn, hyperBtn, autoBtn);
        root.append(...buttons);
        document.body.appendChild(root);
        this.touchUi = { root, fireBtn, turboBtn, hyperBtn, autoBtn };
        this._syncTouchUiPosition();
        this._syncTouchUi();
    }

    _syncTouchUiPosition() {
        if (!this.touchUi) return;
        const bInset = this.host.insets?.bottom || 0;
        this.touchUi.root.style.bottom = `calc(${16 + bInset}px + env(safe-area-inset-bottom, 0px))`;
    }

    _syncTouchUi() {
        if (!this.touchUi || !this.world) return;
        const { root, hyperBtn } = this.touchUi;
        const manual = this.world.manual;
        root.hidden = !manual;
        root.style.display = manual ? 'flex' : 'none';
        if (manual && this.world.ship) {
            const cd = this.world.ship.hyperCd;
            const txt = cd > 0 ? `✨ ${Math.ceil(cd)}s` : '✨ Hyper';
            if (hyperBtn.textContent !== txt) hyperBtn.textContent = txt;
            hyperBtn.style.opacity = cd > 0 ? '0.5' : '1';
        }
    }

    _destroyTouchUi() {
        if (!this.touchUi) return;
        this.touchUi.root.remove();
        this.touchUi = null;
        this.touchTurbo = false;
        this.touchFire = false;
        this.touchTurn = 0;
        this.touchThrust = false;
    }

    // ---- Catalog Shortcuts --------------------------------------------------
    nudge(key) {
        if (!this.config.keyboard) return;
        const map = {
            w: [0, -1], arrowup: [0, -1],
            s: [0, 1], arrowdown: [0, 1],
            a: [-1, 0], arrowleft: [-1, 0],
            d: [1, 0], arrowright: [1, 0],
        };
        const vec = map[key.toLowerCase()];
        if (!vec) return;
        this._engageManual();
        this.nudgeDir = { x: vec[0], y: vec[1], until: this.time + 0.45 };
        this.lastInputAt = this.time;
    }

    hyperKey() {
        this._engageManual();
        const ok = this.world?.triggerHyperJump();
        return ok ? '✨ Hyper-jump engaged!' : 'Hyper-jump recharging…';
    }

    cycleHud() {
        const order = FringeLogic.HUD_ORDER;
        const labels = { adaptive: 'HUD: Adaptive', minimal: 'HUD: Minimal', full: 'HUD: Classic 1991 Sidebar', off: 'HUD: Hidden' };
        const next = order[(order.indexOf(this.config.hud) + 1) % order.length];
        this.config = { ...this.config, hud: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return labels[next];
    }

    cyclePalette() {
        const order = FringeLogic.PALETTE_ORDER;
        const labels = { classic: '🌌 1991 Mac Color', crt: '📺 Arcade CRT', phosphor: '💚 Green Phosphor' };
        const next = order[(order.indexOf(this.config.palette) + 1) % order.length];
        this.config = { ...this.config, palette: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return labels[next];
    }

    newGameKey() {
        this.world?.resetGame();
        return '👾 Fresh patrol wave 1!';
    }
}
