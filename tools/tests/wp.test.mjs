// Unit tests for web/core/wp.js and the catalog, run in a Node vm: the same
// classic scripts the browser loads, without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';
import { URL_ALLOW } from '../audit.mjs';

const WEB = resolve(import.meta.dirname, '../../web');
const context = vm.createContext({ URLSearchParams });
const load = path => vm.runInContext(readFileSync(join(WEB, path), 'utf8'), context, { filename: path });
load('core/wp.js');
load('core/perf.js');
load('wallpapers/catalog.js');
const WP = context.WP;
// JSON round trip: vm objects have their own prototypes, which deepEqual minds.
const plain = value => JSON.parse(JSON.stringify(value));

test('seasons: the agreed wallpaper for every month', () => {
    const expected = ['snow', 'snow', 'snow', 'snow', 'fishtank', 'fireflies', 'fireflies', 'fireflies', 'leaves', 'halloween', 'harvest', 'advent'];
    // The 1st of each month (January's 1st is New Year's Day, First Light's: its own turn begins on the 3rd).
    expected.forEach((id, month) => assert.equal(WP.seasonalFor(new Date(2026, month, month ? 1 : 3)), id, `month ${month + 1}`));
});

test('seasons: December takes turns, one Christmas wallpaper a day', () => {
    const list = WP.SEASONS[11];
    assert.ok(Array.isArray(list) && list.length >= 2 && list[0] === 'advent', 'December is a list, Advent first');
    for (let day = 1; day <= 30; day++) assert.equal(WP.seasonalFor(new Date(2026, 11, day, 12)), list[(day - 1) % list.length], `Dec ${day}`);
    assert.notEqual(WP.seasonalFor(new Date(2026, 11, 1)), WP.seasonalFor(new Date(2026, 11, 2)), 'the 1st and the 2nd differ');
});

test('seasons: the holidays land on the wallpapers that keep them', () => {
    assert.equal(WP.seasonalFor(new Date(2026, 11, 24, 12)), 'christmas-village', 'Christmas Eve: the village');
    assert.equal(WP.seasonalFor(new Date(2026, 11, 25, 12)), 'lone-tree', 'Christmas Day: Lone Tree, presents under the tree');
    assert.equal(WP.seasonalFor(new Date(2026, 11, 31, 23, 59)), 'bokeh-christmas', "New Year's Eve: Bokeh Christmas's countdown");
});

test('seasons: New Year\'s Eve and Day are First Light\'s, but for the countdown before midnight and Ice Lanterns\' relighting after it', () => {
    assert.equal(WP.seasonalFor(new Date(2026, 11, 31, 0, 0)), 'first-light', 'the Eve begins with the globe');
    assert.equal(WP.seasonalFor(new Date(2026, 11, 31, 12)), 'first-light', 'midday on the Eve: the midnight rolling round the world');
    assert.equal(WP.seasonalFor(new Date(2026, 11, 31, 21, 59, 59)), 'first-light');
    assert.equal(WP.seasonalFor(new Date(2026, 11, 31, 22, 0)), 'bokeh-christmas', 'from 22:00, the countdown');
    assert.equal(WP.seasonalFor(new Date(2026, 11, 31, 23, 59, 59)), 'bokeh-christmas');
    assert.equal(WP.seasonalFor(new Date(2027, 0, 1, 0, 0, 0)), 'ice-lanterns', 'midnight itself: the lake relights from the shore');
    assert.equal(WP.seasonalFor(new Date(2027, 0, 1, 0, 59, 59)), 'ice-lanterns');
    assert.equal(WP.seasonalFor(new Date(2027, 0, 1, 1, 0)), 'first-light', 'then the rest of the world, still to come');
    assert.equal(WP.seasonalFor(new Date(2027, 0, 1, 23, 59, 59)), 'first-light');
});

test('seasons: on January 2 the New Year gives way to January\'s turns', () => {
    assert.equal(WP.seasonalFor(new Date(2027, 0, 2, 0, 0, 0)), WP.SEASONS[0][1]);
    assert.equal(WP.seasonalFor(new Date(2027, 0, 3, 12)), 'snow');
});

test('seasons: every seasonal wallpaper exists and can be shown', () => {
    const showable = WP.showable().map(entry => entry.id);
    for (const id of new Set([...WP.SEASONS.flat(), WP.NEW_YEAR.id, WP.NEW_YEAR.countdown])) assert.ok(showable.includes(id), id);
});

