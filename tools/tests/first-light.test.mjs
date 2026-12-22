// Unit tests for First Light's data and logic (web/wallpapers/first-light/:
// first-light-data.js, first-light-logic.js), loaded into a Node vm as the
// stage loads them, after core/clockface.js for the zone helpers and World
// Clock's cities, which every zone must agree with.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const WEB = resolve(import.meta.dirname, '../../web');
const context = vm.createContext({ Intl });
for (const file of ['core/clockface.js', 'wallpapers/world-clock/world-cities.js',
    'wallpapers/first-light/first-light-data.js', 'wallpapers/first-light/first-light-logic.js']) {
    vm.runInContext(readFileSync(join(WEB, file), 'utf8'), context, { filename: file });
}
const [L, CITIES, CF] = vm.runInContext('[FirstLightLogic, WORLD_CITIES, WP.clockface]', context);
const HOUR = 3600000, MINUTE = 60000;
const plain = value => JSON.parse(JSON.stringify(value));

// The local wall-clock time of a moment in an IANA zone, as 'YYYY-MM-DD HH:MM'.
const wall = (ms, zone) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
        timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(ms)).map(p => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
};

test('data: the zone grid decodes whole, a quarter degree a cell', () => {
    const z = L.zoneGrid();
    assert.equal(z.step, 0.25);
    assert.equal(z.width, 1440);
    assert.equal(z.height, 720);
    assert.equal(z.grid.length, 1440 * 720);
    assert.ok(z.names.length > 30 && z.names.length <= 90, `${z.names.length} zones`);
    for (let i = 0; i < z.grid.length; i += 997) assert.ok(z.grid[i] < z.names.length, `cell ${i}`);
    for (const name of z.names) assert.ok(typeof name === 'number' || CF.offsetMinutes(new Date(), name) !== undefined, String(name));
});

test('data: the populated places decode onto the map', () => {
    const places = L.placeList();
    assert.ok(places.length > 7000, `${places.length} places`);
    for (const p of places) {
        assert.ok(p.lon >= -180 && p.lon <= 180 && p.lat >= -90 && p.lat <= 90, JSON.stringify(p));
        assert.ok(p.size >= 0 && p.size <= 15);
    }
    assert.ok(places.some(p => p.size >= 12), 'some megacities');
});

test('zones: every World Clock city sits in a zone that keeps its New Year', () => {
    const z = L.zoneGrid();
    for (const year of [2027, 2030]) {
        const offsets = L.newYearOffsets(year);
        for (const c of CITIES) {
            const name = z.names[L.zoneAt(c.lat, c.lon)];
            const jan = Date.UTC(year, 0, 1, 12);
            assert.equal(offsets[L.zoneAt(c.lat, c.lon)], CF.offsetMinutes(new Date(jan), c.zone), `${c.name} (${c.zone}) in ${name}, ${year}`);
        }
    }
});

test('zones: a few known places', () => {
    const at = (lat, lon) => L.offsetOf(L.zoneGrid().names[L.zoneAt(lat, lon)], Date.UTC(2027, 0, 1));
    assert.equal(at(1.9, -157.4), 840, 'Kiritimati: UTC+14');
    assert.equal(at(-43.95, -176.55), 825, 'the Chathams: UTC+13:45 in their summer');
    assert.equal(at(-36.85, 174.76), 780, 'Auckland: UTC+13 in its summer');
    assert.equal(at(27.7, 85.3), 345, 'Kathmandu: UTC+5:45');
    assert.equal(at(28.6, 77.2), 330, 'Delhi: UTC+5:30');
    assert.equal(at(-12.46, 130.84), 570, 'Darwin: UTC+9:30');
    assert.equal(at(51.5, -0.12), 0, 'London: UTC');
    assert.equal(at(47.56, -52.71), -210, 'St John’s: UTC−3:30');
    assert.equal(at(40.7, -74), -300, 'New York: UTC−5');
    assert.equal(at(0.2, -176.48), -720, 'Baker Island: UTC−12');
});

test('strikes: every zone strikes at its own local midnight on 1 January', () => {
    for (const year of [2027, 2028, 2031]) {
        const names = L.zoneGrid().names;
        for (const name of names) {
            const at = L.newYearIn(name, year);
            if (typeof name === 'string') assert.equal(wall(at, name), `${year}-01-01 00:00`, `${name} ${year}`);
            else assert.equal(at, Date.UTC(year, 0, 1) - name * MINUTE, `UTC${name / 60} ${year}`);
        }
    }
});

