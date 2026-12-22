// Unit tests for Flip Clock's rules (flip-logic.js) and its sounds
// (flip-sound.js's FlipNoise), loaded into a Node vm as the browser loads them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const WEB = resolve(import.meta.dirname, '../../web');
const context = vm.createContext({ URLSearchParams });
const load = path => vm.runInContext(readFileSync(join(WEB, path), 'utf8'), context, { filename: path });
load('core/wp.js');
for (const file of ['weather/weather-data.js', 'flip-clock/flip-logic.js', 'flip-clock/flip-sound.js', 'flip-clock/defaults.js', 'flip-clock/settings.js']) load(`wallpapers/${file}`);
const { FlipLogic: L, WeatherData, WP } = vm.runInContext('({ FlipLogic, WeatherData, WP })', context);
// The sounds bake in this realm: a vm's globals (Math) are many times slower to reach.
const FlipNoise = new Function(`${readFileSync(join(WEB, 'wallpapers/flip-clock/flip-sound.js'), 'utf8')}; return FlipNoise;`)();
const plain = v => JSON.parse(JSON.stringify(v));
const D = WP.defaultsOf('flip-clock');
const at = text => new Date(text);
const face = (text, patch = {}) => plain(L.face(at(text), { ...D, ...patch }, 'en-US'));

test('face: 12-hour pairs, no leading zero, AM and PM', () => {
    assert.deepEqual(face('2026-12-16T09:05:00'), { kind: 'digits', groups: ['9', '05'], small: [], ampm: 'AM' });
    assert.deepEqual(face('2026-12-16T00:30:00').groups, ['12', '30']);
    assert.equal(face('2026-12-16T12:00:00').ampm, 'PM');
    assert.deepEqual(face('2026-12-16T09:05:00', { leadingZero: true }).groups, ['09', '05']);
    assert.equal(face('2026-12-16T21:05:00', { ampm: false }).ampm, '');
});

test('face: 24 hours, seconds three ways, single cards keep a blank ten', () => {
    assert.deepEqual(face('2026-12-16T09:05:07', { hour12: '24' }).groups, ['09', '05']);
    assert.equal(face('2026-12-16T21:05:07', { hour12: '24' }).ampm, '');
    assert.deepEqual(face('2026-12-16T21:05:07', { seconds: true }).small, ['07']);
    assert.deepEqual(face('2026-12-16T21:05:07', { seconds: true, secondsStyle: 'card' }).groups, ['9', '05', '07']);
    assert.deepEqual(face('2026-12-16T21:05:07', { seconds: true, secondsStyle: 'bar' }).groups, ['9', '05']);
    assert.deepEqual(face('2026-12-16T21:05:07', { cardSplit: 'single' }).groups, [' 9', '05']);
});

test('words, fuzzy and Roman', () => {
    assert.deepEqual(plain(L.words(21, 45)), ['NINE', 'FORTY-FIVE']);
    assert.deepEqual(plain(L.words(10, 5)), ['TEN', 'OH', 'FIVE']);
    assert.deepEqual(plain(L.words(9, 0)), ['NINE', "O'CLOCK"]);
    assert.deepEqual(plain(L.words(12, 0)), ['NOON']);
    assert.deepEqual(plain(L.words(0, 0)), ['MIDNIGHT']);
    assert.deepEqual(plain(L.fuzzy(21, 43)), ['ALMOST', 'QUARTER', 'TO', 'TEN']);
    assert.deepEqual(plain(L.fuzzy(21, 32)), ['JUST', 'AFTER', 'HALF', 'PAST', 'NINE']);
    assert.deepEqual(plain(L.fuzzy(21, 25)), ['TWENTY-FIVE', 'PAST', 'NINE']);
    assert.deepEqual(plain(L.fuzzy(23, 58)), ['ALMOST', 'MIDNIGHT']);
    assert.deepEqual(plain(L.fuzzy(11, 50)), ['TEN', 'TO', 'NOON']);
    assert.equal(L.roman(47), 'XLVII');
    assert.equal(L.roman(0), 'N');
    assert.equal(L.roman(19), 'XIX');
    assert.deepEqual(face('2026-12-16T21:47:00', { timeStyle: 'roman' }).groups, ['IX', 'XLVII']);
    assert.equal(face('2026-12-16T21:47:00', { timeStyle: 'words' }).kind, 'words');
});

