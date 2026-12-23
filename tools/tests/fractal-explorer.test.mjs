import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../web/wallpapers/fractal-explorer/fractal-math.js', import.meta.url), 'utf8');
const FractalMath = vm.runInNewContext(source + '; FractalMath');
const { maps, escape } = FractalMath;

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
            const step = FractalMath.span(name) / 42 * 2 ** -level;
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

test('the next spiral already exists at the centre, even after thousands of doublings', () => {
    const palette = new Uint8ClampedArray(4096);
    for (let i = 0; i < 1024; i++) palette[i * 4] = i % 256;
    const { render } = vm.runInNewContext(source + '; FractalMath', {
        ImageData: class { constructor(data) { this.data = data; } },
    });
    function tile(level, size) {
        const work = render({ id: 'mandelbrot', level, depth: 6, size, palette, bands: 18 });
        let row;
        do { row = work.next(); } while (!row.done);
        return row.value.data;
    }
    for (const level of [5, 6005]) {
        const parent = tile(level, 128), child = tile(level + 1, 64);
        assert.ok(new Set(child).size > 32);
        for (let y = 0; y < 64; y++) {
            const start = ((y + 32) * 128 + 32) * 4;
            assert.deepEqual(parent.slice(start, start + 256), child.slice(y * 256, (y + 1) * 256));
        }
    }
});