test('strikes: in order, from UTC+14 to UTC−12, twenty-six hours', () => {
    const list = L.strikes(2027);
    assert.ok(list.length >= 36 && list.length <= 40, `${list.length} strikes`);
    assert.equal(list[0].offset, 840);
    assert.equal(list.at(-1).offset, -720);
    assert.equal(list.at(-1).at - list[0].at, 26 * HOUR);
    assert.equal(list[0].at, Date.UTC(2026, 11, 31, 10, 0));
    for (let i = 1; i < list.length; i++) assert.ok(list[i].at > list[i - 1].at, `strike ${i} after ${i - 1}`);
    const offsets = plain(list.map(s => s.offset));
    for (const odd of [825, 630, 570, 525, 345, 330, 270, 210, -210, -570]) assert.ok(offsets.includes(odd), `UTC${odd / 60}`);
});

test('strikes: January has no clock changes to trip over', () => {
    // The offset at each strike is the offset an hour either side: no zone
    // changes its clocks across New Year's night, so one reading is enough.
    for (const year of [2027, 2029]) {
        for (const name of L.zoneGrid().names) {
            const at = L.newYearIn(name, year);
            assert.equal(L.offsetOf(name, at - HOUR), L.offsetOf(name, at + HOUR), `${name} ${year}`);
        }
    }
});

test('people: a population for every strike, adding up to the world', () => {
    for (const s of L.strikes(2027)) assert.ok(String(s.offset) in L.POPULATION, `UTC${s.offset / 60} has a population`);
    assert.ok(L.WORLD > 7900 && L.WORLD < 8500, `${L.WORLD} million`);
    const list = L.strikes(2027);
    assert.equal(L.progress(list, list[0].at - 1).done, 0);
    const all = L.progress(list, list.at(-1).at);
    assert.equal(all.done, list.length);
    assert.ok(Math.abs(all.share - 1) < 1e-9);
    assert.equal(all.next, null);
    const china = L.progress(list, Date.UTC(2026, 11, 31, 16, 0));
    assert.ok(china.share > 0.2 && china.share < 0.3, `China in: ${china.share}`);
    assert.equal(china.next.offset, 420);
    assert.equal(china.toNext, HOUR);
});

test('season: the New Year window, and the rest of the year', () => {
    const w = L.windowOf(2027);
    assert.equal(w.first, Date.UTC(2026, 11, 31, 10));
    assert.equal(w.last, Date.UTC(2027, 0, 1, 12));
    assert.equal(w.to - w.from, 62 * HOUR, "a day before first light to half a day after the last");
    const at = iso => plain(L.season(Date.parse(iso)));
    assert.deepEqual([at('2026-12-31T11:00:00Z').newYear, at('2026-12-31T11:00:00Z').year], [true, 2027]);
    assert.deepEqual([at('2026-12-30T10:00:00Z').newYear, at('2026-12-30T10:00:00Z').year], [true, 2027]);
    assert.deepEqual([at('2026-12-30T09:59:59Z').newYear, at('2026-12-30T09:59:59Z').year], [false, 2027]);
    assert.deepEqual([at('2027-01-02T00:00:00Z').newYear, at('2027-01-02T00:00:00Z').year], [false, 2028]);
    assert.deepEqual([at('2027-06-15T12:00:00Z').newYear, at('2027-06-15T12:00:00Z').year], [false, 2028]);
    assert.deepEqual([at('2026-12-07T12:00:00Z').newYear, at('2026-12-07T12:00:00Z').year], [false, 2027]);
});

test('meridian: midnight at 0° at 00:00 UTC, moving west fifteen degrees an hour', () => {
    assert.equal(L.meridian(Date.UTC(2027, 0, 1, 0)), 0);
    assert.equal(L.meridian(Date.UTC(2027, 0, 1, 1)), -15);
    assert.equal(L.meridian(Date.UTC(2026, 11, 31, 11)), -165);
    assert.equal(L.sinceMidnight(780, Date.UTC(2026, 11, 31, 11, 30)), 30 * MINUTE);
});

