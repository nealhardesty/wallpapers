import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../web/wallpapers/fractal-explorer/fractal-math.js', import.meta.url), 'utf8');
const { maps, escape } = vm.runInNewContext(source + '; FractalMath');

test('Mandelbrot interior and exterior, Julia starts at the pixel', () => {
    assert.equal(escape(maps.mandelbrot, 0, 0), 0);
    assert.equal(escape(maps.mandelbrot, -1, 0), 0);
    assert.ok(escape(maps.mandelbrot, 1, 0) > 0);
    assert.equal(escape(maps.dendrite, 0, 0), 0);
});

test('all ten targets retain detail from the opening through the deepest zoom', () => {
    assert.equal(Object.keys(maps).length, 10);
    for (const [name, map] of Object.entries(maps)) {
        for (let level = 0; level <= 20; level++) {
            const step = 0.02 * 2 ** -level;
            const values = new Set();
            for (let i = -8; i <= 8; i++) {
                for (let j = -8; j <= 8; j++) {
                    const value = escape(map, map[1] + i * step, map[2] + j * step);
                    assert.ok(Number.isFinite(value));
                    values.add(Math.floor(value * 4));
                }
            }
            assert.ok(values.size >= 5, name + ' level ' + level);
        }
    }
});