test('host kind: android, windows, the mac, their savers, the extension, else standalone', () => {
    assert.equal(WP.hostKind({ host: 'android' }, 'file:'), 'android');
    assert.equal(WP.hostKind({ host: 'windows' }, 'https:'), 'windows');
    assert.equal(WP.hostKind({ host: 'windows-saver' }, 'https:'), 'windows-saver');
    assert.equal(WP.hostKind({ host: 'windows' }, 'chrome-extension:'), 'extension');
    assert.equal(WP.hostKind({}, 'file:'), 'standalone');
    assert.equal(WP.hostKind({ host: 'mac' }, 'wallpapers:'), 'mac');
    assert.equal(WP.hostKind({ host: 'mac-saver' }, 'wallpapers:'), 'mac-saver');
    assert.equal(WP.hostKind({ host: 'toaster' }, 'https:'), 'standalone');
});

test('corner buttons: hosts that can\'t click the player get none', () => {
    assert.equal(WP.cornerButtons('standalone'), true);
    assert.equal(WP.cornerButtons('extension'), true);
    assert.equal(WP.cornerButtons('android'), false);
    assert.equal(WP.cornerButtons('windows'), false);
    assert.equal(WP.cornerButtons('windows-saver'), false);
    assert.equal(WP.cornerButtons('mac'), false);
    assert.equal(WP.cornerButtons('mac-saver'), false);
});

test('insets: t,r,b,l in CSS px on any host; Android keeps its 48 px default', () => {
    assert.deepEqual(plain(WP.parseInsets('0,0,48,0', 'windows')), { top: 0, right: 0, bottom: 48, left: 0 });
    assert.deepEqual(plain(WP.parseInsets('12,0,0,40', 'standalone')), { top: 12, right: 0, bottom: 0, left: 40 });
    assert.deepEqual(plain(WP.parseInsets(undefined, 'android')), { top: 0, right: 0, bottom: 48, left: 0 });
    assert.deepEqual(plain(WP.parseInsets('0,0,24,0', 'android')), { top: 0, right: 0, bottom: 24, left: 0 });
    for (const bad of ['', '1,2,3', '1,2,3,x', '-1,0,0,0', '0,0,9999,0'])
        assert.deepEqual(plain(WP.parseInsets(bad, 'windows')), { top: 0, right: 0, bottom: 0, left: 0 }, bad);
    assert.deepEqual(plain(WP.parseInsets('0, 0, 48.6, 0', 'windows')), { top: 0, right: 0, bottom: 49, left: 0 });
});

test('URL parameters: only known keys, values as given', () => {
    assert.deepEqual(plain(WP.parseParams('?w=fishtank&panel=open&tier=low&evil=1')), { w: 'fishtank', panel: 'open', tier: 'low' });
    assert.deepEqual(plain(WP.parseParams('')), {});
    assert.equal(WP.parseParams('?date=2026-12-25').date, '2026-12-25');
});

test('location: rounded to 0.1° and checked on the way out of storage', () => {
    assert.deepEqual(plain(WP.roundLocation(12.3456, -56.789)), { lat: 12.3, lon: -56.8 });
    assert.deepEqual(plain(WP.roundLocation(95, 190)), { lat: 90, lon: -170 }, 'clamped and wrapped');
    assert.deepEqual(plain(WP.roundLocation(-0.04, 0.04)), { lat: 0, lon: 0 }, 'no negative zero');
    assert.deepEqual(plain(WP.readLocation({ lat: 12.34, lon: -56.78, label: 'Testville', source: 'typed' })),
        { lat: 12.3, lon: -56.8, label: 'Testville', source: 'typed' });
    assert.equal(WP.readLocation(null), null);
    assert.equal(WP.readLocation({ lat: 'here', lon: 1 }), null);
    assert.equal(WP.readLocation({ lat: 1, lon: 2, source: 'gps' }).source, 'typed', 'an unknown source');
    assert.equal(WP.readLocation({ lat: 1, lon: 2, label: 7 }).label, '');
});

test('location: wallpapers that need it say so, and are network wallpapers with an offline scene', () => {
    for (const entry of WP.catalog.filter(e => e.needs)) {
        assert.ok(entry.needs.every(need => ['location'].includes(need)), entry.id);
        if (entry.needs.includes('location')) assert.ok(entry.network?.includes('geocoding-api.open-meteo.com'), `${entry.id}: the panel's geocoder`);
    }
    assert.deepEqual(URL_ALLOW['web/core/location.js'], ['geocoding-api.open-meteo.com']);
});

