// First Light's logic, with no DOM, so the unit tests run it in a Node vm
// (tools/tests/first-light.test.mjs):
//
//   - the time zones grid (first-light-data.js) and the populated places,
//     decoded;
//   - each zone's offset on a given night, from Intl (core/clockface.js) for
//     the IANA ones, so daylight saving is whatever it really is that night:
//     Sydney and Auckland are an hour ahead on New Year's Eve, Santiago too;
//   - the New Year: the moment each offset strikes midnight, from UTC+14 at
//     10:00 UTC on 31 December to UTC−12 at 12:00 UTC on 1 January, and the
//     window round it when the wallpaper celebrates;
//   - the rest of the year: every zone's own midnight, every day;
//   - rough population by offset, for the share of the world in the new year;
//   - the demo's clock, and countdown words.
//
// Times are milliseconds since the epoch (or Dates where Intl wants them);
// offsets are minutes east of UTC; longitudes degrees east.

const FirstLightLogic = (() => {
    'use strict';

    const MINUTE = 60000, HOUR = 3600000, DAY = 86400000;
    const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const VALUE = Object.fromEntries([...B64].map((c, i) => [c, i]));
    // A zone's letter: base 64, then punctuation (tools/first-light-data.mjs).
    const ZONE = Object.fromEntries([...B64 + '!#$%&()*,-.:;<>?@[]^_{|}~'].map((c, i) => [c, i]));
    const wrap = lon => ((lon + 180) % 360 + 360) % 360 - 180;
    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
    const mod = (a, n) => ((a % n) + n) % n;

    // ---- Data ---------------------------------------------------------------------

    let zones = null;
    // { width, height, step, names, grid: Uint8Array of name indices, row 0 at 90°N }.
    function zoneGrid() {
        if (zones) return zones;
        const src = typeof FIRST_LIGHT_ZONES === 'undefined' ? { width: 4, height: 2, step: 90, names: [0], rows: ['AE', '='] } : FIRST_LIGHT_ZONES;
        const { width, height } = src, grid = new Uint8Array(width * height);
        let last = 0;
        src.rows.forEach((row, y) => {
            if (row === '=') { grid.copyWithin(y * width, last * width, last * width + width); return; }
            let x = 0;
            for (let i = 0; i < row.length;) {
                const zone = ZONE[row[i++]];
                let n = VALUE[row[i++]];
                if (n >= 32) n = (n - 32) * 64 + VALUE[row[i++]];
                grid.fill(zone, y * width + x, y * width + x + n);
                x += n;
            }
            last = y;
        });
        zones = { width, height, step: src.step, names: src.names, grid };
        return zones;
    }

    // The zone (an index into names) at a place.
    function zoneAt(lat, lon) {
        const z = zoneGrid();
        const y = clamp(Math.floor((90 - lat) / z.step), 0, z.height - 1);
        const x = mod(Math.floor((wrap(lon) + 180) / z.step), z.width);
        return z.grid[y * z.width + x];
    }

    let places = null;
    // Every populated place: [{ lon, lat, size }], size 0 (a village) to 15.
    function placeList() {
        if (places) return places;
        const src = typeof FIRST_LIGHT_PLACES === 'undefined' ? '' : FIRST_LIGHT_PLACES;
        places = [];
        for (let i = 0; i + 4 < src.length; i += 5) {
            let n = 0;
            for (let k = 0; k < 5; k++) n = n * 64 + VALUE[src[i + k]];
            const size = n % 16, rest = Math.floor(n / 16), y = rest % 1801, x = Math.floor(rest / 1801);
            places.push({ lon: x / 10 - 180, lat: y / 10 - 90, size });
        }
        return places;
    }

    // ---- Offsets ------------------------------------------------------------------

    // A zone's offset at a moment: a fixed one as it is, an IANA one from Intl.
    const offsetOf = (name, ms) => typeof name === 'number' ? name : globalThis.WP.clockface.offsetMinutes(new Date(ms), name);

    // Every zone's offset at a moment, as minutes, by index.
    const offsetsAt = ms => zoneGrid().names.map(name => offsetOf(name, ms));

    // The moment a zone's clocks read 00:00 on 1 January of `year`. Its
    // offset is read at that moment itself (no zone changes its clocks on
    // New Year's night, so once is enough; twice to be sure).
    function newYearIn(name, year) {
        const local = Date.UTC(year, 0, 1);
        let at = local - offsetOf(name, local) * MINUTE;
        at = local - offsetOf(name, at) * MINUTE;
        return at;
    }

    // Each zone's offset on New Year's night, by index.
    const newYearOffsets = year => zoneGrid().names.map(name => Math.round((Date.UTC(year, 0, 1) - newYearIn(name, year)) / MINUTE));

    // The New Year's strikes: each distinct offset, the moment it reaches
    // midnight, earliest first ({ offset, at }), +14 first and −12 last.
    function strikes(year, offsets = newYearOffsets(year)) {
        const seen = [...new Set(offsets)].sort((a, b) => b - a);
        return seen.map(offset => ({ offset, at: Date.UTC(year, 0, 1) - offset * MINUTE }));
    }

    // When the wallpaper keeps the New Year: from a day before the first
    // zone's midnight (the countdown to first light) to half a day after the
    // last zone's (the whole world in the new year).
    const LEAD = DAY, AFTER = 12 * HOUR;
    function windowOf(year) {
        const first = Date.UTC(year, 0, 1) - 14 * HOUR, last = Date.UTC(year, 0, 1) + 12 * HOUR;
        return { year, first, last, from: first - LEAD, to: last + AFTER };
    }

    // Is it New Year time? { newYear: bool, year (the one being rung in, or
    // the next), window }.
    function season(ms) {
        const y = new Date(ms).getUTCFullYear();
        for (const year of [y, y + 1]) {
            const w = windowOf(year);
            if (ms >= w.from && ms < w.to) return { newYear: true, year, window: w };
            if (ms < w.from) return { newYear: false, year, window: w };
        }
        return { newYear: false, year: y + 1, window: windowOf(y + 1) };
    }

    // Where it is midnight by the sun's mean time: 0° at 00:00 UTC, moving
    // west 15° an hour.
    const meridian = ms => wrap(-mod(ms, DAY) / HOUR * 15);

    // How long since a zone's last midnight, in ms, [0, DAY).
    const sinceMidnight = (offset, ms) => mod(ms + offset * MINUTE, DAY);

    // ---- People -------------------------------------------------------------------

    // Rough population (millions, mid-2020s) by the offset kept on 1 January:
    // whole countries, and states or oblasts where a country spans several
    // zones. Daylight saving in the south moves Sydney, Auckland, Santiago and
    // São Paulo's neighbours an hour east of their standard time.
    const POPULATION = {
        840: 0.01, 825: 0.0006, 780: 5.7, 720: 1.5, 660: 19, 630: 1.9, 600: 20.5, 570: 0.25, 540: 214, 525: 0.0002,
        480: 1650, 420: 410, 390: 54.5, 360: 184, 345: 30.5, 330: 1472, 300: 349, 270: 42, 240: 42, 210: 91,
        180: 730, 120: 527, 60: 975, 0: 272, '-60': 0.75, '-120': 0.08, '-180': 272, '-210': 0.53, '-240': 80,
        '-300': 318, '-360': 268, '-420': 39, '-480': 62, '-540': 0.75, '-570': 0.01, '-600': 1.75, '-660': 0.05, '-720': 0,
    };
    const population = offset => POPULATION[offset] || 0;
    const WORLD = Object.values(POPULATION).reduce((s, v) => s + v, 0);

    // Who has struck by `ms`: { done, total, share (of the world's people),
    // last, next (strikes), toNext (ms) }.
    function progress(list, ms) {
        let done = 0, people = 0, last = null, next = null;
        for (const s of list) {
            if (s.at <= ms) { done++; people += population(s.offset); last = s; } else if (!next) next = s;
        }
        return { done, total: list.length, share: people / WORLD, last, next, toNext: next ? next.at - ms : 0 };
    }

    // ---- Words --------------------------------------------------------------------

    const two = n => String(n).padStart(2, '0');
    // A countdown: 2 d 4 h, 3 h 05 m, 4 m 09 s, 12 s.
    function duration(ms) {
        const s = Math.max(0, Math.floor(ms / 1000));
        const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, sec = s % 60;
        if (d) return `${d} d ${h} h`;
        if (h) return `${h} h ${two(m)} m`;
        if (m) return `${m} m ${two(sec)} s`;
        return `${sec} s`;
    }
    // A clock face for the HUD: 3:05:09, or 4:09.
    function clock(ms) {
        const s = Math.max(0, Math.ceil(ms / 1000));
        const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = s % 60;
        return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
    }
    // Roughly how long ago: "just now", "12 minutes ago", "3 hours ago".
    function ago(ms) {
        const m = Math.floor(ms / MINUTE);
        if (m < 1) return 'just now';
        if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
        const h = Math.floor(m / 60);
        return `${h} hour${h === 1 ? '' : 's'} ago`;
    }
    const offsetLabel = minutes => {
        if (!minutes) return 'UTC';
        const a = Math.abs(minutes), m = a % 60;
        return `UTC${minutes < 0 ? '−' : '+'}${Math.floor(a / 60)}${m ? `:${two(m)}` : ''}`;
    };

    // ---- The demo -----------------------------------------------------------------

    // The New Year sped up: `hourSeconds` real seconds to an hour, from a
    // minute before first light to an hour after the last strike, then round
    // again. `elapsed` is real ms since the demo began.
    function demoAt(elapsed, year, hourSeconds) {
        const w = windowOf(year), from = w.first - MINUTE, span = w.last + HOUR - from;
        return from + mod(elapsed * HOUR / (hourSeconds * 1000), span);
    }

    // ---- The close view's camera ----------------------------------------------------

    // Where the close view looks at `ms`: { lon, lat }, between the zone that
    // struck last and the next, each { at, lon, lat } (or null). It lingers
    // on the last for `linger` ms, glides to the next over `glide` (eased,
    // both at most a share of the gap), then drifts west with the midnight,
    // from `drift` degrees east of the next zone to right over it as it
    // strikes. Continuous through every strike: it reaches each zone as the
    // zone reaches midnight, and leaves from there.
    function follow(ms, prev, next, { linger = 45000, glide = 75000, drift = 5 } = {}) {
        if (!next) return prev ? { lon: prev.lon, lat: prev.lat } : { lon: 0, lat: 0 };
        const from = prev ? prev.at : next.at - HOUR, gap = Math.max(1, next.at - from);
        const target = { lon: wrap(next.lon + drift * clamp((next.at - ms) / gap, 0, 1)), lat: next.lat };
        if (!prev) return target;
        const hold = Math.min(linger, gap * 0.25), move = Math.min(glide, gap * 0.5);
        const e = clamp((ms - prev.at - hold) / move, 0, 1), k = e * e * e * (e * (e * 6 - 15) + 10);
        return { lon: wrap(prev.lon + wrap(target.lon - prev.lon) * k), lat: prev.lat + (target.lat - prev.lat) * k };
    }

    // ---- Light curves -----------------------------------------------------------------

    // A zone's flash at its midnight, by seconds since: up fast, then a long
    // fall to the afterglow over a couple of minutes. 0 before.
    const flash = t => t < 0 ? 0 : t < 1.2 ? Math.sin(t / 1.2 * Math.PI / 2) : Math.exp(-(t - 1.2) / 38);

    // The year round, a zone's glow by time since its own midnight: bright as
    // it strikes, fading over about three hours.
    const midnightGlow = since => since < 0 ? 0 : Math.exp(-since / (1.1 * HOUR));

    return {
        MINUTE, HOUR, DAY, wrap, clamp,
        zoneGrid, zoneAt, placeList,
        offsetOf, offsetsAt, newYearIn, newYearOffsets, strikes, windowOf, season, meridian, sinceMidnight,
        POPULATION, WORLD, population, progress,
        duration, clock, ago, offsetLabel,
        demoAt, follow, flash, midnightGlow,
    };
})();
