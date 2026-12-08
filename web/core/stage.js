// The stage: the page each wallpaper runs in (stage.html?w=<id>), inside an
// iframe the player owns, or on its own. It sets up the host before any
// wallpaper code loads, so every module gets frame pacing, pausing and a
// DPR cap without knowing about them. Switching wallpapers throws the whole
// iframe away, which is what guarantees nothing leaks between wallpapers.
//
// The player talks to the stage only through postMessage, because file://
// frames can't reach into each other. Messages carry a `wp` field:
//   stage → player  ready {id}, key {key, held}, rebuild, saved {value}, corner {near},
//                   hold {at, ms, released}   (a corner hold filling, ended, let go)
//                   toast {text, ms}, error {message}, panel {feed}
//                   quality {quality, rung, of}, stats {fps, ms, label, rung, of, tier}
//                   luma {value}, pointer {x, y}   (for the clock overlay, SPEC §4.9)
//   player → stage  apply {config}, key {key, shift}, mode, power {policy},
//                   scroll {x}, pause, resume, action {name, inputs},
//                   sample {x, y, w, h}, track {on}

(function (WP) {
    'use strict';

    const params = WP.parseParams(location.search);
    const embedded = window.parent !== window;
    const tell = message => embedded && window.parent.postMessage({ wp: message.type, ...message }, '*');

    // ?seed= replaces Math.random before any wallpaper code runs, so the
    // same seed draws the same scene.
    if (params.seed) Math.random = WP.seededRandom(Number(params.seed) || 1);

    // ---- Frame pacing ---------------------------------------------------
    // Every module animates through requestAnimationFrame, so wrapping it
    // here caps the frame rate, pauses, and times each frame for all of
    // them at once (SPEC §4.8).
    const nativeFrame = window.requestAnimationFrame.bind(window);
    const queue = new Map();
    let nextId = 1, scheduled = false, last = -Infinity, paused = false, fps = 0;
    // A wallpaper with nothing to animate can idle until a deadline; input,
    // a resize or new settings wake it early (host.idleUntil).
    let idleUntil = 0, idleTimer = null;
    const frames = { count: 0, workMs: 0, recent: [] };   // recent: the last 240 frames' work, for make bench
    let governor = null;

    function schedule() {
        if (scheduled || paused || !queue.size) return;
        const wait = idleUntil - performance.now();
        if (wait > 0) {
            if (!idleTimer && wait < 2 ** 31) idleTimer = setTimeout(wake, wait);
            return;
        }
        scheduled = true;
        nativeFrame(tick);
    }

    function wake() {
        clearTimeout(idleTimer);
        idleTimer = null;
        idleUntil = 0;
        schedule();
    }

    function tick(now) {
        scheduled = false;
        if (paused) return;
        if (!WP.frameDue(now, last, fps)) return schedule();
        last = now;
        const callbacks = [...queue.values()];
        queue.clear();
        const started = performance.now();
        for (const callback of callbacks) {
            try { callback(now); } catch (error) { queueMicrotask(() => { throw error; }); }
        }
        const work = performance.now() - started;
        frames.count++;
        frames.workMs += work;
        frames.recent[frames.count % 240] = work;
        if (governor && governor.sample(work, now)) {
            applyQuality(governor.quality);
            write('wp:perf:' + id, governor.quality.label);
        }
        schedule();
    }

    window.requestAnimationFrame = callback => {
        const id = nextId++;
        queue.set(id, callback);
        schedule();
        return id;
    };
    window.cancelAnimationFrame = id => { queue.delete(id); };

    // ---- Host -------------------------------------------------------------
    const id = WP.entry(params.w) && !WP.entry(params.w).pseudo ? params.w : 'blank';
    const entry = WP.entry(id);
    const kind = WP.hostKind(params, location.protocol);
    const read = WP.store.get, write = WP.store.set;

    const host = WP.host = {
        kind,
        id,
        params,
        // Space kept clear of the host's own chrome: ?insets= (Windows passes
        // its taskbar), else Android's simulated 48 px gesture bar, else none.
        insets: WP.parseInsets(params.insets, kind),
        quality: null,
        frames,
        // Nothing to draw for a while: no frames until `ms` from now (or
        // forever), or until input, a resize or new settings. A still
        // picture costs nothing, and on Android isn't copied either.
        idleUntil(ms = Infinity) {
            idleUntil = performance.now() + ms;
            clearTimeout(idleTimer);
            idleTimer = null;
            schedule();   // a sooner deadline (0: now) takes effect at once
        },
        // The time for anything that depends on it: real, or ?date= ticking
        // forward. Wallpapers use this, never new Date(), so ?date= tests them.
        now: WP.clock(params.date),
        // Taps and drags for interactive wallpapers: { tap(x, y), start(x, y),
        // move(x, y), end() }, all optional, in CSS px. A press that hardly
        // moves is a tap; one that travels is a drag. On Android a quick
        // sideways swipe is the launcher changing pages, so it's neither.
        // Returns a function that stops listening.
        gestures(on) {
            let press = null;
            const down = event => {
                if (event.button > 0) return;
                press = { x: event.clientX, y: event.clientY, at: event.timeStamp, dragging: false, swipe: false };
            };
            const moved = event => {
                if (!press || press.swipe) return;
                const dx = event.clientX - press.x, dy = event.clientY - press.y;
                if (!press.dragging) {
                    if (Math.hypot(dx, dy) < 8) return;
                    if (kind === 'android' && Math.abs(dx) > 1.5 * Math.abs(dy) && event.timeStamp - press.at < 250) {
                        press.swipe = true;
                        return;
                    }
                    press.dragging = true;
                    on.start?.(press.x, press.y);
                }
                on.move?.(event.clientX, event.clientY);
            };
            const up = event => {
                if (!press) return;
                if (press.dragging) on.end?.();
                else if (!press.swipe && event.type === 'pointerup' && event.timeStamp - press.at < 600 && held !== event.pointerId) on.tap?.(press.x, press.y);
                press = null;
            };
            const listeners = [['pointerdown', down], ['pointermove', moved], ['pointerup', up], ['pointercancel', up]];
            for (const [type, fn] of listeners) document.addEventListener(type, fn, { passive: true });
            return () => { for (const [type, fn] of listeners) document.removeEventListener(type, fn); };
        },
        // Where the user is, for wallpapers that declare needs: ['location']
        // (SPEC §10.1): { lat, lon, label, source }, rounded to 0.1°, or null
        // until one is set in the panel. A browser position is refreshed
        // here, quietly, only if permission was granted already: the stage
        // never asks. A move rewrites wp:location, and the player rebuilds.
        async location() {
            if (!entry.needs?.includes('location')) return null;
            const saved = WP.readLocation(read(WP.LOCATION_KEY));
            if (saved?.source === 'browser' && !params.thumb) refreshPosition(saved);
            return saved;
        },
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        // A message over the wallpaper, in the player's toast.
        toast(text, ms) { tell({ type: 'toast', text, ms }); },
        // What the panel shows of this wallpaper's own state (settings.js
        // extras): { status: { name: text }, ...anything its when() and
        // options() read }. Each call replaces the last.
        panel(feed) { tell({ type: 'panel', feed }); },
        // The power policy now ({ ceiling, fpsCap, pause, reasons }); a
        // change also calls the manager's optional onPower(policy).
        get power() { return policy; },
        // Per-wallpaper state that isn't a setting (advent's last-seen day…).
        storage: {
            get: key => read(`wp:${id}:${key}`),
            set: (key, value) => write(`wp:${id}:${key}`, value),
        },
    };

    function refreshPosition(saved) {
        navigator.permissions?.query({ name: 'geolocation' }).then(status => {
            if (status.state !== 'granted') return;
            navigator.geolocation.getCurrentPosition(({ coords }) => {
                const next = WP.roundLocation(coords.latitude, coords.longitude);
                if (next.lat !== saved.lat || next.lon !== saved.lon) write(WP.LOCATION_KEY, { ...saved, ...next });
            }, () => {}, { maximumAge: 3600000, timeout: 20000 });
        }).catch(() => {});
    }

    // ---- Settings -----------------------------------------------------------
    // defaults.js registers values with WP.defaults(); the stored form is
    // overrides only, under wp:<id> (SPEC §4.1).
    const own = () => WP.defaultsOf(id) || {};
    WP.settings = {
        defaults: () => WP.mergeSettings(own(), null),
        load: () => WP.mergeSettings(own(), read(`wp:${id}`)),
        // A wallpaper that takes settings live already has what it saves (a key it handled, a camera it was dragged
        // to): it tells the player so, or the player would take the write for another page's and build it again.
        save: config => {
            if (params.thumb) return;
            const kept = WP.diffSettings(own(), config);
            write(`wp:${id}`, kept);
            if (WP.stage.manager?.applySettings) tell({ type: 'saved', value: kept === null || kept === undefined ? null : JSON.stringify(kept) });
        },
        reset: () => write(`wp:${id}`, null),
    };

    // ---- Quality ------------------------------------------------------------
    // SPEC §4.8. fps, the DPR cap and renderScale apply here. Render scale
    // lowers devicePixelRatio ([Replaceable], so modules that size their
    // canvas by it see ours): the layout stays the same size on screen and
    // the canvas has fewer pixels, which the browser scales up. Density
    // and effects are the wallpaper's to apply, in onQuality(quality) or by
    // reading host.quality when it builds its scene.
    const nativeDpr = window.devicePixelRatio || 1;
    const setDpr = q => { window.devicePixelRatio = Math.min(nativeDpr, q.dpr) * q.renderScale; };
    let policy = WP.powerPolicy({ host: kind, reducedMotion: host.reducedMotion, batteryAware: read('wp:performance')?.batteryAware !== false });

    function applyQuality(quality) {
        const previous = host.quality;
        host.quality = quality;
        fps = quality.fps;
        setDpr(quality);
        if (!previous) return;
        tell({ type: 'quality', quality, rung: governor?.rung ?? null, of: governor?.rungs.length ?? null });
        if (previous.dpr !== quality.dpr || previous.renderScale !== quality.renderScale) window.dispatchEvent(new Event('resize'));
        WP.stage.manager?.onQuality?.(quality);
        wake();
    }

    // Pinned or Auto, under the power policy's ceiling. Thumbnails and
    // previews pin what they're told and never touch the memory.
    function plan() {
        const mode = WP.modeOf({ override: params.tier, saved: read('wp:performance') });
        const memory = params.thumb ? null : read('wp:perf:' + id);
        const next = WP.planQuality({ entry, mode, policy, memory });
        governor = next.rungs && !params.thumb ? new WP.Governor({ rungs: next.rungs, start: next.start, now: performance.now() }) : null;
        applyQuality(next.quality);
    }
    plan();

    // Once a second, for the panel's readout and ?hud=1.
    let counted = { count: 0, workMs: 0, at: performance.now() };
    setInterval(() => {
        const now = performance.now(), n = frames.count - counted.count;
        tell({
            type: 'stats', fps: Math.round(n * 1000 / (now - counted.at)), ms: n ? (frames.workMs - counted.workMs) / n : 0,
            label: host.quality.label, rung: governor?.rung ?? null, of: governor?.rungs.length ?? null,
            idle: idleUntil > now, reasons: policy.reasons, tier: host.quality.tier,
        });
        counted = { count: frames.count, workMs: frames.workMs, at: now };
    }, 1000);

    // ---- Pause ----------------------------------------------------------------
    WP.stage = {
        // For a wallpaper's own settings button (Pixel Quest's touch controls).
        openPanel() { tell({ type: 'key', key: ',' }); },
        // A wallpaper holding something open (Wiki Pond's stream) hears about
        // it through optional onPause() / onResume().
        get paused() { return paused; },
        pause() {
            if (paused) return;
            paused = true;
            WP.stage.manager?.onPause?.();
        },
        resume() {
            if (!paused) return;
            paused = false;
            last = -Infinity;
            schedule();
            WP.stage.manager?.onResume?.();
        },
    };
    document.addEventListener('visibilitychange', () => document.hidden ? WP.stage.pause() : WP.stage.resume());
    for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'resize']) window.addEventListener(type, wake, { passive: true });

    // ---- Boot -------------------------------------------------------------------
    const loadScript = src => new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = () => reject(new Error(`could not load ${src}`));
        document.head.appendChild(script);
    });

    // Settings changed in the panel. A wallpaper that can take them live
    // implements applySettings(config); any other is rebuilt by the player.
    function apply(config) {
        wake();
        const manager = WP.stage.manager;
        if (manager?.applySettings) manager.applySettings(config);
        else tell({ type: 'rebuild' });
    }

    // The wallpaper's declared keys (catalog `keys`), run here, where the
    // wallpaper lives. A toast can report what changed.
    function wallpaperKey(name, shift) {
        const binding = entry.keys?.find(k => k.keys.some(key => key.toLowerCase() === name.toLowerCase()));
        if (!binding || !WP.stage.manager) return false;
        const said = binding.run(WP.stage.manager, { shift, key: name, toast: (text, ms) => tell({ type: 'toast', text, ms }) });
        if (typeof said === 'string') tell({ type: 'toast', text: said });
        return true;
    }

    // Keys the player owns, wherever focus is. Everything else stays with
    // the wallpaper, including its declared keys.
    const PLAYER_KEYS = new Set([',', 'c', 'C', '[', ']', 'f', 'F', 'k', 'K', '?', 'Escape']);
    window.addEventListener('keydown', event => {
        if (params.thumb || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.('input, select, textarea')) return;
        if (PLAYER_KEYS.has(event.key)) tell({ type: 'key', key: event.key });
        else if (wallpaperKey(event.key, event.shiftKey)) event.preventDefault();
    });

    // The corners: the right-hand ones open settings and the left-hand ones
    // go fullscreen. A mouse near one gets a button from the player; a long
    // press there does it on a touch screen, where there's no keyboard.
    // Both sides come in pairs because Safari's status bar can cover the top.
    // While a hold fills, the player draws a ring under the finger. Once it
    // fires, the rest of that press belongs to it: the release is no tap for
    // the wallpaper, there's no context menu, and the player swallows the
    // click iOS sends after the lift, which would land on the freshly opened
    // panel's × and close it again (SPEC §4.4).
    const CORNER = 72, HOLD_MS = 500;
    const cornerAt = event => {
        const x = event.clientX < CORNER ? 'l' : event.clientX > innerWidth - CORNER ? 'r' : '';
        const y = event.clientY < CORNER ? 't' : event.clientY > innerHeight - CORNER ? 'b' : '';
        return x && y ? y + x : null;
    };
    let near = null, hold = null, held = null;   // held: the pointer whose hold fired, until it lifts
    const setNear = corner => { if (corner !== near) tell({ type: 'corner', near: near = corner }); };
    const dropHold = () => { if (hold) clearTimeout(hold.timer), hold = null, tell({ type: 'hold', at: null }); };
    window.addEventListener('pointermove', event => {
        if (params.thumb) return;
        if (event.pointerType === 'mouse') setNear(cornerAt(event));
        if (hold && event.pointerId === hold.id && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 12) dropHold();
    }, { passive: true });
    document.addEventListener('pointerleave', () => setNear(null));
    window.addEventListener('pointerdown', event => {
        const corner = cornerAt(event);
        if (event.pointerType === 'mouse' || !corner || params.thumb) return;
        dropHold();
        const key = corner[1] === 'r' ? ',' : 'f', id = event.pointerId;
        hold = { id, x: event.clientX, y: event.clientY, timer: setTimeout(() => {
            hold = null;
            held = id;
            tell({ type: 'key', key, held: true });
        }, HOLD_MS) };
        tell({ type: 'hold', at: { x: event.clientX, y: event.clientY }, ms: HOLD_MS });
    }, { passive: true });
    // A cancel (the browser took the touch for a scroll or a system gesture)
    // ends a hold like a lift does.
    const lifted = event => {
        if (hold?.id === event.pointerId) dropHold();
        if (held === event.pointerId) held = null, tell({ type: 'hold', at: null, released: true });
    };
    window.addEventListener('pointerup', lifted);
    window.addEventListener('pointercancel', lifted);
    window.addEventListener('contextmenu', event => { if (hold || held !== null) event.preventDefault(); });

    // The clock overlay lives in the player, and can't see in here. It asks
    // how bright the wallpaper is under it (adaptive colour) and, for Follow
    // and Shy, where a mouse is (SPEC §4.9).
    let tracking = false, trackedAt = 0, sampledAt = -Infinity, probe = null;
    window.addEventListener('pointermove', event => {
        if (!tracking || event.pointerType === 'touch' || event.timeStamp - trackedAt < 33) return;
        trackedAt = event.timeStamp;
        tell({ type: 'pointer', x: event.clientX, y: event.clientY });
    }, { passive: true });
    document.addEventListener('pointerleave', () => { if (tracking) tell({ type: 'pointer', x: -1, y: -1 }); });

    // The mean relative luminance (0 to 1) of a rectangle of the screen
    // (fractions), from every visible canvas, image and video drawn onto an
    // 8×8 canvas: 64 pixels, read at most twice a second. A cross-origin
    // picture taints the canvas and the read throws: that's null, not an error.
    function sampleLuma({ x, y, w, h }) {
        if (params.thumb || performance.now() - sampledAt < 500) return;
        sampledAt = performance.now();
        const N = 8;
        let value = null;
        try {
            probe ??= document.createElement('canvas');
            probe.width = probe.height = N;
            const ctx = probe.getContext('2d', { willReadFrequently: true });
            ctx.fillStyle = getComputedStyle(document.documentElement).backgroundColor || '#000';
            ctx.fillRect(0, 0, N, N);
            for (const layer of document.querySelectorAll('canvas, img, video')) {
                const rect = layer.getBoundingClientRect();
                if (rect.width < innerWidth * 0.5 || rect.height < innerHeight * 0.5 || layer === probe) continue;
                const style = getComputedStyle(layer);
                if (style.display === 'none' || style.visibility === 'hidden' || +style.opacity === 0) continue;
                const sw = layer.naturalWidth || layer.videoWidth || layer.width, sh = layer.naturalHeight || layer.videoHeight || layer.height;
                if (!sw || !sh) continue;
                ctx.globalAlpha = +style.opacity;
                ctx.drawImage(layer, x * sw, y * sh, Math.max(1, w * sw), Math.max(1, h * sh), 0, 0, N, N);
            }
            const data = ctx.getImageData(0, 0, N, N).data;
            const lin = c => (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            let sum = 0;
            for (let i = 0; i < data.length; i += 4) sum += 0.2126 * lin(data[i]) + 0.7152 * lin(data[i + 1]) + 0.0722 * lin(data[i + 2]);
            value = sum / (N * N);
        } catch {}
        tell({ type: 'luma', value });
    }

    window.addEventListener('message', event => {
        if (event.source !== window.parent || !event.data?.wp) return;
        const message = event.data;
        if (message.wp === 'apply') apply(message.config);
        else if (message.wp === 'key') wallpaperKey(message.key, message.shift);
        else if (message.wp === 'pause') WP.stage.pause();
        else if (message.wp === 'resume') WP.stage.resume();
        else if (message.wp === 'mode') plan();
        else if (message.wp === 'scroll') WP.stage.manager?.onScroll?.(message.x);
        else if (message.wp === 'action') WP.stage.manager?.onAction?.(message.name, message.inputs || {});
        else if (message.wp === 'sample') sampleLuma(message);
        else if (message.wp === 'track') tracking = !!message.on;
        else if (message.wp === 'power') {
            policy = message.policy;
            plan();
            WP.stage.manager?.onPower?.(policy);
            if (policy.pause) WP.stage.pause();
            else if (!document.hidden) WP.stage.resume();
        }
    });

    WP.stage.boot = async () => {
        document.documentElement.style.background = entry.background || '#000';
        document.title = entry.name;
        try {
            if (entry.scripts.length) await loadScript(`wallpapers/${id}/defaults.js`);
            for (const src of entry.scripts) await loadScript(`wallpapers/${src}`);
            const manager = WP.stage.manager = entry.make(host);
            if (entry.prepare) entry.prepare(manager, host);
            if (manager.init) await manager.init();
            manager.start();
            WP.stage.ready = true;
            tell({ type: 'ready', id });
        } catch (error) {
            WP.stage.error = String(error?.stack || error);
            tell({ type: 'error', id, message: String(error?.message || error) });
            throw error;
        }
    };

    WP.stage.boot();   // deferred, like the player: no inline scripts (CSP)
})(globalThis.WP);