const defaults = { configVersion: 2, count: 10, colours: ['red', 'blue'], on: true };

test('clock: with no ?date=, the real time', () => {
    let t = Date.UTC(2026, 9, 22, 12);
    const now = WP.clock(undefined, () => t);
    assert.equal(now().getTime(), t);
    t += 5000;
    assert.equal(now().getTime(), t, 'and it ticks');
    assert.equal(WP.clock('next tuesday', () => t)().getTime(), t, 'nonsense is ignored');
    assert.equal(WP.clock('2026-02-31', () => t)().getTime(), t, 'so are days that don\'t exist');
});

test('clock: a date travels there, keeping the time of day, and ticks on', () => {
    let t = new Date(2026, 9, 22, 15, 4, 5).getTime();
    const now = WP.clock('2026-12-24', () => t);
    const at = now();
    assert.deepEqual([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()], [2026, 11, 24, 15, 4]);
    t += 60000;
    assert.equal(now().getMinutes(), 5);
});

test('clock: a date and time start at that moment, and tick past midnight', () => {
    let t = new Date(2026, 9, 22, 9, 0).getTime();
    const now = WP.clock('2026-12-31T23:59:50', () => t);
    assert.deepEqual([now().getMonth(), now().getDate(), now().getHours(), now().getMinutes(), now().getSeconds()], [11, 31, 23, 59, 50]);
    t += 10000;
    assert.deepEqual([now().getFullYear(), now().getMonth(), now().getDate(), now().getHours()], [2027, 0, 1, 0]);
    assert.equal(WP.clock('2026-12-31T22:00', () => t)().getHours(), 22, 'seconds are optional');
    assert.equal(WP.parseDate('2026-12-31T24:00'), null);
});

test('clock: a time with Z is that moment in UTC, wherever the test runs', () => {
    assert.equal(WP.parseDate('2026-06-21T12:00:00Z').getTime(), Date.UTC(2026, 5, 21, 12));
    assert.equal(WP.parseDate('2026-03-20T14:46Z').getTime(), Date.UTC(2026, 2, 20, 14, 46));
    assert.equal(WP.parseDate('2026-02-30T12:00Z'), null);
    assert.equal(WP.parseDate('2026-06-21Z'), null, 'a Z needs a time');
});

test('settings: stored overrides merge over defaults', () => {
    const merged = WP.mergeSettings(defaults, { configVersion: 2, count: 20 });
    assert.deepEqual(plain(merged), { configVersion: 2, count: 20, colours: ['red', 'blue'], on: true });
    merged.colours.push('green');
    assert.deepEqual(defaults.colours, ['red', 'blue'], 'defaults are never mutated');
});

test('settings: another configVersion or stale keys are dropped', () => {
    assert.equal(WP.mergeSettings(defaults, { configVersion: 1, count: 99 }).count, 10);
    assert.ok(!('gone' in WP.mergeSettings(defaults, { configVersion: 2, gone: 1 })));
    assert.equal(WP.mergeSettings({ a: 1 }, { a: 2 }).a, 2, 'no version on either side counts as equal');
});

test('settings: only what differs is saved, and nothing when nothing does', () => {
    assert.equal(WP.diffSettings(defaults, plain(defaults)), null);
    assert.deepEqual(plain(WP.diffSettings(defaults, { ...plain(defaults), count: 5, colours: ['red'] })), { configVersion: 2, count: 5, colours: ['red'] });
    assert.equal(WP.diffSettings(defaults, { ...plain(defaults), runtimeOnly: 1 }), null, 'keys the defaults lack are not saved');
});

test('settings: diff then merge round-trips', () => {
    const config = { ...plain(defaults), count: 3, on: false };
    assert.deepEqual(plain(WP.mergeSettings(defaults, WP.diffSettings(defaults, config))), config);
});

// Storage as the page keeps it, with the migration's changes applied.
const migrate = entries => plain(WP.migrated(entries));

