// WP: the shared namespace, and the pure logic used by the player, the stage
// and the unit tests (which run this file in a Node vm). No DOM in here.
// Classic script, not a module: ES modules can't load from file://.

(function (WP) {
    'use strict';

    // The version the panel shows: manifest.json's, bumped with it (the tests keep them equal).
    WP.VERSION = '0.36.3';

    // Seasonal: the wallpaper for each calendar month (0 = January). A list
    // takes turns, one a day: the month's own wallpaper on the 1st, then
    // Sky Island (which dresses itself for the season and the holiday)
    // every other day; December's Christmas wallpapers in turn.
    WP.SEASONS = [
        ['snow', 'sky-island'], ['snow', 'sky-island'], ['snow', 'sky-island'], ['snow', 'sky-island'],   // Jan–Apr
        ['fishtank', 'sky-island'],                                                                     // May
        ['fireflies', 'sky-island'], ['fireflies', 'sky-island'], ['fireflies', 'sky-island'],           // Jun–Aug
        ['leaves', 'sky-island'],                                                                       // Sep
        ['halloween', 'sky-island'],                                                                    // Oct
        ['harvest', 'sky-island'],                                                                      // Nov
        ['advent', 'cat-ornament', 'last-bulb', 'bokeh-christmas', 'frost', 'christmas-village', 'lone-tree', 'small-christmas', 'sky-island'],   // Dec (wins over snow), a different one each day: the village has Christmas Eve, Lone Tree Christmas Day, Bokeh Christmas New Year's Eve
    ];

    // New Year's Eve and New Year's Day are First Light's, the midnight
    // rolling round the world, except the hours either side of the local
    // midnight: from 22:00 Bokeh Christmas's countdown, and from midnight
    // to 01:00 Ice Lanterns, the lake relighting from the shore outward.
    WP.NEW_YEAR = { id: 'first-light', countdown: 'bokeh-christmas', wave: 'ice-lanterns', from: 22, until: 1 };

    WP.seasonalFor = date => {
        const month = date.getMonth(), day = date.getDate(), hour = date.getHours(), ny = WP.NEW_YEAR;
        if (month === 11 && day === 31) return hour < ny.from ? ny.id : ny.countdown;
        if (month === 0 && day === 1) return hour < ny.until ? ny.wave : ny.id;
        const pick = WP.SEASONS[month];
        return Array.isArray(pick) ? pick[(date.getDate() - 1) % pick.length] : pick;
    };

    // URL parameters. They override for this page load only; nothing here
    // is ever persisted (SPEC §4.2).
    WP.PARAMS = ['w', 'panel', 'date', 'theme', 'host', 'hud', 'thumb', 'tier', 'seed', 'clock', 'insets', 'display'];

    WP.parseParams = search => {
        const query = new URLSearchParams(search);
        const params = {};
        for (const key of WP.PARAMS) if (query.has(key)) params[key] = query.get(key);
        // An old link, or a native host's saved pick, by a wallpaper's old id.
        if (params.w) params.w = WP.renamedId(params.w);
        return params;
    };

    // Where the page runs (SPEC §4.3). The extension is told by its protocol,
    // whatever ?host= says; the native apps say who they are with ?host=.
    WP.HOST_KINDS = ['android', 'windows', 'windows-saver'];
    WP.hostKind = (params, protocol) => protocol === 'chrome-extension:' ? 'extension'
        : WP.HOST_KINDS.includes(params.host) ? params.host : 'standalone';

    // The player's corner buttons (gear, full screen) need a pointer that can
    // press them. Android has touch pages of its own; a Windows desktop page
    // gets forwarded moves, not clicks on the player (SPEC §10.25.7).
    WP.cornerButtons = kind => !['android', 'windows', 'windows-saver'].includes(kind);

    // Where this page keeps its wallpaper choice (SPEC §4.2): ?display=<key>
    // gives one monitor its own; a malformed key is ignored.
    WP.currentKey = params => /^[a-z0-9-]{1,40}$/.test(params?.display ?? '') ? `wp:current@${params.display}` : 'wp:current';

    // ?insets=t,r,b,l (CSS px): room kept clear of the host's own chrome, such
    // as Windows' taskbar. Android's gesture bar is the only default; anything
    // malformed falls back to it.
    WP.parseInsets = (text, kind) => {
        const fallback = { top: 0, right: 0, bottom: kind === 'android' ? 48 : 0, left: 0 };
        const parts = String(text ?? '').split(',').map(part => part.trim());
        if (parts.length !== 4 || parts.some(part => part === '')) return fallback;
        const values = parts.map(Number);
        if (values.some(v => !Number.isFinite(v) || v < 0 || v > 2000)) return fallback;
        const [top, right, bottom, left] = values.map(Math.round);
        return { top, right, bottom, left };
    };

    // ?clock= (SPEC §4.9): on, off, or a motion (which also turns it on), for
    // this page load only. null for anything else.
    WP.CLOCK_MOTIONS = ['static', 'drift', 'bounce', 'teleport', 'follow'];
    WP.clockParam = text => {
        if (text === 'on') return { enabled: true };
        if (text === 'off') return { enabled: false };
        return WP.CLOCK_MOTIONS.includes(text) ? { enabled: true, motion: text } : null;
    };

    // ?date= (SPEC §4.2): YYYY-MM-DD, optionally with THH:MM or THH:MM:SS,
    // in local time, or in UTC with a Z after the time (World Clock's
    // solstices are moments, wherever the test runs). A date alone keeps the
    // real time of day. The Date, or null for anything else (including days
    // that don't exist).
    WP.parseDate = (text, real = new Date()) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?(Z)?)?$/.exec(text || '');
        if (!m || +m[4] > 23 || +m[5] > 59 || +m[6] > 59) return null;
        if (m[7]) {
            const utc = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
            return utc.getUTCMonth() === m[2] - 1 && utc.getUTCDate() === +m[3] ? utc : null;
        }
        const date = m[4] === undefined
            ? new Date(+m[1], m[2] - 1, +m[3], real.getHours(), real.getMinutes(), real.getSeconds(), real.getMilliseconds())
            : new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
        return date.getMonth() === m[2] - 1 && date.getDate() === +m[3] ? date : null;
    };

    // host.now() (task 8.0): the real time, or ?date='s moment, ticking
    // forward from when the clock was made. `now` is injectable for tests.
    WP.clock = (text, now = () => Date.now()) => {
        const started = now();
        const at = WP.parseDate(text, new Date(started));
        const offset = at ? at.getTime() - started : 0;
        return () => new Date(now() + offset);
    };

    // Location (SPEC §10.1), for wallpapers that declare needs: ['location'].
    // Coarse is enough: coordinates are rounded to 0.1° (about 10 km) before
    // they're stored, and they stay on this device, under wp:location, shared
    // by every wallpaper that needs them. A stored place is checked on the
    // way out, since storage is anyone's to edit.
    WP.LOCATION_KEY = 'wp:location';
    const tenth = x => Math.round(x * 10) / 10 || 0;
    WP.roundLocation = (lat, lon) => ({
        lat: tenth(Math.max(-90, Math.min(90, lat))),
        lon: tenth(((lon + 180) % 360 + 360) % 360 - 180),
    });
    WP.readLocation = stored => {
        if (!stored || !Number.isFinite(stored.lat) || !Number.isFinite(stored.lon)) return null;
        const source = ['typed', 'browser', 'device'].includes(stored.source) ? stored.source : 'typed';
        const label = typeof stored.label === 'string' ? stored.label.slice(0, 80) : '';
        return { ...WP.roundLocation(stored.lat, stored.lon), label, source };
    };

    // Settings are stored as overrides only: the keys that differ from the
    // wallpaper's defaults.js. Stored overrides from another configVersion
    // are dropped, as are keys the defaults no longer have.
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const clone = value => JSON.parse(JSON.stringify(value));

    WP.mergeSettings = (defaults, stored) => {
        const merged = clone(defaults);
        if (!stored || (stored.configVersion ?? 0) !== (defaults.configVersion ?? 0)) return merged;
        for (const key of Object.keys(stored)) {
            if (key !== 'configVersion' && key in defaults) merged[key] = clone(stored[key]);
        }
        return merged;
    };

    WP.diffSettings = (defaults, config) => {
        const changed = {};
        for (const key of Object.keys(config)) {
            if (key !== 'configVersion' && key in defaults && !same(config[key], defaults[key])) changed[key] = clone(config[key]);
        }
        if (!Object.keys(changed).length) return null;
        return { configVersion: defaults.configVersion ?? 0, ...changed };
    };

    // Wallpapers that changed their id (SPEC §4.2, "Renamed wallpapers"):
    // old id → the new one, the configVersion its settings had under the old
    // id (`was`) and the one they have now. Painted Village became Christmas
    // Village on 2026-12-03, taking the id of the flat village it replaced.
    WP.RENAMED = { 'painted-village': { id: 'christmas-village', was: 1, version: 2 } };
    WP.renamedId = id => WP.RENAMED[id]?.id ?? id;

    // What a rename does to stored entries ({ 'wp:…': value }), as changes
    // ({ key: value, or null to remove }). The choice (wp:current and each
    // display's), the settings (wp:<id>), the state (wp:<id>:*) and the
    // Auto tier's memory (wp:perf:<id>) move to the new id, replacing what
    // the new id held before (another wallpaper's). Settings the new id
    // holds from another configVersion with nothing to move over are that
    // other wallpaper's, and go. Run again, it changes nothing.
    WP.migrate = entries => {
        const changes = {};
        for (const [old, { id, was, version }] of Object.entries(WP.RENAMED)) {
            const keys = Object.keys(entries);
            for (const key of keys) if ((key === 'wp:current' || key.startsWith('wp:current@')) && entries[key] === old) changes[key] = id;
            const own = name => key => key === `wp:${name}` || key.startsWith(`wp:${name}:`) || key === `wp:perf:${name}`;
            const moving = keys.filter(own(old));
            if (moving.length) {
                for (const key of keys.filter(own(id))) changes[key] = null;
                for (const key of moving) {
                    changes[key] = null;
                    const value = entries[key];
                    if (key === `wp:${old}`) changes[`wp:${id}`] = value && value.configVersion === was ? { ...value, configVersion: version } : null;
                    else changes[key.replace(old, id)] = value;
                }
            } else if (entries[`wp:${id}`] && entries[`wp:${id}`].configVersion !== version) changes[`wp:${id}`] = null;
        }
        return changes;
    };

    // An imported file's entries, renamed: what the rename drops is left
    // out, so it never removes anything already here.
    WP.migrated = entries => {
        const out = { ...entries };
        for (const [key, value] of Object.entries(WP.migrate(entries))) { if (value === null) delete out[key]; else out[key] = value; }
        return out;
    };

    // Performance tiers (SPEC §4.8). fps 0 means the display's own rate;
    // slowFps is for wallpapers declared motion: 'slow'. core/perf.js uses them.
    WP.TIERS = {
        low:    { tier: 'low',    fps: 20, renderScale: 0.5,  dpr: 1,   density: 0.35, slowFps: 10 },
        medium: { tier: 'medium', fps: 30, renderScale: 0.75, dpr: 1.5, density: 0.65, slowFps: 15 },
        high:   { tier: 'high',   fps: 0,  renderScale: 1,    dpr: 2,   density: 1,    slowFps: 30 },
    };

    // A small seeded random generator (mulberry32), so ?seed= makes any
    // wallpaper reproducible: thumbnails, tests, benchmarks.
    WP.seededRandom = seed => {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    };

    // Frame pacing: is a frame due at `now`, given the last one and a cap?
    // A small tolerance stops a 30 fps cap on a 60 Hz display from landing
    // on every third tick because of timer jitter.
    WP.frameDue = (now, last, fps) => !fps || now - last >= 1000 / fps - 2;

    // Each wallpaper's defaults.js and settings.js register here, so the
    // stage (which runs the wallpaper) and the player (whose panel edits
    // its settings) read the same values and schema.
    const defaultsById = {}, schemaById = {};
    WP.defaults = (id, values) => { defaultsById[id] = values; };
    WP.defaultsOf = id => defaultsById[id] || null;
    WP.schema = (id, controls) => { schemaById[id] = controls; };
    WP.schemaOf = id => schemaById[id] || null;

    // localStorage as JSON; quiet when storage is blocked or full.
    WP.store = {
        get(key) { try { return JSON.parse(globalThis.localStorage.getItem(key)); } catch { return null; } },
        set(key, value) {
            try {
                if (value === null || value === undefined) globalThis.localStorage.removeItem(key);
                else globalThis.localStorage.setItem(key, JSON.stringify(value));
            } catch {}
        },
        // Moves what was kept under a renamed wallpaper's old id (WP.migrate).
        migrate() {
            let keys = [];
            try { keys = Object.keys(globalThis.localStorage).filter(key => key.startsWith('wp:')); } catch {}
            const entries = Object.fromEntries(keys.map(key => [key, this.get(key)]));
            for (const [key, value] of Object.entries(WP.migrate(entries))) this.set(key, value);
        },
    };

    if (typeof module !== 'undefined') module.exports = WP;
})(globalThis.WP = globalThis.WP || {});
