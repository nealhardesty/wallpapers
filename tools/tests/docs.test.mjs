// The documents hold together: every § leads to one heading, every link and
// `make` target exists, and every chapter is in SPEC.md's index.
// Run: node --test tools/tests/docs.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter(f => /(\.(m?js|md|html|css|swift|cs|csproj|kt|kts|xml|yml|sh|iss|py)|Makefile|Dockerfile)$/.test(f) && existsSync(join(ROOT, f)));
const read = file => readFileSync(join(ROOT, file), 'utf8');
const docs = files.filter(f => f.endsWith('.md'));
const spec = docs.filter(f => f === 'SPEC.md' || f.startsWith('docs/spec/'));
const prose = text => text.replace(/^```[\s\S]*?^```/gm, '');

const headings = new Map();
for (const file of spec) {
    for (const [, number] of prose(read(file)).matchAll(/^#{2,5} (\d+(?:\.\d+)*)\.? /gm)) headings.set(number, [...(headings.get(number) || []), file]);
}

test('every § number is one heading, and every § cited exists', () => {
    assert.deepEqual([...headings].filter(([, where]) => where.length > 1), []);
    const broken = files.flatMap(file => [...read(file).matchAll(/§([1-9]\d*(?:\.\d+)*)/g)].filter(([, n]) => !headings.has(n)).map(([cite]) => `${file}: ${cite}`));
    assert.deepEqual(broken, []);
});

test('every link between documents leads to a file', () => {
    const broken = docs.flatMap(file => [...prose(read(file)).matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g)]
        .filter(([, to]) => !existsSync(join(ROOT, dirname(file), to))).map(([, to]) => `${file}: ${to}`));
    assert.deepEqual(broken, []);
});

test('every chapter is in the index in SPEC.md', () => {
    const index = read('SPEC.md');
    assert.deepEqual(spec.filter(f => f !== 'SPEC.md' && !index.includes(`](${f})`)), []);
});

test('every make target the documents name exists', () => {
    const targets = new Set([...read('Makefile').matchAll(/^([a-z][\w-]*):/gm)].map(m => m[1]));
    const broken = docs.flatMap(file => [...read(file).matchAll(/`make ([a-z][\w-]*)/g)].filter(([, t]) => !targets.has(t)).map(([, t]) => `${file}: make ${t}`));
    assert.deepEqual(broken, []);
});