test('renamed: every old id names a wallpaper there is, with its settings\' configVersion now', () => {
    for (const [old, { id, version }] of Object.entries(WP.RENAMED)) {
        assert.equal(WP.entry(old), undefined, `${old} is gone`);
        assert.ok(WP.entry(id), `${id} exists`);
        let own = null;
        vm.runInNewContext(readFileSync(join(WEB, 'wallpapers', id, 'defaults.js'), 'utf8'), { WP: { defaults: (_, values) => { own = values; } } });
        assert.equal(own.configVersion, version, `${id}'s defaults are configVersion ${version}`);
    }
    assert.equal(WP.renamedId('painted-village'), 'christmas-village');
    assert.equal(WP.renamedId('snow'), 'snow');
    assert.equal(WP.parseParams('?w=painted-village&panel=open').w, 'christmas-village', 'an old link opens the new id');
});

test('renamed: Painted Village\'s choice, settings, state and tier memory move to christmas-village, over the flat village\'s', () => {
    const before = {
        'wp:current': 'painted-village', 'wp:current@m-aaaaaa': 'painted-village', 'wp:current@m-bbbbbb': 'snow',
        'wp:painted-village': { configVersion: 1, sky: 'dusk', style: 'bricks' }, 'wp:painted-village:seen': 3, 'wp:perf:painted-village': 'Medium',
        'wp:christmas-village': { configVersion: 1, sky: 'night', houses: 9 }, 'wp:christmas-village:old': true, 'wp:perf:christmas-village': 'High',
        'wp:snow': { configVersion: 1, flakes: 5 }, 'wp:clock': { enabled: true },
    };
    const after = migrate(before);
    assert.deepEqual(after, {
        'wp:current': 'christmas-village', 'wp:current@m-aaaaaa': 'christmas-village', 'wp:current@m-bbbbbb': 'snow',
        'wp:christmas-village': { configVersion: 2, sky: 'dusk', style: 'bricks' }, 'wp:christmas-village:seen': 3, 'wp:perf:christmas-village': 'Medium',
        'wp:snow': { configVersion: 1, flakes: 5 }, 'wp:clock': { enabled: true },
    });
    assert.deepEqual(plain(WP.migrate(after)), {}, 'run again, nothing changes');
});

test('renamed: the flat village\'s own settings go; a fresh run and today\'s settings are left alone', () => {
    const flat = { 'wp:current': 'christmas-village', 'wp:christmas-village': { configVersion: 1, sky: 'night', scale: 1.3 }, 'wp:perf:christmas-village': 'High' };
    assert.deepEqual(migrate(flat), { 'wp:current': 'christmas-village', 'wp:perf:christmas-village': 'High' }, 'the choice stays: the id now means the painted village');
    assert.deepEqual(plain(WP.migrate(migrate(flat))), {});
    assert.deepEqual(plain(WP.migrate({})), {}, 'nothing written on a fresh run');
    const today = { 'wp:current@m-aaaaaa': 'christmas-village', 'wp:christmas-village': { configVersion: 2, sky: 'dusk' }, 'wp:christmas-village:seen': 1 };
    assert.deepEqual(plain(WP.migrate(today)), {});
    // Settings from a configVersion the painted village never had don't come over; the rest of it does.
    assert.deepEqual(migrate({ 'wp:painted-village': { configVersion: 0, sky: 'day' }, 'wp:painted-village:seen': 2 }), { 'wp:christmas-village:seen': 2 });
});

test('renamed: an imported file maps the same way, and what it drops never removes anything here', () => {
    const old = { 'wp:current': 'painted-village', 'wp:painted-village': { configVersion: 1, snowfall: 0.6 }, 'wp:christmas-village': { configVersion: 1, sky: 'night' } };
    assert.deepEqual(plain(WP.migrated(old)), { 'wp:current': 'christmas-village', 'wp:christmas-village': { configVersion: 2, snowfall: 0.6 } });
    assert.deepEqual(plain(WP.migrated({ 'wp:christmas-village': { configVersion: 1, sky: 'night' }, 'wp:snow': null })), { 'wp:snow': null },
        'the flat village\'s settings are left out, not written as a removal');
    const fresh = { 'wp:current': 'christmas-village', 'wp:christmas-village': { configVersion: 2, sky: 'day' } };
    assert.deepEqual(plain(WP.migrated(fresh)), fresh, 'a file from after the rename comes in as it is');
});

test('tiers: URL override, then saved mode, then Auto', () => {
    assert.equal(WP.modeOf({ override: 'low', saved: { mode: 'high' } }), 'low');
    assert.equal(WP.modeOf({ saved: { mode: 'medium' } }), 'medium');
    assert.equal(WP.modeOf({ saved: null }), 'auto');
    assert.equal(WP.modeOf({ override: 'turbo', saved: null }), 'auto', 'unknown values are ignored');
});

