// The player: index.html. Decides which wallpaper to show, runs it in a
// stage iframe, crossfades between them, owns the global keys, and hosts the
// panel (core/panel.js). Talks to the stage only through postMessage (see
// core/stage.js).

(function (WP) {
    'use strict';

    // A renamed wallpaper's choice and settings move to its new id first (SPEC §4.2).
    WP.store.migrate();
    const params = WP.parseParams(location.search);
    const host = WP.hostKind(params, location.protocol);
    const currentKey = WP.currentKey(params);
    const insets = WP.parseInsets(params.insets, host);
    const settingsScreen = host === 'android' && (params.panel === 'open' || params.panel === 'gallery');
    // Android's live wallpaper itself, behind the launcher: its corners are
    // the home screen's, so a hold there opens nothing (settings live in
    // the app, and fullscreen means nothing there).
    const liveWallpaper = host === 'android' && !settingsScreen;
    const FADE_MS = 600;
    const REBUILD_MS = 400;

    let choice = null;   // what the user picked: a wallpaper id or 'seasonal'
    let stage = null;    // { id, frame, ready }
    // Power signals, for the policy that caps quality (SPEC §4.8). The
    // browser gives battery and reduced motion; the Android app adds battery
    // saver, heat and its preview by calling WP.power({...}).
    const signals = {
        host,
        batteryAware: WP.store.get('wp:performance')?.batteryAware !== false,
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
    let policy = WP.powerPolicy(signals);
    // The time for the clock overlay: real, or ?date= ticking forward.
    const now = WP.clock(params.date);
    // ?clock= for this load only (SPEC §4.9); K drops it.
    let clockOverride = WP.clockParam(params.clock);
    let stats = null;   // the stage's latest, once a second
    let rebuildTimer = null;
    // What the stage last saved of its own settings, and a write to them still waiting to be explained (see 'saved').
    let ownSave, unexplained;

    const resolve = id => id === 'seasonal' ? WP.seasonalFor(new Date()) : id;
    const usable = id => WP.entry(id) && !WP.entry(id).disabled;

    // ?w= wins for this page load only; otherwise the saved choice, and
    // Seasonal on first run.
    function initialChoice() {
        if (params.w) {
            if (usable(params.w)) return params.w;
            console.warn(`wallpapers: ignoring unknown or disabled w=${params.w}`);
        }
        // A display with no choice of its own inherits the shared one.
        const saved = WP.store.get(currentKey) ?? (currentKey === 'wp:current' ? null : WP.store.get('wp:current'));
        return usable(saved) ? saved : 'seasonal';
    }

    function stageUrl(id) {
        const query = new URLSearchParams({ w: id });
        for (const key of ['date', 'theme', 'host', 'tier', 'hud', 'insets']) if (params[key]) query.set(key, params[key]);
        return `stage.html?${query}`;
    }

    // The Android app (window.WallpapersApp), for Material You's colours.
    const app = window.WallpapersApp;

    function mount(id) {
        clearTimeout(rebuildTimer);
        const previous = stage;
        const frame = document.createElement('iframe');
        frame.className = 'stage entering';
        frame.title = WP.entry(id).name;
        // Geolocation is blocked in a cross-origin frame (every stage, on
        // file://) unless allowed, so only wallpapers that need it get it.
        // Media wallpapers (Jellyfin) may start with sound, which a
        // cross-origin frame can't without autoplay delegated to it.
        frame.allow = [WP.entry(id).needs?.includes('location') && 'geolocation', WP.entry(id).media && 'autoplay'].filter(Boolean).join('; ');
        frame.src = stageUrl(id);
        document.body.prepend(frame);
        const mounted = stage = { id, frame, ready: false, feed: null };
        ownSave = unexplained = undefined;
        app?.setAccent(WP.entry(id).accent || '#000000');

        const reveal = () => {
            if (mounted.revealed) return;
            mounted.revealed = true;
            frame.classList.remove('entering');
            if (previous) setTimeout(() => previous.frame.remove(), FADE_MS + 50);
        };
        mounted.reveal = reveal;
        // A wallpaper that never reports ready still gets shown.
        setTimeout(reveal, 4000);
    }

    // ---- Clock overlay (SPEC §4.9) -------------------------------------------
    // Off by default, so its code isn't loaded until it's on, or asked for
    // (the panel's section, the K key).
    let clockLoading = null;
    WP.loadClock = () => clockLoading ??= (async () => {
        for (const file of ['clockface.js', 'clockface-settings.js', 'clockface-view.js']) {
            await new Promise(resolve => {
                const element = WP.h('script', { src: `core/${file}` });
                element.onload = element.onerror = resolve;
                document.head.append(element);
            });
        }
        WP.clockface.view.init({
            now,
            insets,
            override: () => clockOverride,
            reduced: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
            wallpaper: () => stage?.id,
            sample: rect => post({ wp: 'sample', ...rect }),
            track: on => post({ wp: 'track', on }),
        });
        WP.clockface.view.setPolicy(policy);
    })();

    // Show, hide or restyle it to match what's stored (and ?clock=).
    async function syncClock() {
        if (!clockOverride && !WP.store.get('wp:clock')?.enabled && !WP.clockface?.view?.ready()) return;
        await WP.loadClock();
        WP.clockface.view.apply(WP.clockface.load());
    }

    async function toggleClock() {
        await WP.loadClock();
        const view = WP.clockface.view;
        const on = !view.enabled;
        clockOverride = null;
        WP.clockface.save({ ...WP.clockface.load(), enabled: on });
        view.apply(WP.clockface.load());
        toast(on ? '🕐 Clock on' : 'Clock off');
        WP.panel.refresh();
    }

    function show(next, { persist = false } = {}) {
        choice = next;
        if (persist) {
            WP.store.set(currentKey, next);
            // A pick from the keyboard or panel replaces a ?w= override, so
            // a reload shows what was picked.
            if (params.w) {
                delete params.w;
                const url = new URL(location.href);
                url.searchParams.delete('w');
                history.replaceState(null, '', url);
            }
        }
        const id = resolve(next);
        if (!stage || stage.id !== id) { mount(id); WP.clockface?.view?.setWallpaper(id); }
        WP.panel.refresh();
    }

    function label(id) {
        const entry = WP.entry(id);
        if (id !== 'seasonal') return `${entry.icon} ${entry.name}`;
        const now = WP.entry(resolve(id));
        return `${entry.icon} ${entry.name}: ${now.icon} ${now.name}`;
    }

    function cycle(step) {
        const order = ['seasonal', ...WP.showable().map(entry => entry.id)];
        const next = order[(order.indexOf(choice) + step + order.length) % order.length];
        show(next, { persist: true });
        if (!WP.panel.isOpen) toast(label(next));
    }

    const post = message => stage?.frame.contentWindow?.postMessage(message, '*');

    // Settings the panel changed. Wallpapers that can apply them live do;
    // the stage asks for a rebuild otherwise, debounced so a slider drag
    // rebuilds once it settles.
    function applySettings(id, config) {
        if (stage?.id === id) post({ wp: 'apply', config });
    }

    // A button in the panel that belongs to the wallpaper (settings.js
    // `action`). On Android, one marked asks: 'localNetwork' first asks
    // for Android 17's local network permission, from the settings screen.
    async function action(id, name, inputs) {
        if (stage?.id !== id) return;
        const control = WP.schemaOf(id)?.find(c => c.type === 'action' && c.name === name);
        if (control?.asks === 'localNetwork' && app?.needsLocalNetwork?.()) {
            await new Promise(resolve => { WP.localNetworkAnswered = resolve; app.askLocalNetwork(); });
            WP.localNetworkAnswered = null;
        }
        post({ wp: 'action', name, inputs });
    }

    function rebuild() {
        clearTimeout(rebuildTimer);
        rebuildTimer = setTimeout(() => stage && mount(stage.id), REBUILD_MS);
    }

    // The location changed (the panel, another tab, the stage's own refresh):
    // a wallpaper that uses it starts again from the new place.
    function relocate() {
        if (stage && WP.entry(stage.id).needs?.includes('location')) rebuild();
    }

    // wp:performance holds only what differs from Auto and battery-aware.
    function savePerformance(patch) {
        const saved = { mode: 'auto', batteryAware: true, ...WP.store.get('wp:performance'), ...patch };
        const kept = {};
        if (saved.mode !== 'auto') kept.mode = saved.mode;
        if (!saved.batteryAware) kept.batteryAware = false;
        WP.store.set('wp:performance', Object.keys(kept).length ? kept : null);
    }

    function setMode(mode) {
        savePerformance({ mode });
        post({ wp: 'mode' });
    }

    function setBatteryAware(on) {
        savePerformance({ batteryAware: on });
        power({ batteryAware: on });
    }

    function power(changes = {}) {
        Object.assign(signals, changes);
        policy = WP.powerPolicy(signals);
        post({ wp: 'power', policy });
        WP.clockface?.view?.setPolicy(policy);
    }
    WP.power = power;
    // Android's home-screen pages, 0 to 1, for wallpapers that pan with them.
    WP.scroll = x => post({ wp: 'scroll', x });

    // Another page changed the settings: another tab, or on Android the
    // settings screen. Follow it.
    window.addEventListener('storage', event => {
        if (!event.key?.startsWith('wp:') || !stage) return;
        const inherits = event.key === 'wp:current' && currentKey !== event.key && WP.store.get(currentKey) == null;
        if ((event.key === currentKey || inherits) && !params.w) {
            const saved = WP.store.get(event.key);
            if (saved && saved !== choice && usable(saved)) show(saved);
        } else if (event.key === `wp:${stage.id}`) {
            // (Not the stage's own save: it has those already, and a rebuild would start its scene again.)
            if (event.newValue !== ownSave) { unexplained = event.newValue; rebuild(); }
        } else if (event.key === WP.LOCATION_KEY) {
            relocate();
        } else if (event.key === 'wp:clock') {
            syncClock();
        } else if (event.key === 'wp:performance') {
            signals.batteryAware = WP.store.get('wp:performance')?.batteryAware !== false;
            power();
            post({ wp: 'mode' });
        }
        WP.panel.refresh();
    });

    navigator.getBattery?.().then(battery => {
        const read = () => power({ battery: { charging: battery.charging, level: battery.level } });
        battery.addEventListener('chargingchange', read);
        battery.addEventListener('levelchange', read);
        read();
    }).catch(() => {});
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', event => power({ reducedMotion: event.matches }));

    // ?hud=1: frame rate, frame cost, rung and power, for tuning.
    const hud = params.hud ? document.body.appendChild(WP.h('div', { class: 'hud', 'aria-hidden': 'true' })) : null;
    function describe(s) {
        const rung = s.rung === null ? 'pinned' : `rung ${s.rung + 1}/${s.of}`;
        return `${s.label} · ${s.idle ? 'idle' : `${s.fps} fps`} · ${s.ms.toFixed(1)} ms · ${rung} · ${s.reasons.join(', ') || 'no power limits'}`;
    }

    function toggleFullscreen() {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
        else toast('This browser has no fullscreen for pages. Use Share → Add to Home Screen.');   // iPhone Safari
    }

    function focusStage() {
        if (stage && document.hasFocus()) stage.frame.focus();
    }

    // ---- Key help (?) -------------------------------------------------------
    let help = null;
    function toggleHelp(force) {
        if (!help) {
            help = WP.h('div', { class: 'help', role: 'dialog', 'aria-label': 'Keys', hidden: true });
            document.body.append(help);
        }
        const opening = force ?? help.hidden;
        if (opening) {
            const entry = WP.entry(resolve(choice));
            const names = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ' ': 'Space' };
            const row = (keys, text) => [WP.h('dt', {}, ...keys.flatMap((k, i) => [i ? ' ' : '', WP.h('kbd', {}, names[k] || k.toUpperCase())])), WP.h('dd', {}, text)];
            help.replaceChildren(
                WP.h('h2', {}, 'Keys'),
                WP.h('dl', {},
                    row([',', 'C'], 'Settings and wallpapers'),
                    row(['[', ']'], 'Previous or next wallpaper'),
                    row(['←', '→'], 'Switch, while settings are open'),
                    row(['F'], 'Fullscreen'),
                    row(['K'], 'The clock, on or off'),
                    row(['?'], 'This list'),
                    row(['Esc'], 'Close')),
                ...(entry.keys?.length ? [
                    WP.h('h3', {}, `${entry.icon} ${entry.name}`),
                    WP.h('dl', {}, ...entry.keys.map(k => row(k.keys, k.label))),
                ] : []),
                WP.h('h3', {}, 'On a touch screen'),
                WP.h('p', { style: 'margin: 0; color: #c9cede' }, 'Press and hold a right-hand corner to open settings, a left-hand one for fullscreen.'));
        }
        help.hidden = !opening;
    }

    // ---- Keys ---------------------------------------------------------------
    function key(name, event) {
        const typing = event?.target?.closest?.('input, select, textarea');
        if (WP.panel.isOpen && !(help && !help.hidden) && WP.panel.key(name, event)) return;   // the gallery: search, arrows, Esc back
        if (name === 'Escape') {
            if (help && !help.hidden) toggleHelp(false);
            else WP.panel.close();
        } else if (typing) {
            return;
        } else if (name === ',' || name === 'c' || name === 'C') {
            // c, as on the old homepage
            if (!liveWallpaper) WP.panel.toggle();
        } else if (name === '[') cycle(-1);
        else if (name === ']') cycle(1);
        else if ((name === 'ArrowLeft' || name === 'ArrowRight') && WP.panel.isOpen) {
            event?.preventDefault();
            cycle(name === 'ArrowLeft' ? -1 : 1);
        } else if (name === 'f' || name === 'F') { if (!liveWallpaper) toggleFullscreen(); }
        else if (name === 'k' || name === 'K') toggleClock();
        else if (name === '?') toggleHelp();
        else if (!WP.panel.isOpen && WP.entry(resolve(choice)).keys) {
            // A wallpaper key pressed while the player has focus: hand it on.
            post({ wp: 'key', key: name, shift: !!event?.shiftKey });
        }
    }

    let toastTimer = null;
    function toast(text, ms = 1600) {
        const element = document.getElementById('toast');
        element.textContent = text;
        element.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => element.classList.remove('show'), ms);
    }

    // ---- Corner holds (touch) ------------------------------------------------
    // The stage reports a hold filling under a finger, and a ring there fills
    // with it. When the hold fires, the rest of that press is swallowed here:
    // iOS sends mouse events and a click after the finger lifts, aimed at
    // whatever is under it by then, and that's the panel that just opened,
    // whose × sits in the hot corner. They stop at the release (with a grace
    // for iOS's late click), or after a while if the release never comes.
    let ring = null, swallowing = false, swallowTimer = null;
    function holdRing(at, ms) {
        if (!ring) {
            const svg = (tag, attrs) => {
                const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
                for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
                return element;
            };
            ring = svg('svg', { id: 'hold', class: 'hold-ring', viewBox: '0 0 80 80', 'aria-hidden': 'true' });
            ring.append(svg('circle', { class: 'hold-track', cx: 40, cy: 40, r: 36 }), svg('circle', { class: 'hold-fill', cx: 40, cy: 40, r: 36, pathLength: 1 }));
            document.body.append(ring);
        }
        ring.classList.remove('show');
        if (!at || liveWallpaper) return;
        // Wholly on screen, even when the finger is in the very corner.
        ring.style.left = `${Math.min(Math.max(at.x, 44), innerWidth - 44)}px`;
        ring.style.top = `${Math.min(Math.max(at.y, 44), innerHeight - 44)}px`;
        ring.style.setProperty('--hold-ms', `${ms}ms`);
        ring.getBoundingClientRect();   // restart the fill
        ring.classList.add('show');
    }
    function swallow(ms) {
        swallowing = true;
        clearTimeout(swallowTimer);
        swallowTimer = setTimeout(() => { swallowing = false; }, ms);
    }
    for (const type of ['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu']) {
        window.addEventListener(type, event => { if (swallowing) event.stopPropagation(), event.preventDefault(); }, true);
    }

    window.addEventListener('message', event => {
        const message = event.data;
        if (!stage || event.source !== stage.frame.contentWindow || !message?.wp) return;
        if (message.wp === 'ready') {
            stage.ready = true;
            stage.reveal();
            WP.clockface?.view?.stageReady();
            if (policy.reasons.length) post({ wp: 'power', policy });
            if (!WP.panel.isOpen) {
                focusStage();
            }
        } else if (message.wp === 'key') {
            if (message.held) {
                // A corner hold fired. Holding on only ever opens: it never closes what it opened.
                holdRing(null);
                swallow(8000);
                if (message.key === ',' && WP.panel.isOpen) return;
            }
            key(message.key);
        } else if (message.wp === 'hold') {
            holdRing(message.at, message.ms);
            if (message.released) swallow(600);
        } else if (message.wp === 'stats') {
            stats = message;
            WP.clockface?.view?.setQuality(message.tier);
            if (hud) hud.textContent = describe(message);
            WP.panel.stats?.(message);
        } else if (message.wp === 'luma') {
            WP.clockface?.view?.onLuma(message.value);
        } else if (message.wp === 'pointer') {
            WP.clockface?.view?.onPointer(message.x, message.y);
        } else if (message.wp === 'saved') {
            // The stage wrote its own settings. Whichever arrives first, this or the storage event, nothing is rebuilt for it.
            ownSave = message.value;
            if (unexplained === ownSave) clearTimeout(rebuildTimer);
            unexplained = undefined;
        } else if (message.wp === 'rebuild') {
            rebuild();
        } else if (message.wp === 'corner') {
            const gear = document.getElementById('gear'), full = document.getElementById('fullscreen');
            // (An app's settings window is this page too, opened on the panel, and there a click arrives.)
            const c = WP.cornerButtons(host) || (params.panel && host !== 'android') ? message.near : null;
            gear.classList.toggle('bottom', c === 'br');
            full.classList.toggle('bottom', c === 'bl');
            gear.classList.toggle('show', settingsScreen || c === 'tr' || c === 'br');
            full.classList.toggle('show', c === 'tl' || c === 'bl');
        } else if (message.wp === 'panel') {
            stage.feed = message.feed;
            WP.panel.feed(message.feed);
        } else if (message.wp === 'toast') {
            toast(message.text, message.ms);
        } else if (message.wp === 'error') {
            console.error(`wallpapers: ${message.id} failed: ${message.message}`);
            toast(`⚠️ ${WP.entry(message.id).name} failed to start`, 4000);
            stage.reveal();
        }
    });

    window.addEventListener('keydown', event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        key(event.key, event);
    });

    // Seasonal rolls over by itself, at most a minute late.
    setInterval(() => {
        if (choice === 'seasonal' && stage && resolve('seasonal') !== stage.id) {
            mount(resolve('seasonal'));
            WP.panel.refresh();
        }
    }, 60 * 1000);

    WP.player = {
        start() {
            // Installable ("Add to Home screen") when served; Chrome won't
            // read a manifest from disk, so it isn't linked there.
            if (location.protocol.startsWith('http')) {
                document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: 'app.webmanifest' }));
            }
            const gear = document.getElementById('gear');
            gear.addEventListener('click', () => WP.panel.open());
            document.getElementById('fullscreen').addEventListener('click', toggleFullscreen);
            // Android's settings screen has no hover or corner-hold to find it by, so
            // the gear is always there once the panel is closed; the wallpaper itself never shows it.
            if (settingsScreen) gear.classList.add('show', 'android');
            show(initialChoice());
            syncClock();
            // Not on the stage's ready: a wallpaper that is slow or fails to
            // start must not leave the settings screen (Android) empty.
            if (params.panel === 'open' || params.panel === 'gallery') WP.panel.open({ gallery: params.panel === 'gallery' });
            let said = null;
            try { said = sessionStorage.getItem('wp:toast'); sessionStorage.removeItem('wp:toast'); } catch {}
            if (said) toast(said, 7000);
            else if (!WP.store.get('wp:hinted') && !params.w && !liveWallpaper) {
                WP.store.set('wp:hinted', true);
                const touch = matchMedia('(hover: none)').matches;
                toast(touch ? 'Hold a right-hand corner for wallpapers and settings'
                    : 'Press , for wallpapers and settings, or ? for all keys', 5000);
            }
        },
        show: (id, options) => show(id, options),
        cycle,
        setMode,
        setBatteryAware,
        describe,
        applySettings,
        action,
        relocate,
        focusStage,
        toast,
        get choice() { return choice; },
        get resolved() { return resolve(choice); },
        get stage() { return stage && { id: stage.id, ready: stage.ready }; },
        get feed() { return stage?.feed ?? null; },
        get stats() { return stats; },
        get policy() { return policy; },
        get host() { return host; },
    };

    // Scripts load with defer (no inline script: the extension's CSP forbids
    // it), so the page is parsed by now.
    WP.player.start();
})(globalThis.WP);