test('date extras: ISO week, day of year, moon, seasons, Easter, countdowns', () => {
    assert.equal(L.isoWeek(at('2026-12-16T12:00')), 51);
    assert.equal(L.isoWeek(at('2027-01-01T12:00')), 53);
    assert.equal(L.dayOfYear(at('2026-12-16T12:00')), 350);
    // A full moon (2026-12-24) and a new one (2026-12-09), give or take a day.
    assert.ok(Math.abs(L.moon(Date.UTC(2026, 11, 24, 1)).phase - 0.5) < 0.04);
    assert.ok(Math.min(L.moon(Date.UTC(2026, 11, 9, 0)).phase, 1 - L.moon(Date.UTC(2026, 11, 9, 0)).phase) < 0.04);
    const day = d => `${d.getMonth() + 1}-${d.getDate()}`;
    assert.equal(day(L.season(2026, 3)), '12-21');
    assert.equal(day(L.season(2026, 0)), '3-20');
    assert.equal(day(L.easter(2026)), '4-5');
    assert.equal(L.countdown(at('2026-12-16T12:00')), 'The winter solstice in 5 days');
    assert.equal(L.countdown(at('2026-12-24T12:00')), 'Christmas tomorrow');
    assert.equal(L.countdown(at('2026-12-25T12:00')), 'Today: Christmas');
    assert.equal(L.countdown(at('2026-06-01T12:00')), '');
    assert.deepEqual(plain(L.dateCards(at('2026-12-16T12:00'), 'en-US')), ['WED', '16', 'DEC']);
});

test('sun: rises before it sets, near the equinox about twelve hours apart; none at the pole in winter', () => {
    const sun = L.sunTimes(new Date(2026, 2, 20, 12), 0.5, 0.5);
    const hours = (sun.set - sun.rise) / 3600000;
    assert.ok(hours > 11.9 && hours < 12.3, String(hours));
    // At longitude 0 the sun is up at about 06:00 UTC.
    assert.ok(Math.abs(new Date(sun.rise).getUTCHours() + new Date(sun.rise).getUTCMinutes() / 60 - 6) < 0.3);
    assert.equal(L.sunTimes(new Date(2026, 11, 21, 12), 85, 0), null);
    assert.equal(L.sunTimes(new Date(2026, 11, 21, 12), NaN, 0), null);
});

test('dimmer: a window across midnight, eased in and out', () => {
    assert.equal(L.nightAmount(23 * 60, 22 * 60, 7 * 60, 0), 1);
    assert.equal(L.nightAmount(12 * 60, 22 * 60, 7 * 60, 0), 0);
    assert.equal(L.nightAmount(22 * 60 + 10, 22 * 60, 7 * 60, 20), 0.5);
    assert.equal(L.nightAmount(7 * 60 - 5, 22 * 60, 7 * 60, 20), 0.25);
    assert.equal(L.nightAmount(3 * 60, 22 * 60, 22 * 60, 20), 0);
    const cfg = { ...D, dimMode: 'schedule', dimFade: 0 };
    assert.equal(L.night(at('2026-12-16T23:30'), cfg, null), 1);
    assert.equal(L.night(at('2026-12-16T23:30'), D, null), 0);
    // Sunset to sunrise falls back to the schedule without a place.
    assert.equal(L.night(at('2026-12-16T23:30'), { ...cfg, dimMode: 'sun' }, null), 1);
});

test('burn-in: the orbit stays within its radius and keeps moving', () => {
    const seen = new Set();
    for (let i = 0; i < 120; i++) {
        const o = L.orbit(i, 6);
        assert.ok(Math.hypot(o.x, o.y) <= 6.8, JSON.stringify(o));
        seen.add(`${o.x},${o.y}`);
    }
    assert.ok(seen.size > 30, `${seen.size} spots`);
    assert.deepEqual(plain(L.orbit(5, 0)), { x: 0, y: 0 });
    for (let i = 0; i < 50; i++) { const d = L.drift(i); assert.ok(Math.abs(d.x) <= 1 && Math.abs(d.y) <= 1); }
});