const FISH = { effects: [['depthBlur', 'high'], ['caustics', 'medium'], ['glass', 'low']] };
const policy = (signals = {}) => WP.powerPolicy({ host: 'standalone', ...signals });

test('quality: a tier keeps the effects declared for it, and slow motion its own fps', () => {
    assert.deepEqual(plain(WP.qualityFor('high', FISH).effects), ['depthBlur', 'caustics', 'glass']);
    assert.deepEqual(plain(WP.qualityFor('medium', FISH).effects), ['caustics', 'glass']);
    assert.deepEqual(plain(WP.qualityFor('low', FISH).effects), ['glass']);
    assert.equal(WP.qualityFor('low', { motion: 'slow' }).fps, 10);
    assert.equal(WP.qualityFor('high', {}, 30).fps, 30, 'a power cap applies to the display rate too');
});

test('ladder: from the ceiling down, every rung cheaper than the last', () => {
    const rungs = WP.ladder(FISH);
    assert.equal(rungs[0].label, 'High');
    assert.ok(rungs.some(r => r.label === 'Medium') && rungs.some(r => r.label === 'Low'));
    assert.equal(rungs.at(-1).fps, 10);
    const cost = q => (q.fps || 60) * q.renderScale ** 2 * q.dpr ** 2 * (0.5 + q.density) * (1 + q.effects.length);
    for (let i = 1; i < rungs.length; i++) assert.ok(cost(rungs[i]) < cost(rungs[i - 1]), `${rungs[i].label} costs more than ${rungs[i - 1].label}`);
    assert.equal(WP.ladder(FISH, { ceiling: 'medium' })[0].label, 'Medium');
    assert.deepEqual(plain(WP.ladder({}, { ceiling: 'low' }).map(r => r.label)), ['Low', 'Low, 15 fps', 'Low, 10 fps']);
});

// A fake clock: frames at the rung's rate, each taking `ms(now)` of work.
function run(governor, ms, from, to) {
    const changes = [];
    for (let now = from; now < to; now += 1000 / (governor.quality.fps || 60)) {
        if (governor.sample(ms(now), now)) changes.push({ at: Math.round(now), rung: governor.rung });
    }
    return changes;
}

test('governor: slow frames step down within 3 s, and keep stepping', () => {
    const governor = new WP.Governor({ rungs: WP.ladder(FISH) });
    const changes = run(governor, () => 15, 0, 10000);
    assert.ok(changes.length >= 2, 'stepped more than once');
    assert.ok(changes[0].at <= 3000, `first step at ${changes[0].at} ms`);
});

test('governor: a calm device stays put, then climbs back after 20 s', () => {
    const governor = new WP.Governor({ rungs: WP.ladder(FISH), start: 4 });
    assert.deepEqual(run(governor, () => 1, 0, 19000), []);
    const changes = run(governor, () => 1, 19000, 45000);
    assert.equal(changes[0].rung, 3);
    assert.ok(changes[0].at >= 20000);
});

test('governor: a step up that fails is locked out, so it never flaps', () => {
    const rungs = WP.ladder(FISH);
    const governor = new WP.Governor({ rungs, start: 3 });
    // Cheap on rung 3, too slow on rung 2: up at 20 s, back down by 22 s,
    // then no more tries for 5 minutes.
    const ms = () => governor.rung <= 2 ? 20 : 1;
    const changes = run(governor, ms, 0, 200000);
    assert.deepEqual(changes.map(c => c.rung).slice(0, 2), [2, 3]);
    assert.equal(changes.length, 2, `flapped: ${JSON.stringify(changes)}`);
});

test('power: battery, saver, heat and reduced motion lower the ceiling; the strictest wins', () => {
    assert.equal(policy().ceiling, 'high');
    assert.equal(WP.powerPolicy({ host: 'android' }).ceiling, 'medium');
    assert.equal(WP.powerPolicy({ host: 'android' }).fpsCap, 30);
    assert.equal(policy({ battery: { charging: true, level: 0.1 } }).ceiling, 'high');
    assert.equal(policy({ battery: { charging: false, level: 0.5 } }).ceiling, 'medium');
    assert.equal(policy({ battery: { charging: false, level: 0.1 } }).ceiling, 'low');
    assert.equal(policy({ batteryAware: false, battery: { charging: false, level: 0.1 } }).ceiling, 'high');
    assert.equal(policy({ saver: true }).fpsCap, 15);
    assert.equal(policy({ thermal: 'moderate' }).ceiling, 'medium');
    assert.equal(WP.powerPolicy({ host: 'android', thermal: 'moderate' }).ceiling, 'low');
    assert.deepEqual(plain(policy({ thermal: 'critical' })), { ceiling: 'low', fpsCap: 10, pause: true, reasons: ['hot'] });
    assert.equal(policy({ reducedMotion: true }).fpsCap, 20);
    assert.equal(WP.powerPolicy({ host: 'android', hidden: true }).pause, true, 'hidden pauses');
    assert.equal(WP.powerPolicy({ host: 'android', saver: true, preview: true }).ceiling, 'high', 'the picker preview gets the best');
});