test('words: durations, clocks, ago and offsets', () => {
    assert.equal(L.duration(12_000), '12 s');
    assert.equal(L.duration(249_000), '4 m 09 s');
    assert.equal(L.duration(3 * HOUR + 5 * MINUTE), '3 h 05 m');
    assert.equal(L.duration(52 * HOUR), '2 d 4 h');
    assert.equal(L.clock(3 * HOUR + 5 * MINUTE + 9000), '3:05:09');
    assert.equal(L.clock(249_000), '4:09');
    assert.equal(L.ago(20_000), 'just now');
    assert.equal(L.ago(MINUTE), '1 minute ago');
    assert.equal(L.ago(3 * HOUR + MINUTE), '3 hours ago');
    assert.equal(L.offsetLabel(0), 'UTC');
    assert.equal(L.offsetLabel(345), 'UTC+5:45');
    assert.equal(L.offsetLabel(-210), 'UTC−3:30');
});

test('demo: from a minute before first light to an hour after the last, round again', () => {
    const w = L.windowOf(2027);
    assert.equal(L.demoAt(0, 2027, 15), w.first - MINUTE);
    assert.equal(L.demoAt(15_000, 2027, 15), w.first - MINUTE + HOUR);
    const span = w.last + HOUR - (w.first - MINUTE);
    assert.equal(L.demoAt(span / HOUR * 15_000, 2027, 15), w.first - MINUTE, 'loops');
});

test('light curves: the flash and the year-round glow', () => {
    assert.equal(L.flash(-1), 0);
    assert.ok(Math.abs(L.flash(1.2) - 1) < 1e-9);
    assert.ok(L.flash(60) < 0.3 && L.flash(60) > 0.1);
    assert.equal(L.midnightGlow(-1), 0);
    assert.equal(L.midnightGlow(0), 1);
    assert.ok(L.midnightGlow(3 * HOUR) < 0.1);
});

test('close view: the camera reaches each zone as it strikes, gliding between them, never jumping', () => {
    // Each zone at its offset's own meridian, its latitude swinging, as a
    // stand-in for the cities' middles: big hops east and west, north and south.
    const list = L.strikes(2027).map((s, i) => ({ at: s.at, lon: L.wrap(s.offset / 4 + (i % 3 - 1) * 25), lat: i % 2 ? 40 : -30 }));
    const opts = { linger: 45000, glide: 75000, drift: 5 };
    const at = ms => {
        let prev = null, next = null;
        for (const s of list) { if (s.at <= ms) prev = s; else if (!next) next = s; }
        return L.follow(ms, prev, next, opts);
    };
    for (const s of list) {
        const f = at(s.at);
        assert.ok(Math.abs(L.wrap(f.lon - s.lon)) < 1e-6 && Math.abs(f.lat - s.lat) < 1e-6, `over the zone as it strikes: ${JSON.stringify([f, s])}`);
        assert.ok(Math.abs(L.wrap(at(s.at - 1000).lon - s.lon)) < 0.01, 'arriving from just east of it');
    }
    // Every second from an hour before first light to an hour after the last.
    let last = at(list[0].at - HOUR), fastest = 0;
    for (let ms = list[0].at - HOUR + 1000; ms < list.at(-1).at + HOUR; ms += 1000) {
        const f = at(ms);
        fastest = Math.max(fastest, Math.hypot(L.wrap(f.lon - last.lon), f.lat - last.lat));
        last = f;
    }
    // A glide of 75 s, eased (smootherstep): at most 1.875 × the longest hop / 75 s.
    const hop = Math.max(...list.slice(1).map((s, i) => Math.hypot(L.wrap(s.lon - list[i].lon), s.lat - list[i].lat)));
    assert.ok(fastest < 1.875 * (hop + opts.drift) / 75, `at most ${fastest.toFixed(2)}° in a second, hops up to ${hop.toFixed(0)}°`);
    // Lingers over the zone just struck, then is on its way, there within two minutes.
    const s = list[5], n = list[6];
    assert.deepEqual(plain(at(s.at + 30000)), plain({ lon: s.lon, lat: s.lat }));
    assert.ok(Math.abs(L.wrap(at(s.at + 120000).lon - n.lon)) <= opts.drift + 1e-6);
    // After the last: still; before the first: waiting a little east of it.
    assert.deepEqual(plain(at(list.at(-1).at + 5 * HOUR)), plain({ lon: list.at(-1).lon, lat: list.at(-1).lat }));
    assert.ok(Math.abs(L.wrap(at(list[0].at - 5 * HOUR).lon - list[0].lon - 5)) < 1e-6);
});