test('chimes: when, how many, ship’s bells, quiet hours', () => {
    const c = { ...D, chime: 'quarter' };
    assert.deepEqual(plain(L.chime(at('2026-12-16T15:00:00'), c)), { at: 'hour', hour: 3, bells: 6 });
    assert.equal(L.chime(at('2026-12-16T15:00:01'), c), null);
    assert.equal(L.chime(at('2026-12-16T15:15:00'), c).at, 'quarter');
    assert.equal(L.chime(at('2026-12-16T15:15:00'), { ...c, chime: 'half' }), null);
    assert.equal(L.chime(at('2026-12-16T15:30:00'), { ...c, chime: 'hour' }), null);
    assert.equal(L.chime(at('2026-12-16T15:30:00'), c).bells, 7);
    assert.equal(L.chime(at('2026-12-16T16:00:00'), c).bells, 8);
    assert.equal(L.chime(at('2026-12-16T16:30:00'), c).bells, 1);
    assert.equal(L.chime(at('2026-12-16T15:00:00'), D), null);
    assert.equal(L.quiet(at('2026-12-16T23:00'), D), true);
    assert.equal(L.quiet(at('2026-12-16T12:00'), D), false);
    assert.equal(L.quiet(at('2026-12-16T23:00'), { ...D, quiet: false }), false);
    assert.equal(plain(L.hapticPattern('hour', 3, true)).length, 5);
    assert.deepEqual(plain(L.hapticPattern('minute')), [14]);
});

test('timers: run, pause, resume, finish; stopwatches; pomodoros', () => {
    const T = L.timer;
    let t = T.start(60000, 1000);
    assert.equal(T.value(t, 31000), 30000);
    t = T.toggle(t, 31000);
    assert.equal(T.running(t), false);
    assert.equal(T.value(t, 99000), 30000);
    t = T.toggle(t, 100000);
    assert.equal(T.done(t, 129999), false);
    assert.equal(T.done(t, 130000), true);
    let s = T.stopwatch(0);
    s = T.toggle(s, 5000);
    assert.equal(T.value(s, 9000), 5000);
    s = T.toggle(s, 10000);
    assert.equal(T.value(s, 12000), 7000);
    let p = T.start(25 * 60000, 0, { phase: 'work', done: 0 });
    for (let i = 1; i <= 4; i++) {
        p = T.next(p, 0);
        assert.equal(p.ms, (i === 4 ? 15 : 5) * 60000);
        p = T.next(p, 0);
        assert.equal(p.pomodoro.phase, 'work');
    }
    assert.equal(T.next(T.start(1000, 0), 0), null);
    assert.equal(L.clockText(299001), '5:00');
    assert.equal(L.clockText(3723000), '1:02:03');
    assert.equal(L.clockText(62340, true), '1:02.3');
    assert.deepEqual(plain(L.clockGroups(299001)), ['05', '00']);
    assert.deepEqual(plain(L.clockGroups(3723000)), ['1', '02', '03']);
});

test('headlines: plain text, shortened, grim ones skipped, both sources in turn', () => {
    assert.equal(L.plain('<!--Dec 16--> A <a href="x"><b>comet</b></a> (pictured) is seen &amp; named.'), 'A comet is seen & named.');
    assert.equal(L.shorten('Short.', 40), 'Short');
    assert.equal(L.shorten('A long story about a thing, which goes on and on past the limit', 40), 'A long story about a thing…');
    assert.ok(L.shorten('x'.repeat(100), 30).length <= 30);
    for (const s of ['Explosions at a plant kill 14', 'A magnitude 7.1 earthquake strikes', 'Former leader dies aged 90', 'Airstrikes hit the capital', 'Floods displace thousands'])
        assert.ok(L.grim(s), s);
    for (const s of ['A comet is named', 'The parliament elects a new speaker', 'Show HN: a flip clock', 'Scientists sequence the genome of the axolotl'])
        assert.ok(!L.grim(s), s);
    const wiki = { news: [{ story: 'Explosions kill 14.' }, { story: '<b>Comet</b> found.' }, { story: 'A new bridge opens.' }] };
    assert.deepEqual(plain(L.wikiHeadlines(wiki, { count: 3, max: 60, skipGrim: true })).map(h => h.text), ['Comet found', 'A new bridge opens']);
    assert.equal(L.wikiHeadlines(wiki, { count: 3, max: 60, skipGrim: false }).length, 3);
    const hn = [{ type: 'story', title: 'One' }, { type: 'job', title: 'Hiring' }, { type: 'story', title: 'Two', dead: true }, { type: 'story', title: 'Three' }];
    assert.deepEqual(plain(L.hnHeadlines(hn, { count: 5, max: 60 })).map(h => h.text), ['One', 'Three']);
    assert.deepEqual(plain(L.interleave([1, 2, 3], ['a'], 3)), [1, 'a', 2]);
    assert.equal(L.wikiUrl(Date.UTC(2026, 11, 6, 23)), 'https://api.wikimedia.org/feed/v1/wikipedia/en/featured/2026/12/06');
});