test('power: remote desktop lowers the ceiling to Low', () => {
    const remote = policy({ remote: true });
    assert.equal(remote.ceiling, 'low');
    assert.ok(remote.reasons.includes('remote desktop'));
    assert.equal(remote.pause, false);
    assert.equal(policy({ remote: true, reducedMotion: true }).fpsCap, WP.TIERS.low.fps);
});

test('display: its own key for the choice, a bad key falls back', () => {
    assert.equal(WP.currentKey({}), 'wp:current');
    assert.equal(WP.currentKey({ display: 'm-3fa9c2' }), 'wp:current@m-3fa9c2');
    assert.equal(WP.currentKey({ display: '../x' }), 'wp:current');
    assert.equal(WP.currentKey({ display: '' }), 'wp:current');
});

test('plan: a pinned tier never beats the power ceiling; Auto starts where it settled', () => {
    const onBattery = policy({ battery: { charging: false, level: 0.5 } });
    assert.equal(WP.planQuality({ entry: FISH, mode: 'high', policy: onBattery }).quality.tier, 'medium');
    assert.equal(WP.planQuality({ entry: FISH, mode: 'low', policy: policy() }).quality.tier, 'low');
    const plan = WP.planQuality({ entry: FISH, policy: policy(), memory: 'Medium' });
    assert.equal(plan.quality.label, 'Medium');
    assert.equal(WP.planQuality({ entry: FISH, policy: policy(), memory: 'gone' }).start, 0);
});

test('frame pacing: caps hold on a 60 Hz display', () => {
    const framesInOneSecond = fps => {
        let last = -Infinity, frames = 0;
        for (let tick = 0; tick < 60; tick++) {
            const now = tick * (1000 / 60) + (Math.random() - 0.5);   // vsync with jitter
            if (WP.frameDue(now, last, fps)) { last = now; frames++; }
        }
        return frames;
    };
    assert.equal(framesInOneSecond(0), 60);
    assert.ok(Math.abs(framesInOneSecond(30) - 30) <= 1, `30 fps cap gave ${framesInOneSecond(30)}`);
    assert.ok(Math.abs(framesInOneSecond(20) - 20) <= 1, `20 fps cap gave ${framesInOneSecond(20)}`);
});

