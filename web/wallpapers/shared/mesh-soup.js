// What Fresh Tracks and Wayfarer build their shapes with: a growing list of
// triangles, and a stack of matrices to hang a figure's parts on. Pure: typed
// arrays only, so the unit tests can build with it in Node.

// A vertex is 24 bytes: position (3 floats), normal and occlusion (4 signed
// bytes), colour (4 bytes) and four more the shaders read; `slots` says which
// of a stamp's tints recolours it. What writes a vertex, v(x, y, z, nx, ny, nz,
// occlusion), and the shapes are each wallpaper's own.
class MeshSoup {
    constructor(cap) {
        this.cap = cap;
        this.n = 0;
        this.buf = new ArrayBuffer(cap * 24);
        this.F = new Float32Array(this.buf);
        this.B = new Uint8Array(this.buf);
        this.slots = new Uint8Array(cap);
        this.col = [255, 255, 255];
        this.slot = 0;
        this.e = [0, 0, 0, 0];
        this.m = null;
    }

    need(k) {
        if (this.n + k <= this.cap) return;
        while (this.n + k > this.cap) this.cap *= 2;
        const B = this.B, S = this.slots;
        this.buf = new ArrayBuffer(this.cap * 24);
        this.F = new Float32Array(this.buf);
        this.B = new Uint8Array(this.buf);
        this.B.set(B.subarray(0, this.n * 24));
        this.slots = new Uint8Array(this.cap);
        this.slots.set(S.subarray(0, this.n));
    }

    clear() { this.n = 0; return this; }
    // Shapes added from here on go through this 3×4 matrix (null: none).
    at(m) { this.m = m; return this; }

    // Flat faces. Points are [x, y, z]; give the normal, or it is worked out (facing up).
    tri(a, b, c, n = null, ao = [1, 1, 1]) {
        if (!n) {
            const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
            n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
            const l = (Math.hypot(n[0], n[1], n[2]) || 1) * (n[1] < -0.01 ? -1 : 1);     // whichever way it was wound, it faces up
            n = [n[0] / l, n[1] / l, n[2] / l];
        }
        this.v(a[0], a[1], a[2], n[0], n[1], n[2], ao[0]);
        this.v(b[0], b[1], b[2], n[0], n[1], n[2], ao[1]);
        this.v(c[0], c[1], c[2], n[0], n[1], n[2], ao[2]);
        return this;
    }
    quad(a, b, c, d, n = null, ao = [1, 1, 1, 1]) {
        this.tri(a, b, c, n, [ao[0], ao[1], ao[2]]);
        this.tri(a, c, d, n, [ao[0], ao[2], ao[3]]);
        return this;
    }
}

// A stack of 3×4 matrices, changed in place: no garbage while it animates.
class MatrixStack {
    constructor() { this.items = Array.from({ length: 12 }, () => new Float64Array(12)); this.depth = 0; this.top = this.items[0]; this.reset(0, 0, 0, 0, 1); }
    reset(x, y, z, yaw = 0, s = 1) {
        const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s;
        this.depth = 0;
        this.top = this.items[0];
        this.top.set([c, 0, n, x, 0, s, 0, y, -n, 0, c, z]);
        return this;
    }
    push() { const next = this.items[++this.depth]; next.set(this.top); this.top = next; return this; }
    pop() { this.top = this.items[--this.depth]; return this; }
    move(x, y, z) { const m = this.top; m[3] += m[0] * x + m[1] * y + m[2] * z; m[7] += m[4] * x + m[5] * y + m[6] * z; m[11] += m[8] * x + m[9] * y + m[10] * z; return this; }
    // Turn about one of its own axes: a and b are the two columns that mix.
    spin(a, b, angle) {
        const m = this.top, c = Math.cos(angle), s = Math.sin(angle);
        for (let r = 0; r < 12; r += 4) { const p = m[r + a], q = m[r + b]; m[r + a] = p * c + q * s; m[r + b] = q * c - p * s; }
        return this;
    }
    rx(angle) { return this.spin(1, 2, angle); }     // nods: +y towards +z
    ry(angle) { return this.spin(2, 0, angle); }     // turns: +z towards +x
    rz(angle) { return this.spin(0, 1, angle); }     // tips: +x towards +y
    size(x, y = x, z = x) { const m = this.top; for (let r = 0; r < 12; r += 4) { m[r] *= x; m[r + 1] *= y; m[r + 2] *= z; } return this; }
}