test('weather line: icon and temperature, high and low, rain coming, units', () => {
    const f = WeatherData.sample(Date.UTC(2026, 11, 16, 0));
    f.sample = false;
    // Day 0 of the sample is clear and 14..22 °C; day 1 brings rain.
    const now = Date.UTC(2026, 11, 16, 15, 30);
    const metric = plain(L.weatherLine(WeatherData, f, now, { units: 'metric', details: ['hilo', 'next', 'sun'], twelve: true }));
    assert.equal(metric[0].icon, 'clear');
    assert.match(metric[1], /^\d+°$/);
    assert.ok(metric.some(p => /^H\d+ L\d+$/.test(p)), JSON.stringify(metric));
    assert.ok(metric.some(p => /^sunset 6 PM$/.test(p)), JSON.stringify(metric));
    assert.ok(metric.some(p => /^rain from (12 AM|1 AM|2 AM|3 AM)$/.test(p)), JSON.stringify(metric));
    const imperial = plain(L.weatherLine(WeatherData, f, now, { units: 'imperial', details: [], twelve: false }));
    assert.equal(imperial.length, 2);
    assert.ok(Number(imperial[1].slice(0, -1)) > 40, imperial[1]);
});

test('sounds: every one bakes to finite, seamless, levelled stereo loops', () => {
    for (const kind of FlipNoise.KINDS) {
        const layers = FlipNoise.render(kind);
        assert.ok(layers.length >= 1, kind);
        for (const { channels, secs } of layers) {
            assert.equal(channels.length, 2);
            assert.equal(channels[0].length, Math.round(secs * FlipNoise.RATE), kind);
            let peak = 0, jump = 0;
            for (const ch of channels) {
                for (let i = 0; i < ch.length; i++) {
                    assert.ok(Number.isFinite(ch[i]), kind);
                    peak = Math.max(peak, Math.abs(ch[i]));
                }
                // The seam: the last sample runs into the first without a click.
                jump = Math.max(jump, Math.abs(ch[ch.length - 1] - ch[0]));
            }
            assert.ok(peak > 0.05 && peak <= 1, `${kind} peak ${peak}`);
            assert.ok(jump < 0.5, `${kind} seam ${jump}`);
        }
    }
});

test('sounds: the panel offers exactly the sounds there are', () => {
    const control = WP.schemaOf('flip-clock').find(c => c.key === 'noise');
    assert.deepEqual(plain(control.options.map(([v]) => v)).sort(), plain(FlipNoise.KINDS).sort());
    for (const kind of FlipNoise.KINDS) assert.ok(FlipNoise.NAMES[kind], kind);
});

test('fourteen segments: every letter and digit spelled, from real segments, none alike', () => {
    // flip-art.js draws only when asked; its tables load without a document.
    const FlipArt = new Function(`${readFileSync(join(WEB, 'wallpapers/flip-clock/flip-art.js'), 'utf8')}; return FlipArt;`)();
    const seen = new Map();
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') {
        const segs = FlipArt.SEG14[ch];
        assert.ok(segs, `no segments for ${ch}`);
        assert.match(segs, /^[a-n]+$/, ch);
        assert.equal(new Set(segs).size, segs.length, `${ch} lights a segment twice`);
        // Only S and 5 are alike, as on real displays.
        const key = [...segs].sort().join('');
        if (seen.has(key)) assert.equal(seen.get(key) + ch, 'S5', `${ch} looks like ${seen.get(key)}`);
        seen.set(key, ch);
    }
    // The pixel font can spell AM and PM, and every character the tiles riffle through.
    for (const ch of ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') assert.ok(FlipArt.PIXEL[ch], ch);
});
