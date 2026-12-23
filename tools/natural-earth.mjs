// What the tools that read Natural Earth (public domain) share: where it is,
// and how World Clock's lines are simplified and stored (world-land.mjs,
// world-atlas.mjs; first-light-data.mjs takes only the source).
import { readFileSync } from 'node:fs';

// A release tag, not master, so a regeneration gives the same file.
const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson';
const TOLERANCE = 0.05;     // degrees: half the grid, so only redundant points go
export const SCALE = 10;    // tenths of a degree

// A GeoJSON file of Natural Earth's, or a copy of it at `path`.
export async function load(name, path) {
    if (path) return JSON.parse(readFileSync(path, 'utf8'));
    const url = `${BASE}/${name}`, response = await fetch(url);
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return response.json();
}

// Perpendicular distance from p to the segment a–b, in degrees on the flat map.
function distance(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length)) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

// Douglas–Peucker between two kept points: marks what else to keep.
export function simplify(points, from, to, keep) {
    let worst = 0, at = -1;
    for (let i = from + 1; i < to; i++) {
        const d = distance(points[i], points[from], points[to]);
        if (d > worst) { worst = d; at = i; }
    }
    if (worst > TOLERANCE) {
        keep[at] = true;
        simplify(points, from, at, keep);
        simplify(points, at, to, keep);
    }
}

// Points on the grid, without repeats.
export function quantize(points) {
    const q = [];
    for (const [lon, lat] of points) {
        const p = [Math.round(lon * SCALE), Math.round(lat * SCALE)], last = q[q.length - 1];
        if (!last || last[0] !== p[0] || last[1] !== p[1]) q.push(p);
    }
    return q;
}

// One flat list: the first point, then each step from the one before.
export function encode(q) {
    const out = [...q[0]];
    for (let i = 1; i < q.length; i++) out.push(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
    return `[${out.map(n => String(n + 0)).join(',')}]`;    // + 0: never "-0"
}