test('frame pacing: idleUntil takes a wait in ms, never a deadline', () => {
    // host.idleUntil(ms) rests for ms from now; a performance.now()-based deadline passed to it rests as long as
    // the page has been open (Snow Globe froze after a while until the mouse moved, 2026-11-25).
    for (const entry of WP.catalog.filter(e => !e.pseudo && e.scripts.length)) {
        for (const script of entry.scripts) {
            const source = readFileSync(join(WEB, 'wallpapers', script), 'utf8');
            const bad = source.match(/idleUntil\(\s*(performance\.now\(\)|this\.host\.now\(\)|Date\.now\(\))\s*\+/);
            assert.ok(!bad, `${script}: ${bad?.[0]}`);
        }
    }
});

test('catalog: unique ids, and every script and defaults file exists', () => {
    const ids = WP.catalog.map(entry => entry.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const entry of WP.catalog.filter(e => !e.pseudo && e.scripts.length)) {
        for (const script of [...entry.scripts, ...entry.settingsScripts || []]) assert.ok(existsSync(join(WEB, 'wallpapers', script)), script);
        assert.ok(existsSync(join(WEB, 'wallpapers', entry.id, 'defaults.js')), `${entry.id}/defaults.js`);
    }
});

test('defaults: each file registers its own id with plain JSON values', () => {
    for (const entry of WP.catalog.filter(e => !e.pseudo && e.scripts.length)) {
        const registered = [];
        const sandbox = vm.createContext({ WP: { defaults: (id, values) => registered.push([id, values]) } });
        vm.runInContext(readFileSync(join(WEB, 'wallpapers', entry.id, 'defaults.js'), 'utf8'), sandbox);
        assert.equal(registered.length, 1, entry.id);
        const [id, values] = registered[0];
        assert.equal(id, entry.id);
        assert.deepEqual(plain(values), JSON.parse(JSON.stringify(values)), `${entry.id} defaults must survive JSON`);
        assert.ok(!('statusBarHeight' in values), `${entry.id}: insets replaced statusBarHeight`);
    }
});

test('network: every online wallpaper\'s hosts are on the audit allowlist', () => {
    for (const entry of WP.catalog.filter(e => Array.isArray(e.network))) {
        const allowed = URL_ALLOW[`web/wallpapers/${entry.id}/`] || [];
        for (const host of entry.network) assert.ok(allowed.includes(host), `${entry.id}: ${host} missing from URL_ALLOW`);
    }
});

// Every wallpaper with settings: its schema and defaults.js must agree.
function schemaFor(id) {
    const sandbox = vm.createContext({ URLSearchParams, Date });
    vm.runInContext(readFileSync(join(WEB, 'core/wp.js'), 'utf8'), sandbox);
    for (const file of WP.entry(id)?.settingsScripts || []) vm.runInContext(readFileSync(join(WEB, 'wallpapers', file), 'utf8'), sandbox);
    vm.runInContext(readFileSync(join(WEB, 'wallpapers', id, 'defaults.js'), 'utf8'), sandbox);
    vm.runInContext(readFileSync(join(WEB, 'wallpapers', id, 'settings.js'), 'utf8'), sandbox);
    return { schema: sandbox.WP.schemaOf(id), defaults: sandbox.WP.defaultsOf(id) };
}
const withSettings = WP.catalog.filter(e => !e.pseudo && existsSync(join(WEB, 'wallpapers', e.id, 'settings.js')));

test('schema: every wallpaper with code has settings.js', () => {
    for (const entry of WP.catalog.filter(e => !e.pseudo && e.scripts.length)) {
        assert.ok(existsSync(join(WEB, 'wallpapers', entry.id, 'settings.js')), `${entry.id}/settings.js`);
    }
});

test('schema: every control has a default, and every default a control', () => {
    for (const { id } of withSettings) {
        const { schema, defaults } = schemaFor(id);
        const keys = new Set(schema.filter(c => c.key).map(c => c.key));
        for (const key of keys) assert.ok(key in defaults, `${id}: control ${key} has no default`);
        for (const key of Object.keys(defaults)) {
            if (key !== 'configVersion') assert.ok(keys.has(key), `${id}: default ${key} has no control`);
        }
    }
});

test('schema: every default fits its control (range, step grid, options)', () => {
    for (const { id } of withSettings) {
        const { schema, defaults } = schemaFor(id);
        for (const c of schema.filter(c => c.key)) {
            const value = c.get ? c.get(defaults) : defaults[c.key];
            const where = `${id}.${c.key}`;
            if (c.type === 'range') {
                assert.ok(value >= c.min && value <= c.max, `${where}: ${value} outside ${c.min}..${c.max}`);
                const steps = (value - c.min) / c.step;
                assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6, `${where}: ${value} is off the ${c.step} step grid, so the slider would round it`);
            } else if (c.type === 'select') {
                const options = typeof c.options === 'function' ? c.options(defaults) : c.options;
                assert.ok(options.some(([v]) => JSON.stringify(v) === JSON.stringify(value)), `${where}: ${JSON.stringify(value)} isn't an option`);
            } else if (c.type === 'toggle') {
                assert.equal(typeof value, 'boolean', where);
            } else if (c.type === 'multi') {
                assert.ok(Array.isArray(value) && value.every(v => c.options.some(([o]) => o === v)), where);
            } else if (c.type === 'colors') {
                assert.ok(Array.isArray(value) && value.every(v => /^#[0-9a-f]{6}$/i.test(v)), where);
            } else {
                assert.ok(['number', 'text', 'color'].includes(c.type), `${where}: unknown type ${c.type}`);
            }
            assert.equal(typeof c.label === 'function' ? typeof c.label() : typeof c.label, 'string', `${where}: label`);
        }
    }
});

test('thumbnails: every offline wallpaper has a small one', () => {
    for (const entry of WP.catalog.filter(e => !e.pseudo && !e.disabled && (!e.network || e.offline) && e.id !== 'blank')) {
        const path = join(WEB, 'wallpapers', entry.id, 'thumb.webp');
        assert.ok(existsSync(path), `${entry.id}: run make thumbnails`);
        const bytes = readFileSync(path);
        assert.equal(bytes.toString('latin1', 8, 12), 'WEBP', `${entry.id}: not a WebP`);
        assert.ok(bytes.length < 40 * 1024, `${entry.id}: thumbnail over 40 KB`);
    }
});

// network: 'user' (Jellyfin) is the one server the user types: no fixed
// host anywhere, and (spike 9.0) no extension permission either, since its
// CORS answers every origin.
test('network: a user-chosen server is declared as such, with nothing fixed to allow', () => {
    for (const entry of WP.catalog.filter(e => e.network && !Array.isArray(e.network))) {
        assert.equal(entry.network, 'user', `${entry.id}: network is a list of hosts or 'user'`);
        assert.equal(URL_ALLOW[`web/wallpapers/${entry.id}/`], undefined, `${entry.id}: a user's server is never a fixed URL`);
    }
    const manifest = JSON.parse(readFileSync(join(WEB, 'manifest.json'), 'utf8'));
    assert.equal(manifest.optional_host_permissions, undefined, 'no optional hosts: spike 9.0 found none needed');
});

test('jellyfin: the client version it reports is the manifest\'s', () => {
    const manifest = JSON.parse(readFileSync(join(WEB, 'manifest.json'), 'utf8'));
    const source = readFileSync(join(WEB, 'wallpapers/jellyfin/jellyfin.js'), 'utf8');
    assert.equal(source.match(/static VERSION = '([^']+)'/)?.[1], manifest.version);
});

test('the version the panel shows is the manifest\'s', () => {
    const manifest = JSON.parse(readFileSync(join(WEB, 'manifest.json'), 'utf8'));
    const source = readFileSync(join(WEB, 'core/wp.js'), 'utf8');
    assert.equal(source.match(/WP\.VERSION = '([^']+)'/)?.[1], manifest.version);
    assert.match(readFileSync(join(WEB, 'core/panel.js'), 'utf8'), /Wallpapers \$\{WP\.VERSION\}/);
});

test('extension: host_permissions are exactly the catalog\'s network hosts', () => {
    const manifest = JSON.parse(readFileSync(join(WEB, 'manifest.json'), 'utf8'));
    const hosts = [...new Set(WP.catalog.flatMap(e => Array.isArray(e.network) ? e.network : []))].sort();
    assert.deepEqual(manifest.host_permissions.map(p => p.match(/^https:\/\/([^/]+)\/\*$/)?.[1]).sort(), hosts);
    assert.equal(manifest.manifest_version, 3);
    assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
    assert.deepEqual(manifest.permissions ?? [], [], 'no permissions beyond the hosts: settings live in localStorage');
});

test('icons: every one the manifests name exists', () => {
    const manifest = JSON.parse(readFileSync(join(WEB, 'manifest.json'), 'utf8'));
    const app = JSON.parse(readFileSync(join(WEB, 'app.webmanifest'), 'utf8'));
    for (const path of [...Object.values(manifest.icons), ...app.icons.map(i => i.src)]) assert.ok(existsSync(join(WEB, path)), path);
});

test('CSP: pages carry the extension\'s policy and have no inline script', () => {
    for (const page of ['index.html', 'stage.html']) {
        const html = readFileSync(join(WEB, page), 'utf8');
        assert.match(html, /http-equiv="Content-Security-Policy" content="script-src 'self'/, page);
        assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, `${page}: inline <script>`);
        assert.doesNotMatch(html, /\son[a-z]+=/i, `${page}: inline event handler`);
    }
});

// The ID Chrome derives from the manifest's public key: the first 32 hex
// digits of its SHA-256, written with a–p. Pinned so the extension keeps
// its ID, and with it its settings, wherever it's unpacked (SPEC §5).
export const EXTENSION_ID = 'hajnldgffgkdnbimdihipffnimjckgcp';

test('extension: the manifest key pins the documented ID', () => {
    const { key } = JSON.parse(readFileSync(join(WEB, 'manifest.json'), 'utf8'));
    const hex = createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32);
    assert.equal([...hex].map(c => String.fromCharCode(97 + parseInt(c, 16))).join(''), EXTENSION_ID);
});
