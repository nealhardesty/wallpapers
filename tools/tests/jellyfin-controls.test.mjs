// Unit tests for the Jellyfin wallpaper's playback controls
// (web/wallpapers/jellyfin/jellyfin-controls.js), in a Node vm like the
// browser loads it: how big a finger's target is, which control a tap
// lands on, the two halves of a knob, where a test should tap, the press's
// curve, and the plain frames' transport bar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const WEB = resolve(import.meta.dirname, '../../web');
const context = vm.createContext({ performance });
vm.runInContext(readFileSync(join(WEB, 'wallpapers/jellyfin/jellyfin-controls.js'), 'utf8'), context);
const { JellyfinControls: C } = context;

const button = (id, action, x, y, w = 20, h = 20) => ({ id, action, x, y, w, h });

test('zone: a small control grows to a finger\'s size about its centre; a split one to a finger per half', () => {
    const z = C.zone(button('a', 'play', 100, 100, 20, 10));
    assert.deepEqual([z.w, z.h], [C.MIN, C.MIN]);
    assert.equal(z.x + z.w / 2, 110);
    assert.equal(z.y + z.h / 2, 105);
    const big = C.zone(button('b', 'play', 0, 0, 80, 60));
    assert.deepEqual([big.x, big.y, big.w, big.h], [0, 0, 80, 60], 'big enough already');
    const knob = C.zone({ id: 'k', split: 'x', actions: ['prev', 'next'], x: 0, y: 0, w: 30, h: 30 });
    assert.equal(knob.w, C.MIN * 2);
    assert.equal(knob.h, C.MIN);
});

test('hit: inside a drawn rect wins; between two, the nearer centre; nowhere near, nothing', () => {
    const left = button('left', 'back', 100, 100), right = button('right', 'fwd', 126, 100);
    const controls = [left, right];
    assert.equal(C.hit(controls, 110, 110).action, 'back');
    assert.equal(C.hit(controls, 136, 110).action, 'fwd');
    // In the gap: both zones hold it, and the nearer centre wins.
    assert.equal(C.hit(controls, 121, 110).action, 'back');
    assert.equal(C.hit(controls, 124, 110).action, 'fwd');
    // Just off the drawn rect but inside the grown zone.
    assert.equal(C.hit(controls, 110, 128).action, 'back');
    assert.equal(C.hit(controls, 400, 400), null);
    assert.equal(C.hit([], 0, 0), null);
    assert.equal(C.hit(undefined, 0, 0), null);
    // A drawn rect beats a nearer centre whose zone only overlaps it.
    const small = button('small', 'mute', 150, 100, 4, 4), wide = button('wide', 'play', 100, 90, 49, 30);
    assert.equal(C.hit([small, wide], 148, 102).action, 'play');
});

test('split: each half of a knob is its own action, and point() lands on each', () => {
    const knob = { id: 'channel', split: 'x', actions: ['prev', 'next'], x: 200, y: 200, w: 60, h: 60 };
    const tall = { id: 'lever', split: 'y', actions: ['fwd', 'back'], x: 400, y: 200, w: 30, h: 30 };
    assert.equal(C.actionAt(knob, 210, 230), 'prev');
    assert.equal(C.actionAt(knob, 250, 230), 'next');
    assert.equal(C.actionAt(tall, 415, 205), 'fwd');
    assert.equal(C.actionAt(tall, 415, 225), 'back');
    for (const c of [knob, tall]) {
        for (const action of C.actionsOf(c)) {
            const p = C.point(c, action);
            assert.equal(C.hit([knob, tall], p.x, p.y).action, action, `${c.id} ${action}`);
        }
    }
    assert.deepEqual([...C.actionsOf(button('x', 'mute', 0, 0))], ['mute']);
    assert.equal(C.find([knob, tall], 'back'), tall);
    assert.equal(C.find([knob], 'mute'), null);
});

test('state: a press goes down fast, holds, and comes back up by PRESS_MS; hover is per control', () => {
    const knob = { id: 'fine', split: 'x', actions: ['back', 'fwd'], x: 0, y: 0, w: 40, h: 40 };
    const env = { press: { id: 'fine', action: 'fwd', at: 1000 }, hover: null };
    assert.equal(C.state(env, knob, 1000).press, 0);
    assert.ok(C.state(env, knob, 1035).press > 0.4);
    const held = C.state(env, knob, 1100);
    assert.equal(held.press, 1);
    assert.equal(held.side, 1, 'the second half: forward');
    assert.equal(held.rest, false);
    assert.ok(C.state(env, knob, 1000 + C.PRESS_MS - 20).press < 0.2);
    assert.ok(C.state(env, knob, 1000 + C.PRESS_MS + 1).rest);
    const other = C.state(env, button('power', 'play', 0, 0), 1100);
    assert.ok(other.rest, 'a press on one control leaves the others');
    const hovered = C.state({ press: null, hover: { id: 'fine', action: 'back' } }, knob, 0);
    assert.deepEqual([hovered.hover, hovered.side, hovered.rest], [true, 0, false]);
});

test('bar: all six actions, each a finger wide, inside the picture and above the insets', () => {
    for (const [screen, insets, viewport] of [
        [{ x: 0, y: 0, w: 1280, h: 720 }, { bottom: 0 }, { w: 1280, h: 800 }],
        [{ x: 0, y: 200, w: 412, h: 232 }, { bottom: 0 }, { w: 412, h: 915 }],
        [{ x: 0, y: 0, w: 412, h: 915 }, { bottom: 48 }, { w: 412, h: 915 }],
    ]) {
        const bar = C.bar(screen, insets, viewport);
        assert.deepEqual([...bar.map(c => c.action)].sort(), [...C.ACTIONS].sort());
        for (const c of bar) {
            assert.ok(c.overlay && c.w >= C.MIN && c.h >= C.MIN, c.id);
            assert.ok(c.x >= screen.x && c.x + c.w <= screen.x + screen.w, `${c.id} across`);
            assert.ok(c.y >= screen.y && c.y + c.h <= Math.min(screen.y + screen.h, viewport.h - insets.bottom), `${c.id} down`);
            assert.equal(C.hit(bar, c.x + c.w / 2, c.y + c.h / 2).control, c, `${c.id} hits itself`);
        }
    }
});

test('on: the controls show unless the setting turns them off', () => {
    assert.equal(C.on({ config: {} }), true);
    assert.equal(C.on({ config: { showControls: true } }), true);
    assert.equal(C.on({ config: { showControls: false } }), false);
    assert.equal(C.on({}), true);
});
