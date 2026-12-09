// Aurora Cabin (SPEC §10.53.2): the aurora, drawn every frame in WebGL.
// Each curtain is a ribbon: a strip of columns whose places the manager
// works out from CabinLogic.curtainAt (folds, festoons, the hem, how bright
// and how tall), three rows a column (the glow under the hem, the hem, the
// top). The fragment shader adds the fine rays per pixel, the same two
// sliding noise sets as CabinLogic.rays, the colour from auroraProfile
// (a small texture) and the faint glow under the hem; curtains add.
// Hand-written WebGL 1, no extensions. Where there is no WebGL, or the
// context is lost, the manager draws the same ribbons in 2D.

const CabinAurora = (() => {
    const VS = `
attribute vec2 aPos;
attribute vec4 aD;          // along the curtain (f), height over the hem (in talls), brightness, reach (in talls)
uniform vec2 uSize;
varying vec4 vD;
void main() {
    vD = aD;
    vec2 p = aPos / uSize * 2.0 - 1.0;
    gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
}`;
    const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec4 vD;
uniform sampler2D uProfile;
uniform vec4 uPhase;        // the two ray sets' offsets along it and their slow morphs (each kept under 289)
uniform vec4 uK;            // rays across the display, the profile's row, the under-glow's fall-off, its strength
// A hash with no sine (it holds up at any precision), periodic in 289 so the offsets can wrap.
float hash(vec2 p) {
    p = mod(p, 289.0);
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
    float s = vD.x * uK.x;
    float a = noise(vec2(s - uPhase.x, uPhase.z)), b = noise(vec2(s * 2.37 + uPhase.y + 31.0, uPhase.w));
    float ray = smoothstep(0.25, 0.95, 0.6 * a + 0.4 * b);
    // The hem ruffles a little with the rays (it is sharp, but not ruled).
    float hv = vD.y - (a - 0.5) * 0.02;
    vec3 col;
    if (hv < 0.0) {
        col = vec3(0.478, 0.871, 0.557) * uK.w * exp(hv * uK.z);
    } else {
        float reach = vD.w * (0.55 + 0.45 * ray);
        vec4 p = texture2D(uProfile, vec2(hv / max(reach, 0.05), uK.y));
        col = p.rgb * p.a * (0.6 + 0.75 * ray);
    }
    col *= vD.z;
    gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
}`;

    // The profile texture: auroraProfile as rows, teal 0, 0.5, 1 × an ordinary night and a strong one.
    function profileCanvas() {
        const c = document.createElement('canvas'); c.width = 256; c.height = 8;
        const g = c.getContext('2d');
        [0, 0.5, 1].forEach((teal, k) => [0.6, 1.4].forEach((act, j) => {
            const gr = g.createLinearGradient(0, 0, 256, 0);
            for (const [v, col, a] of CabinLogic.auroraProfile(teal, act)) gr.addColorStop(v, `rgba(${col.map(Math.round).join(',')},${CabinLogic.clamp(a, 0, 1)})`);
            g.fillStyle = gr; g.fillRect(0, k * 2 + j, 256, 1);
        }));
        return c;
    }

    class Renderer {
        constructor() {
            this.canvas = document.createElement('canvas');
            this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; });
            this.canvas.addEventListener('webglcontextrestored', () => this.setup());
            this.setup();
        }
        setup() {
            this.ok = false;
            const gl = this.gl = this.canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
            if (!gl) return;
            const info = gl.getExtension('WEBGL_debug_renderer_info');
            this.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '');
            const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
            const p = this.prog = gl.createProgram();
            gl.attachShader(p, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FS));
            gl.linkProgram(p);
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
            this.loc = { pos: gl.getAttribLocation(p, 'aPos'), d: gl.getAttribLocation(p, 'aD') };
            for (const u of ['uSize', 'uProfile', 'uPhase', 'uK']) this.loc[u] = gl.getUniformLocation(p, u);
            this.vbo = gl.createBuffer(); this.ibo = gl.createBuffer(); this.cols = 0;
            this.tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, this.tex);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, profileCanvas());
            for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
            this.ok = !gl.isContextLost();
        }
        // Two quads a column (the under-glow, the sheet), for n + 1 columns.
        indices(n) {
            const gl = this.gl, idx = new Uint16Array(n * 12);
            for (let i = 0, k = 0; i < n; i++) for (let r = 0; r < 2; r++) {
                const a = i * 3 + r, b = a + 3;
                idx.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6;
            }
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
            this.cols = n;
            this.verts = new Float32Array((n + 1) * 3 * 6);
        }
        // ribbons: [{ cols: { x, yb, yt, yp, b, reach, f } (typed arrays of n + 1), pad, phase: [4], k: [4] }].
        render(w, h, n, ribbons) {
            const gl = this.gl;
            if (!this.ok || gl.isContextLost()) return false;
            if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
            if (this.cols !== n) this.indices(n);
            gl.viewport(0, 0, w, h);
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(this.prog);
            gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
            gl.uniform2f(this.loc.uSize, w, h);
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(this.loc.uProfile, 0);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
            gl.enableVertexAttribArray(this.loc.pos); gl.enableVertexAttribArray(this.loc.d);
            const v = this.verts;
            for (const r of ribbons) {
                const c = r.cols;
                for (let i = 0, o = 0; i <= n; i++) {
                    const x = c.x[i], kx = (x / w - 0.5) * 0.2, yb = c.yb[i], yt = c.yt[i], yp = c.yp[i], f = c.f[i], b = c.b[i], reach = c.reach[i];
                    v[o++] = x + kx * (yp - yb); v[o++] = yp; v[o++] = f; v[o++] = -r.pad; v[o++] = b; v[o++] = reach;
                    v[o++] = x; v[o++] = yb; v[o++] = f; v[o++] = 0; v[o++] = b; v[o++] = reach;
                    v[o++] = x + kx * (yt - yb); v[o++] = yt; v[o++] = f; v[o++] = r.top; v[o++] = b; v[o++] = reach;
                }
                gl.bufferData(gl.ARRAY_BUFFER, v, gl.STREAM_DRAW);
                gl.vertexAttribPointer(this.loc.pos, 2, gl.FLOAT, false, 24, 0);
                gl.vertexAttribPointer(this.loc.d, 4, gl.FLOAT, false, 24, 8);
                gl.uniform4fv(this.loc.uPhase, r.phase);
                gl.uniform4fv(this.loc.uK, r.k);
                gl.drawElements(gl.TRIANGLES, n * 12, gl.UNSIGNED_SHORT, 0);
            }
            return true;
        }
        destroy() { this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.ok = false; }
    }

    return { Renderer, profileCanvas };
})();
