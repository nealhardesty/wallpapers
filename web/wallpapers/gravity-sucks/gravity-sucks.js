// ============================================================================
// Gravity Sucks — wallpaper manager (SPEC §10.56).
//
// Single-player autonomous + playable Space Pulls–inspired gravitational arena:
//   - All planets (including yours) are piloted by multi-archetype NPCs until
//     you take over via WASD/Arrows, mouse click, or touch tap/drag.
//   - Fixed 60 Hz simulation accumulator (dt clamped at 100 ms).
//   - Zero audio, zero network, zero external images.
// ============================================================================

class GravitySucksAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.paused = false;
        this.frameId = 0;
        this.lastTime = 0;
        this.acc = 0;
        this.time = 0;
        this.scrollX = 0.5;
        this.width = 0;
        this.height = 0;
        this.listeners = [];

        // Intentional takeover & input state
        this.heldKeys = new Set();
        this.nudgeDir = { x: 0, y: 0, until: 0 };
        this.shiftBoost = false;
        this.mouseBoost = false;
        this.touchBoost = false;
        this.steerPointerId = null;
        this.pendingTouchId = null;
        this.lastPointerType = null;
        this.touchPoint = null;
        this.pointerSteer = { x: 0, y: 0, active: false };
        this.lastInputAt = 0;
        this.touchUi = null;

        this.renderer = new GravityArt.Renderer();
        this.records = GravityLogic.normalizeRecords(this.host.storage?.get?.('records'));
        this.world = null;
    }

    // ---- Lifecycle ----------------------------------------------------------
    start() {
        if (this.running) return;
        this.running = true;

        const canvas = this.canvas = document.createElement('canvas');
        canvas.id = 'gravity-sucks-canvas';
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

        this._seedUniverse();
        this._resize();
        this._syncTouchAction();
        this._setupTouchUi();
        this._listen();
        this._pushRecordsFeed();

        // Draw a complete live first frame immediately before the stage fades in
        this._draw(0);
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

    onScroll(x) {
        this.scrollX = x;
    }

    onQuality(quality) {
        if (this.world) this.world.setDensity(quality.density);
        this._resize();
    }

    applySettings(config) {
        const prev = this.config;
        this.config = config;
        if (!this.world) return;
        if (prev.worldSize !== config.worldSize || prev.equalStart !== config.equalStart) {
            this._seedUniverse();
            return;
        }
        this.world.config = { ...this.world.config, ...config };
        this.world.applyPlayerAppearance();
        if (JSON.stringify(prev.aiTypes) !== JSON.stringify(config.aiTypes) || prev.difficulty !== config.difficulty) {
            this.world.applyAiSettings();
        }
        if (prev.camera !== config.camera && !this.world.manual) {
            this.world.directorHold = 0;
        }
        if (prev.events === 'off' && config.events !== 'off') {
            this.world.nextCosmicAt = this.world.time + 10;
        }
        if (!config.touch) this._clearPointerInputs();
        this._syncTouchAction();
        if (!config.keyboard) { this.heldKeys.clear(); this.shiftBoost = false; }
        if (prev.touchControls !== config.touchControls || prev.theme !== config.theme) {
            this._setupTouchUi();
        }
        this._syncTouchUi();
    }

    onAction(name) {
        if (name === 'resetRecords') {
            this.records = GravityLogic.emptyRecords();
            if (!this.host.params.thumb) this.host.storage?.set?.('records', this.records);
            this._pushRecordsFeed();
            this.host.toast?.('Records cleared');
        }
    }

    // ---- Seeding & Simulation Loop ------------------------------------------
    _seedUniverse() {
        const seed = Math.floor(Math.random() * 2147483647) || 7;
        this.world = new GravityLogic.World({
            seed,
            config: this.config,
            density: this.host.quality?.density ?? 1,
        });
        // Warm up 12 s in mixed-start mode so frame 1 is immediately lively;
        // in equal-start mode keep everyone at 100 mass from the starting gun.
        const warmupTicks = this.config.equalStart ? 12 : 60 * 12;
        for (let i = 0; i < warmupTicks; i++) this.world.step(GravityLogic.STEP_DT);
        this.world.vfx.length = 0;
        this.world.recordsQueue.length = 0;
        this.world.deathCard = null;
        this.world.playerRespawn = null;
        this.world.shake = 0;
        if (!this.world.getPlayer()) this.world._respawnPlayer();
        this.renderer.prevCamX = null;
        this.renderer.prevCamY = null;
        this.renderer.zoom = 1;
        this._clearHeldInputs();
        this.world.setManual(false);
        this._syncTouchUi();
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
            // Auto-return to NPC autopilot after idleReturn seconds with no input
            if (this.world.manual && !this._hasActiveHold()) {
                const idleLimit = this.config.idleReturn || 10;
                if (this.time - this.lastInputAt >= idleLimit) {
                    this._releaseManual(false);
                }
            }

            this._pushInputToWorld();

            this.acc += dt;
            const step = GravityLogic.STEP_DT;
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

        this._draw(dt);
        this.frameId = requestAnimationFrame(t => this._frame(t));
    }

    _draw(dt) {
        if (!this.ctx || !this.world) return;
        const idleLimit = this.config.idleReturn || 10;
        const manualIdleLeft = this.world.manual && !this._hasActiveHold()
            ? Math.max(0, idleLimit - (this.time - this.lastInputAt))
            : null;
        this.renderer.draw(this.ctx, this.canvas, this.world, {
            width: this.width,
            height: this.height,
            dt,
            time: this.time,
            config: this.config,
            quality: this.host.quality,
            insets: this.host.insets || { top: 0, right: 0, bottom: 0, left: 0 },
            reducedMotion: !!this.host.reducedMotion,
            scrollX: this.scrollX,
            manualIdleLeft,
            showTouchHint: !!this.touchUi,
            touchPoint: this.touchPoint,
        });
    }

    _drainRecords() {
        if (!this.world.recordsQueue.length) return;
        let updated = false;
        while (this.world.recordsQueue.length) {
            const run = this.world.recordsQueue.shift();
            const res = GravityLogic.mergeRunRecord(this.records, run);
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
            status: { records: GravityLogic.formatRecordsStatus(this.records) },
        });
    }

    // ---- Intentional Takeover & Input Wiring --------------------------------
    _hasActiveHold() {
        return this.heldKeys.size > 0 || this.time < this.nudgeDir.until || this.shiftBoost || this.mouseBoost || this.touchBoost || this.steerPointerId !== null;
    }

    _engageManual(showToast = false) {
        if (!this.world) return;
        const wasManual = this.world.manual;
        this.world.setManual(true);
        this.lastInputAt = this.time;
        if (!wasManual) {
            this._syncTouchUi();
            if (showToast) this.host.toast?.('🎮 Manual control — WASD/Mouse steer · Shift Boost · 1/Space Shield · Esc Auto');
        }
    }

    _releaseManual(announce = true) {
        if (!this.world || !this.world.manual) return;
        this._clearHeldInputs();
        this.world.setManual(false);
        this._syncTouchUi();
        if (announce) this.host.toast?.('🤖 Autopilot resumed');
    }

    _trySkipRespawn() {
        const dc = this.world?.deathCard;
        if (!this.world?.playerRespawn || !dc || !this.world.manual) return false;
        if ((dc.duration - dc.left) < 0.7) return false;
        this.world.respawnNow();
        this.lastInputAt = this.time;
        return true;
    }

    _syncTouchAction() {
        const val = !this.host.params.thumb && this.config.touch ? 'none' : '';
        document.documentElement.style.touchAction = val;
        document.body.style.touchAction = val;
    }

    _clearPointerInputs() {
        this.mouseBoost = false;
        this.touchBoost = false;
        this.steerPointerId = null;
        this.pendingTouchId = null;
        this.touchPoint = null;
        this.pointerSteer.active = false;
    }

    _clearHeldInputs() {
        this.heldKeys.clear();
        this.nudgeDir.until = 0;
        this.shiftBoost = false;
        this._clearPointerInputs();
    }

    _steerFromScreenPoint(clientX, clientY) {
        this.nudgeDir.until = 0;
        const cx = this.width * 0.5;
        const cy = this.height * 0.5;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist <= 6) {
            this.pointerSteer.x = 0;
            this.pointerSteer.y = 0;
        } else {
            const reach = Math.max(40, Math.min(this.width, this.height) * 0.28);
            const norm = Math.max(reach, dist);
            this.pointerSteer.x = dx / norm;
            this.pointerSteer.y = dy / norm;
        }
        this.pointerSteer.active = true;
    }

    _pushInputToWorld() {
        if (!this.world || !this.world.manual) return;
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
            x: sx,
            y: sy,
            boost: this.shiftBoost || this.mouseBoost || this.touchBoost,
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

        // WASD + Arrow steering, Shift Boost, Space / 1 Shield, Esc Auto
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
                this._engageManual(false);
                this.shiftBoost = true;
                this.lastInputAt = this.time;
                return;
            }
            if (e.key === ' ') {
                e.preventDefault();
                if (!e.repeat) {
                    if (this._trySkipRespawn()) return;
                    this._engageManual(false);
                    this.world?.triggerRingNow();
                }
                return;
            }
            const dir = KEY_DIR[e.key.toLowerCase()];
            if (!dir) return;
            e.preventDefault();
            this._engageManual(false);
            this.heldKeys.add(dir);
            this.lastInputAt = this.time;
        });

        on(document, 'keyup', e => {
            if (e.key === 'Shift') { this.shiftBoost = false; return; }
            const dir = KEY_DIR[e.key.toLowerCase()];
            if (dir) this.heldKeys.delete(dir);
        });

        // Desktop pointer: intentional click engages manual + boosts while held;
        // once engaged, moving cursor steers, right-click raises Asteroid Shield.
        // Touch finger-down steering: while engaged, holding a finger on the canvas steers!
        const isUiTarget = el => !!(el && el.closest && el.closest('#gravity-touch, button, input, select, textarea, a'));
        const isCornerHold = (x, y) => (x < 72 || x > this.width - 72) && (y < 72 || y > this.height - 72);

        on(document, 'pointerdown', e => {
            this.lastPointerType = e.pointerType;
            if (!this.config.touch || isUiTarget(e.target)) return;
            if (e.pointerType === 'touch') {
                if (this._trySkipRespawn()) return;
                // In manual mode (or on non-Android web outside the 72 px corner-hold zones),
                // pressing a finger down takes over immediately and steers continuously while held.
                // On Android live wallpaper (and in corner-hold zones), host.gestures filters out
                // launcher page swipes and 500 ms corner holds first.
                const instant = this.world?.manual || (this.host.kind !== 'android' && !isCornerHold(e.clientX, e.clientY));
                if (instant && this.steerPointerId === null) {
                    if (!this.world?.manual) this._engageManual(false);
                    this.steerPointerId = e.pointerId;
                    this.touchPoint = { x: e.clientX, y: e.clientY };
                    this._steerFromScreenPoint(e.clientX, e.clientY);
                    this.lastInputAt = this.time;
                } else if (this.pendingTouchId === null) {
                    this.pendingTouchId = e.pointerId;
                }
                return;
            }
            if (e.button === 0) {
                if (this._trySkipRespawn()) return;
                this._engageManual(false);
                this.mouseBoost = true;
                this._steerFromScreenPoint(e.clientX, e.clientY);
                this.lastInputAt = this.time;
            } else if (e.button === 2 && this.world?.manual) {
                e.preventDefault();
                this.world.triggerRingNow();
                this.lastInputAt = this.time;
            }
        });

        on(document, 'pointermove', e => {
            if (!this.config.touch || !this.world?.manual) return;
            if (e.pointerType === 'touch') {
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

        // Belt-and-suspenders for iOS/iPadOS Safari & Android Chrome: prevent scroll/pull-to-refresh
        // from hijacking a held finger while steering (or dragging to take over).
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
                this.mouseBoost = false;
            }
        };
        on(document, 'pointerup', endPointer);
        on(document, 'pointercancel', endPointer);

        on(document, 'contextmenu', e => {
            if (this.config.touch && this.world?.manual && !isUiTarget(e.target)) {
                e.preventDefault();
            }
        });

        // Android-safe gestures: tapping or dragging on touch screen from autopilot
        // (when not a launcher page swipe or corner hold) engages manual control.
        // Scoped strictly to touch pointers so mouse click-drag-release never shows the touch reticle or drops follow-the-mouse.
        this.listeners.push(this.host.gestures({
            tap: (x, y) => {
                if (this.lastPointerType !== 'touch' || !this.config.touch || this.world?.manual || isCornerHold(x, y)) return;
                this._engageManual(false);
                const dx = x - this.width * 0.5, dy = y - this.height * 0.5;
                const dist = Math.hypot(dx, dy);
                if (dist > 6) {
                    this.nudgeDir = { x: dx / dist, y: dy / dist, until: this.time + 0.45 };
                }
                this.lastInputAt = this.time;
            },
            start: (x, y) => {
                if (this.lastPointerType !== 'touch' || !this.config.touch || this.steerPointerId !== null) return;
                this._engageManual(false);
                if (this.pendingTouchId !== null) {
                    this.steerPointerId = this.pendingTouchId;
                    this.pendingTouchId = null;
                }
                this.touchPoint = { x, y };
                this._steerFromScreenPoint(x, y);
                this.lastInputAt = this.time;
            },
            move: (x, y) => {
                if (this.lastPointerType !== 'touch' || !this.config.touch || !this.world?.manual || this.steerPointerId !== null) return;
                this.touchPoint = { x, y };
                this._steerFromScreenPoint(x, y);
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

    // ---- Phone / Tablet On-Screen Shield, Boost & Auto Buttons (manual only) -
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

        const th = GravityArt.THEMES[this.config.theme] || GravityArt.THEMES.classic;
        const root = document.createElement('div');
        root.id = 'gravity-touch';
        Object.assign(root.style, {
            position: 'fixed',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: '5',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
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
                minWidth: '52px',
                minHeight: '48px',
                padding: '0 16px',
                borderRadius: '24px',
                border: `1px solid ${accent || th.hudBorder}`,
                background: th.hudBg,
                color: th.hudText,
                font: '600 14px system-ui, -apple-system, sans-serif',
                letterSpacing: '0.01em',
                cursor: 'pointer',
                touchAction: 'none',
                backdropFilter: 'blur(8px)',
                webkitBackdropFilter: 'blur(8px)',
                boxShadow: '0 4px 16px rgba(0, 0, 0, 0.35)',
                transition: 'transform 80ms ease, opacity 140ms ease',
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

        const shieldBtn = makeBtn({
            label: '🛡️ Shield',
            aria: 'Activate asteroid shield',
            onDown: () => {
                this._engageManual(false);
                this.world?.triggerRingNow();
                this.lastInputAt = this.time;
            },
        });

        const boostBtn = makeBtn({
            label: '🔥 Boost',
            aria: 'Hold to boost speed',
            accent: '#ff9d5c',
            onDown: () => {
                this._engageManual(false);
                this.touchBoost = true;
                this.lastInputAt = this.time;
            },
            onUp: () => {
                this.touchBoost = false;
            },
        });

        const autoBtn = makeBtn({
            label: '🤖 Auto',
            aria: 'Return to autopilot',
            onDown: () => this._releaseManual(true),
        });
        autoBtn.style.padding = '0 13px';

        root.append(shieldBtn, boostBtn, autoBtn);
        document.body.appendChild(root);
        this.touchUi = { root, shieldBtn, boostBtn, autoBtn };
        this._syncTouchUiPosition();
        this._syncTouchUi();
    }

    _syncTouchUiPosition() {
        if (!this.touchUi) return;
        const bottomInset = this.host.insets?.bottom || 0;
        this.touchUi.root.style.bottom = `calc(${16 + bottomInset}px + env(safe-area-inset-bottom, 0px))`;
    }

    _syncTouchUi() {
        if (!this.touchUi || !this.world) return;
        const { root, shieldBtn, boostBtn, autoBtn } = this.touchUi;
        const manual = this.world.manual;
        root.hidden = !manual;
        root.style.display = manual ? 'flex' : 'none';
        shieldBtn.hidden = !manual;
        boostBtn.hidden = !manual;
        autoBtn.hidden = !manual;

        if (manual) {
            const p = this.world.getPlayer();
            const isBh = !p || p.stage >= 6;
            const ringCd = p ? p.ringCooldown : 0;
            const ringReady = !isBh && ringCd <= 0 && p.mass >= 130;
            const boostReady = !isBh && p.mass >= 115;

            const shieldTxt = isBh ? '🕳️ Singularity'
                : p.ring ? '🛡️ Active'
                : ringCd > 0 ? `🛡️ ${Math.ceil(ringCd)}s`
                : '🛡️ Shield';
            if (shieldBtn.textContent !== shieldTxt) shieldBtn.textContent = shieldTxt;
            shieldBtn.style.opacity = ringReady || p?.ring ? '1' : '0.48';

            const boostTxt = isBh ? '🕳️ Pulling' : this.touchBoost ? '🔥 Boosting' : '🔥 Boost';
            if (boostBtn.textContent !== boostTxt) boostBtn.textContent = boostTxt;
            boostBtn.style.opacity = boostReady ? '1' : '0.48';
        }
    }

    _destroyTouchUi() {
        if (!this.touchUi) return;
        this.touchUi.root.remove();
        this.touchUi = null;
        this.touchBoost = false;
    }

    // ---- Declared Catalog Shortcut Handlers ---------------------------------
    // Handles WASD/Arrow keys forwarded by the player before the stage iframe is clicked.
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
        this._engageManual(false);
        this.nudgeDir = { x: vec[0], y: vec[1], until: this.time + 0.45 };
        this.lastInputAt = this.time;
    }

    ringKey() {
        this._engageManual(false);
        const ok = this.world?.triggerRingNow();
        if (ok) return '🛡️ Asteroid shield deployed (−10% mass)';
        const p = this.world?.getPlayer();
        if (!p) return;
        if (p.stage >= 6) return 'Black holes need no shield';
        if (p.ringCooldown > 0) return `Shield recharging (${Math.ceil(p.ringCooldown)}s)`;
        return 'Need at least 130 mass for asteroid shield';
    }

    triggerEventKey() {
        const ev = this.world?.triggerCosmicEvent();
        if (!ev) return 'Universe is already collapsing';
        return `✨ ${GravityLogic.EVENT_META[ev.kind].name}`;
    }

    triggerCollapseKey() {
        const c = this.world?.triggerBlackHoleShowcase();
        if (!c) return;
        return '🕳️ Black hole formed — Universe Collapse!';
    }

    cycleCamera() {
        const order = ['player', 'leader', 'director'];
        const labels = { player: '🪐 Following your planet', leader: '👑 Following the leader', director: '🎬 Director cam' };
        const next = order[(order.indexOf(this.config.camera) + 1) % order.length];
        this.config = { ...this.config, camera: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return labels[next];
    }

    cycleHud() {
        const order = ['adaptive', 'minimal', 'full', 'off'];
        const labels = { adaptive: 'HUD: Adaptive', minimal: 'HUD: Minimal', full: 'HUD: Full', off: 'HUD: Hidden' };
        const next = order[(order.indexOf(this.config.hud) + 1) % order.length];
        this.config = { ...this.config, hud: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return labels[next];
    }

    cycleTheme() {
        const order = GravityArt.THEME_ORDER;
        const next = order[(order.indexOf(this.config.theme) + 1) % order.length];
        this.config = { ...this.config, theme: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return `Theme: ${GravityArt.THEMES[next].name}`;
    }

    newUniverseKey() {
        this._seedUniverse();
        return '🌌 A new universe begins';
    }
}
