// Flip Clock's rules, with no DOM, no audio and no network, so the unit tests
// (tools/flip-clock.test.mjs) run them in a Node vm: what the cards say, the
// date line and its extras, sunrise and sunset, the dimmer, burn-in shift,
// chimes, haptic patterns, timers, the weather line and the headlines.

const FlipLogic = (() => {
    'use strict';

    const MIN = 60000, HOUR = 3600000, DAY = 86400000;
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const pad2 = n => String(n).padStart(2, '0');

    // ---- The time -------------------------------------------------------------------

    function use12(config, locale) {
        if (config.hour12 === '12') return true;
        if (config.hour12 === '24') return false;
        try {
            return new Intl.DateTimeFormat(locale || 'en-US', { hour: 'numeric' }).resolvedOptions().hour12 !== false;
        } catch (e) {
            return true;
        }
    }

    const ONES = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN',
        'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
    const TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY'];

    // 1..59 as one word or a hyphenated pair: TWENTY-FIVE.
    function number(n) {
        if (n < 20) return ONES[n];
        return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    }

    const hourWord = h => ONES[(h % 12) || 12];

    // "NINE FORTY-FIVE", "TEN OH FIVE", "NINE O'CLOCK", "NOON", "MIDNIGHT".
    function words(h, m) {
        if (m === 0 && h === 12) return ['NOON'];
        if (m === 0 && h === 0) return ['MIDNIGHT'];
        if (m === 0) return [hourWord(h), "O'CLOCK"];
        if (m < 10) return [hourWord(h), 'OH', ONES[m]];
        return [hourWord(h), number(m)];
    }

    // To the nearest five minutes, with a hedge: "ALMOST QUARTER TO TEN",
    // "JUST AFTER HALF PAST NINE".
    function fuzzy(h, m, s = 0) {
        const exact = m + s / 60;
        let five = Math.round(exact / 5) * 5, hour = h;
        if (five === 60) { five = 0; hour = (h + 1) % 24; }
        const hedge = Math.abs(exact - Math.round(exact / 5) * 5) < 0.5 ? [] : exact < Math.round(exact / 5) * 5 ? ['ALMOST'] : ['JUST', 'AFTER'];
        const next = (hour + 1) % 24;
        const named = (hh) => (hh % 24 === 12 ? 'NOON' : hh % 24 === 0 ? 'MIDNIGHT' : hourWord(hh));
        let phrase;
        if (five === 0) phrase = named(hour) === 'NOON' || named(hour) === 'MIDNIGHT' ? [named(hour)] : [hourWord(hour), "O'CLOCK"];
        else if (five === 15) phrase = ['QUARTER', 'PAST', named(hour)];
        else if (five === 30) phrase = ['HALF', 'PAST', named(hour)];
        else if (five === 45) phrase = ['QUARTER', 'TO', named(next)];
        else if (five < 30) phrase = [number(five), 'PAST', named(hour)];
        else phrase = [number(60 - five), 'TO', named(next)];
        return [...hedge, ...phrase];
    }

    const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    // N (nulla) for nought, as the Romans' own tables had it.
    function roman(n) {
        if (n === 0) return 'N';
        let out = '';
        for (const [v, s] of ROMAN) while (n >= v) { out += s; n -= v; }
        return out;
    }

    // What the cards say. groups: one string per card (or per run of cards,
    // one a character, when cards are single); small: groups drawn small
    // (seconds beside); ampm; kind: 'digits' or 'words'.
    function face(date, config, locale) {
        const h24 = date.getHours(), m = date.getMinutes(), s = date.getSeconds();
        const twelve = use12(config, locale);
        const ampm = twelve && config.ampm ? (h24 < 12 ? 'AM' : 'PM') : '';
        const style = config.timeStyle;
        if (style === 'words') return { kind: 'words', groups: words(h24, m), small: [], ampm: '' };
        if (style === 'fuzzy') return { kind: 'words', groups: fuzzy(h24, m, s), small: [], ampm: '' };
        const hour = twelve ? (h24 % 12) || 12 : h24;
        if (style === 'roman') {
            const groups = [roman(hour), roman(m)];
            const small = [];
            if (config.seconds && config.secondsStyle === 'card') groups.push(roman(s));
            else if (config.seconds && config.secondsStyle === 'small') small.push(roman(s));
            return { kind: 'roman', groups, small, ampm };
        }
        let hh = String(hour);
        if (!twelve || config.leadingZero) hh = pad2(hour);
        // Single cards keep a blank card for the missing ten, so the row doesn't jump at ten o'clock.
        else if (config.cardSplit === 'single') hh = hh.padStart(2, ' ');
        const groups = [hh, pad2(m)];
        const small = [];
        if (config.seconds && config.secondsStyle === 'card') groups.push(pad2(s));
        else if (config.seconds && config.secondsStyle === 'small') small.push(pad2(s));
        return { kind: 'digits', groups, small, ampm };
    }

    // ---- The date ------------------------------------------------------------------

    const FORMATS = {
        long: { weekday: 'long', month: 'long', day: 'numeric' },
        medium: { weekday: 'short', month: 'short', day: 'numeric' },
        full: { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
        numeric: { year: 'numeric', month: 'numeric', day: 'numeric' },
        day: { weekday: 'long' },
    };

    function dateText(date, format, locale) {
        if (format === 'iso') return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
        const fmt = loc => new Intl.DateTimeFormat(loc, FORMATS[format] || FORMATS.medium).format(date);
        try { return fmt(locale || 'en-US'); } catch (e) { return fmt('en-US'); }
    }

    // The three cards of a calendar: WED 16 DEC.
    function dateCards(date, locale) {
        const part = (opts) => {
            try { return new Intl.DateTimeFormat(locale || 'en-US', opts).format(date); } catch (e) { return new Intl.DateTimeFormat('en-US', opts).format(date); }
        };
        return [part({ weekday: 'short' }).replace('.', '').toUpperCase(), String(date.getDate()), part({ month: 'short' }).replace('.', '').toUpperCase()];
    }

    function isoWeek(date) {
        const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
        const day = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() + 4 - day);
        const start = Date.UTC(d.getUTCFullYear(), 0, 1);
        return Math.ceil(((d - start) / DAY + 1) / 7);
    }

    function dayOfYear(date) {
        return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 1)) / DAY) + 1;
    }

    // The moon's age as a fraction of a lunation (0 new, 0.5 full), from a
    // known new moon (2000-01-06 18:14 UTC).
    const SYNODIC = 29.530588853;
    function moon(ms) {
        const age = ((ms - Date.UTC(2000, 0, 6, 18, 14)) / DAY) % SYNODIC;
        const phase = (age < 0 ? age + SYNODIC : age) / SYNODIC;
        const NAMES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
        const EMOJI = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
        const i = Math.round(phase * 8) % 8;
        return { phase, name: NAMES[i], emoji: EMOJI[i] };
    }

    // Meeus' mean equinoxes and solstices (Astronomical Algorithms, table
    // 27.B, years 2000-3000), as a local calendar day.
    function season(year, which) {
        const Y = (year - 2000) / 1000;
        const jde = [
            2451623.80984 + 365242.37404 * Y + 0.05169 * Y * Y - 0.00411 * Y ** 3 - 0.00057 * Y ** 4,
            2451716.56767 + 365241.62603 * Y + 0.00325 * Y * Y + 0.00888 * Y ** 3 - 0.00030 * Y ** 4,
            2451810.21715 + 365242.01767 * Y - 0.11575 * Y * Y + 0.00337 * Y ** 3 + 0.00078 * Y ** 4,
            2451900.05952 + 365242.74049 * Y - 0.06223 * Y * Y - 0.00823 * Y ** 3 + 0.00032 * Y ** 4,
        ][which];
        const d = new Date((jde - 2440587.5) * DAY);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }

    function easter(year) {
        const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
        const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
        const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
        const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
        return new Date(year, month - 1, day);
    }

    function events(year) {
        return [
            ['New Year’s Day', new Date(year, 0, 1)],
            ['Valentine’s Day', new Date(year, 1, 14)],
            ['Easter', easter(year)],
            ['Halloween', new Date(year, 9, 31)],
            ['Christmas', new Date(year, 11, 25)],
            ['New Year’s Eve', new Date(year, 11, 31)],
            ['the spring equinox', season(year, 0)],
            ['the summer solstice', season(year, 1)],
            ['the autumn equinox', season(year, 2)],
            ['the winter solstice', season(year, 3)],
        ];
    }

    // The next day worth counting down to, within two weeks: "Christmas in
    // 9 days", "Christmas tomorrow", "Today: Christmas".
    function countdown(date, within = 14) {
        const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        let best = null;
        for (const [name, day] of [...events(date.getFullYear()), ...events(date.getFullYear() + 1)]) {
            const days = Math.round((day - today) / DAY);
            if (days >= 0 && days <= within && (!best || days < best.days)) best = { name, days };
        }
        if (!best) return '';
        const Name = best.name[0].toUpperCase() + best.name.slice(1);
        if (best.days === 0) return `Today: ${best.name}`;
        if (best.days === 1) return `${Name} tomorrow`;
        return `${Name} in ${best.days} days`;
    }

    // ---- Sun, dimmer, burn-in --------------------------------------------------------

    // Sunrise and sunset (epoch ms) on the local calendar day of `date`,
    // by the standard sunrise equation; null in polar day or night.
    function sunTimes(date, lat, lon) {
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        const rad = Math.PI / 180;
        const jd = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12) / DAY + 2440587.5;
        const n = Math.round(jd - 2451545.0 + 0.0008);
        const Js = n - lon / 360;
        const M = (357.5291 + 0.98560028 * Js) % 360;
        const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
        const L = (M + C + 180 + 102.9372) % 360;
        const transit = 2451545.0 + Js + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
        const dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad));
        const cosW = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec));
        if (cosW < -1 || cosW > 1) return null;
        const w = Math.acos(cosW) / rad;
        const ms = j => (j - 2440587.5) * DAY;
        return { rise: ms(transit - w / 360), set: ms(transit + w / 360) };
    }

    // How far into the night (0..1) a minute of the day is, for a window
    // from `from` to `to` (minutes of the day, wrapping midnight), easing in
    // and out over `fade` minutes inside the window.
    function nightAmount(minuteOfDay, from, to, fade) {
        const len = ((to - from) % 1440 + 1440) % 1440;
        if (!len) return 0;
        const pos = ((minuteOfDay - from) % 1440 + 1440) % 1440;
        if (pos >= len) return 0;
        if (!(fade > 0)) return 1;
        return clamp(Math.min(pos / fade, (len - pos) / fade), 0, 1);
    }

    const minuteOf = date => date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;

    // The night window in minutes of the day: the schedule, or sunset to
    // sunrise for a place (the schedule stands in without one).
    function window_(date, config, place) {
        if (config.dimMode === 'sun' && place) {
            const sun = sunTimes(date, place.lat, place.lon);
            if (sun) return { from: minuteOf(new Date(sun.set)), to: minuteOf(new Date(sun.rise)), sun: true };
        }
        return { from: config.dimFrom * 60, to: config.dimTo * 60, sun: false };
    }

    function night(date, config, place) {
        if (config.dimMode === 'off') return 0;
        const w = window_(date, config, place);
        return nightAmount(minuteOf(date), w.from, w.to, config.dimFade);
    }

    // The burn-in orbit: a new spot each minute, never more than `px` from
    // the middle, walking a golden-angle spiral so it rarely repeats.
    function orbit(minuteIndex, px) {
        if (!(px > 0)) return { x: 0, y: 0 };
        const a = minuteIndex * 2.399963229728653, r = px * Math.sqrt((minuteIndex * 0.6180339887) % 1);
        return { x: Math.round(r * Math.cos(a)), y: Math.round(r * Math.sin(a)) };
    }

    // Where the whole clock drifts to for a slot of time: -1..1 each way.
    function drift(slot) {
        const h = x => { const s = Math.sin(x * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
        return { x: h(slot) * 2 - 1, y: h(slot + 0.5) * 2 - 1 };
    }

    // ---- Chimes, quiet hours, haptics -----------------------------------------------------

    function quiet(date, config) {
        if (!config.quiet) return false;
        return nightAmount(minuteOf(date), config.quietFrom * 60, config.quietTo * 60, 0) > 0;
    }

    // What to sound as the minute turns to `date`: null, or { at: 'hour' |
    // 'half' | 'quarter' | 'three', hour (1..12), bells (ship's bells, 1..8) }.
    function chime(date, config) {
        if (config.chime === 'off' || date.getSeconds() !== 0) return null;
        const m = date.getMinutes(), h = date.getHours();
        const at = m === 0 ? 'hour' : m === 30 ? 'half' : m === 15 ? 'quarter' : m === 45 ? 'three' : null;
        if (!at) return null;
        if (config.chime === 'hour' && at !== 'hour') return null;
        if (config.chime === 'half' && (at === 'quarter' || at === 'three')) return null;
        // A watch is four hours: a bell for each half hour gone, eight at its end.
        const halves = ((h % 4) * 2 + (m >= 30 ? 1 : 0)) || 8;
        return { at, hour: (h % 12) || 12, bells: halves };
    }

    // Vibration patterns, in ms (on, off, on…).
    function hapticPattern(kind, hour, count) {
        if (kind === 'minute') return [14];
        if (kind === 'timer') return [320, 140, 320, 140, 320];
        if (!count) return [90, 140, 220];
        const out = [];
        for (let i = 0; i < hour; i++) out.push(70, 230);
        out.pop();
        return out;
    }

    // ---- Timers ------------------------------------------------------------------------

    // A timer or stopwatch is plain data, so it survives a reload in
    // host.storage: { mode: 'timer'|'stopwatch', ms (the length, timers),
    // endAt or startAt while running, left or elapsed while paused,
    // pomodoro: { phase: 'work'|'break', done } }.
    const timer = {
        start(ms, now, pomodoro = null) { return { mode: 'timer', ms, endAt: now + ms, left: null, pomodoro }; },
        stopwatch(now) { return { mode: 'stopwatch', startAt: now, elapsed: null }; },
        running: t => !!t && (t.mode === 'timer' ? t.left === null : t.elapsed === null),
        // ms left (timers) or gone (stopwatches)
        value(t, now) {
            if (!t) return 0;
            if (t.mode === 'timer') return Math.max(0, t.left !== null ? t.left : t.endAt - now);
            return t.elapsed !== null ? t.elapsed : now - t.startAt;
        },
        toggle(t, now) {
            if (!t) return t;
            if (t.mode === 'timer') return t.left === null ? { ...t, left: Math.max(0, t.endAt - now) } : { ...t, endAt: now + t.left, left: null };
            return t.elapsed === null ? { ...t, elapsed: now - t.startAt } : { ...t, startAt: now - t.elapsed, elapsed: null };
        },
        done: (t, now) => !!t && t.mode === 'timer' && t.left === null && now >= t.endAt,
        // After a pomodoro's work, its break (every fourth a long one); after a break, work again.
        next(t, now, work = 25 * MIN) {
            if (!t || !t.pomodoro) return null;
            const p = t.pomodoro;
            if (p.phase === 'work') {
                const done = p.done + 1;
                return timer.start((done % 4 === 0 ? 15 : 5) * MIN, now, { phase: 'break', done });
            }
            return timer.start(work, now, { phase: 'work', done: p.done });
        },
    };

    // 4:59, 1:02:03; a stopwatch shows tenths under an hour: 1:02.3
    function clockText(ms, tenths = false) {
        const total = tenths ? Math.floor(ms / 100) : Math.ceil(ms / 1000) * 10;
        const t = Math.floor(total / 10), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
        const main = h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
        return tenths && !h ? `${main}.${total % 10}` : main;
    }

    // The two or three groups a timer shows on the cards: [MM, SS] or [H, MM, SS].
    function clockGroups(ms, stopwatch = false) {
        const t = stopwatch ? Math.floor(ms / 1000) : Math.ceil(ms / 1000);
        const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
        return h ? [String(h), pad2(m), pad2(s)] : [pad2(m), pad2(s)];
    }

    // ---- Headlines ------------------------------------------------------------------------

    // Stories that are about death, disaster or war, kept off a bedside
    // clock when asked. A word list, so it errs both ways; it reads the
    // whole story, not just its shortened line.
    const GRIM = new RegExp('\\b(' + [
        'kill(s|ed|ing|ings)?', 'dead', 'deaths?', 'dies', 'died', 'dying', 'murder\\w*', 'homicides?', 'manslaughter',
        'shoot(ing|ings)?', 'shot', 'gunm[ae]n', 'gunfire', 'massacre\\w*', 'genocide', 'war crimes?', 'atrocit\\w+',
        'bomb(s|ed|ing|ings)?', 'explosions?', 'blasts?', 'missiles? strikes?', 'air ?strikes?', 'drone strikes?', 'shelling',
        'attack(s|ed|er|ers)?', 'terror\\w*', 'hostages?', 'kidnap\\w*', 'abduct\\w*',
        'earthquakes?', 'tsunamis?', 'floods?', 'flooding', 'landslides?', 'mudslides?', 'avalanches?', 'wildfires?',
        'hurricanes?', 'typhoons?', 'cyclones?', 'tornado(es)?', 'famine', 'starv\\w+',
        'crash(es|ed)?', 'derail\\w*', 'collapses?', 'sinks', 'sank', 'capsiz\\w+', 'shipwreck\\w*',
        'injur(ed|es|ies|ing)', 'wounded', 'casualt(y|ies)', 'victims?', 'fatal\\w*', 'bodies', 'corpses?',
        'suicides?', 'assassinat\\w+', 'executions?', 'executed', 'rape\\w*', 'abuse\\w*', 'torture\\w*',
        'epidemic', 'pandemic', 'outbreak', 'refugees?', 'invasion', 'invade[sd]?', 'war', 'wars', 'warfare', 'riots?',
    ].join('|') + ')\\b', 'i');

    const grim = text => GRIM.test(String(text || ''));

    // A Wikipedia "In the news" story as plain text: no tags, no comments,
    // no "(pictured)", single spaces.
    function plain(html) {
        return String(html || '')
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/<[^>]*>/g, '')
            .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
            .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
            .replace(/\s*\((?:pictured|shown|illustrated)[^)]*\)/gi, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    // Short enough for a line: whole, or cut at a clause, else at a word, with an ellipsis.
    function shorten(text, max) {
        let s = String(text || '').trim().replace(/\.$/, '');
        if (s.length <= max) return s;
        const clause = Math.max(...[', ', '; ', ' – ', ' — ', ': '].map(sep => s.lastIndexOf(sep, max - 1)));
        if (clause >= max * 0.55) return s.slice(0, clause).trim() + '…';
        const space = s.lastIndexOf(' ', max - 1);
        return (space > max * 0.4 ? s.slice(0, space) : s.slice(0, max - 1)).replace(/[,;:–—-]\s*$/, '').trim() + '…';
    }

    // Headlines from Wikipedia's featured feed ({ news: [{ story }] }).
    function wikiHeadlines(json, { count, max, skipGrim }) {
        const stories = Array.isArray(json?.news) ? json.news : [];
        const out = [];
        for (const item of stories) {
            const text = plain(item && item.story);
            if (!text || (skipGrim && grim(text))) continue;
            out.push({ text: shorten(text, max), source: 'wikipedia' });
            if (out.length >= count) break;
        }
        return out;
    }

    // Hacker News items ({ title, type, dead, deleted }), in rank order.
    function hnHeadlines(items, { count, max, skipGrim }) {
        const out = [];
        for (const item of Array.isArray(items) ? items : []) {
            if (!item || item.dead || item.deleted || item.type !== 'story' || typeof item.title !== 'string') continue;
            const text = plain(item.title);
            if (!text || (skipGrim && grim(text))) continue;
            out.push({ text: shorten(text, max), source: 'hn' });
            if (out.length >= count) break;
        }
        return out;
    }

    // Both sources, taking turns.
    function interleave(a, b, count) {
        const out = [];
        for (let i = 0; out.length < count && (i < a.length || i < b.length); i++) {
            if (i < a.length) out.push(a[i]);
            if (out.length < count && i < b.length) out.push(b[i]);
        }
        return out;
    }

    function wikiUrl(ms) {
        const d = new Date(ms);
        return `https://api.wikimedia.org/feed/v1/wikipedia/en/featured/${d.getUTCFullYear()}/${pad2(d.getUTCMonth() + 1)}/${pad2(d.getUTCDate())}`;
    }

    // ---- The weather line -----------------------------------------------------------------

    const isWet = kind => /rain|drizzle|showers|thunder|hail|snow/.test(kind);
    const isSnow = kind => /snow/.test(kind);

    // A forecast (WeatherData.normalize, metric) as the pieces of one line:
    // [{ icon: kind, night }, '41°', 'H47 L33', 'rain from 3 PM', …].
    // W is WeatherData; nowMs the place's wall clock (WeatherData's epoch).
    function weatherLine(W, f, nowMs, { units, details, twelve, label }) {
        if (!f) return [];
        const T = c => Math.round(units === 'imperial' ? c * 9 / 5 + 32 : c);
        const speed = k => units === 'imperial' ? `${Math.round(k / 1.609)} mph` : `${Math.round(k)} km/h`;
        const hourText = ms => {
            const h = new Date(ms).getUTCHours(), m = new Date(ms).getUTCMinutes();
            if (twelve) return `${(h % 12) || 12}${m ? ':' + pad2(m) : ''} ${h < 12 ? 'AM' : 'PM'}`;
            return `${pad2(h)}:${pad2(m)}`;
        };
        const times = f.hours.map(h => Date.parse(h.time + 'Z'));
        let i = times.findIndex(t => nowMs >= t && nowMs < t + HOUR);
        if (i < 0) i = nowMs < times[0] ? 0 : -1;
        const fresh = !f.sample && Math.abs(nowMs - Date.parse(f.current.time + 'Z')) <= 90 * MIN;
        const now = i < 0 || fresh ? f.current : { ...f.hours[i] };
        const kind = W.kind(now.code);
        const out = [{ icon: kind, night: !now.isDay }, `${T(now.temp)}°`];
        const todayIso = new Date(nowMs).toISOString().slice(0, 10);
        const today = f.days.find(d => d.date === todayIso) || f.days[0];
        const want = k => details.includes(k);
        if (want('hilo') && today) out.push(`H${T(today.hi)} L${T(today.lo)}`);
        if (want('feels') && Math.abs(T(now.feels) - T(now.temp)) >= 2) out.push(`feels ${T(now.feels)}°`);
        if (want('next') && i >= 0) {
            const ahead = f.hours.slice(i + 1, i + 13);
            if (isWet(kind)) {
                const dry = ahead.findIndex(h => !isWet(W.kind(h.code)) && h.pop < 40);
                if (dry >= 0) out.push(`${isSnow(kind) ? 'snow' : 'rain'} until ${hourText(Date.parse(ahead[dry].time + 'Z'))}`);
            } else {
                const wet = ahead.find(h => isWet(W.kind(h.code)) && h.pop >= 50);
                if (wet) out.push(`${isSnow(W.kind(wet.code)) ? 'snow' : 'rain'} from ${hourText(Date.parse(wet.time + 'Z'))}`);
            }
        }
        if (want('wind') && now.wind >= 1) out.push(`wind ${speed(now.wind)}`);
        if (want('humidity') && Number.isFinite(now.humidity)) out.push(`${Math.round(now.humidity)}% humidity`);
        if (want('sun') && today) {
            const rise = today.sunrise ? Date.parse(today.sunrise + 'Z') : NaN, set = today.sunset ? Date.parse(today.sunset + 'Z') : NaN;
            if (nowMs < rise) out.push(`sunrise ${hourText(rise)}`);
            else if (nowMs < set) out.push(`sunset ${hourText(set)}`);
            else {
                const next = f.days[f.days.indexOf(today) + 1];
                if (next?.sunrise) out.push(`sunrise ${hourText(Date.parse(next.sunrise + 'Z'))}`);
            }
        }
        if (want('notes')) {
            const next18 = i >= 0 ? f.hours.slice(i, i + 18) : [];
            const low = Math.min(...next18.map(h => h.temp));
            if (next18.length && low <= 0 && now.temp > 0) out.push('frost tonight');
            else if (now.temp >= 32) out.push('hot: drink water');
            else if (today && today.windMax >= 45) out.push('windy today');
            else if (today && today.uv >= 7 && now.isDay) out.push(`UV ${Math.round(today.uv)}: sunscreen`);
        }
        if (want('place') && label) out.push(label);
        return out;
    }

    return {
        use12, words, fuzzy, roman, number, face,
        dateText, dateCards, isoWeek, dayOfYear, moon, season, easter, countdown,
        sunTimes, nightAmount, night, window: window_, minuteOf, orbit, drift,
        quiet, chime, hapticPattern, timer, clockText, clockGroups,
        grim, plain, shorten, wikiHeadlines, hnHeadlines, interleave, wikiUrl,
        weatherLine,
    };
})();
