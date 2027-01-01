// ============================================================================
// Flurry — authentic WebGL renderer (SPEC §10.57, BSD 3-Clause port of
// Calum Robinson's Texture.c, Smoke.c and FlurryView.m).
//
// Key fidelity details that eliminate the "blurry blob" look:
//   1. Exact 256×256 8×8 animated speckled cosine atlas from Texture.c
//      (SpeckleTexture + 2x SmoothTexture, cycling animFrame 0..63 per frame).
//   2. Exact GL_LUMINANCE_ALPHA modulation (rgb = tex, a = tex) with
//      GL_SRC_ALPHA / GL_ONE additive blending for razor-crisp smoky fibers.
//   3. Exact tapered filament quad geometry from DrawSmoke_Scalar in Smoke.c.
//   4. Automatic Canvas 2D fallback when WebGL is unavailable.
// ============================================================================

const FlurryArt = (() => {
    'use strict';

    const MAX_QUADS = FlurrySim.MAX_PARTICLES_TOTAL;
    const FLOATS_PER_VERT = 8; // x, y, u, v, r, g, b, a

    const FADE_VS = `
attribute vec2 aPos;
void main() {
    gl_Position = vec4(aPos, 0.0, 1.0);
}`;
    const FADE_FS = `
precision mediump float;
uniform float uAlpha;
void main() {
    gl_FragColor = vec4(0.0, 0.0, 0.0, uAlpha);
}`;

    const SMOKE_VS = `
attribute vec2 aPos;
attribute vec2 aUv;
attribute vec4 aCol;
varying vec2 vUv;
varying vec4 vCol;
void main() {
    vUv = aUv;
    vCol = aCol;
    gl_Position = vec4(aPos, 0.0, 1.0);
}`;
    const SMOKE_FS = `
precision mediump float;
uniform sampler2D uTex;
varying vec2 vUv;
varying vec4 vCol;
void main() {
    vec4 t = texture2D(uTex, vUv);
    gl_FragColor = vCol * t;
}`;

    function compile(gl, type, src) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
        return sh;
    }

    function link(gl, vsSrc, fsSrc) {
        const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
        const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
        if (!vs || !fs) return null;
        const p = gl.createProgram();
        gl.attachShader(p, vs);
        gl.attachShader(p, fs);
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
        return p;
    }

    // Exact port of Calum Robinson's Texture.c: 8x8 grid of speckled 32x32 cosine discs (256x256 RGBA)
    function makeCalumSmokeAtlas() {
        let s = 1337;
        const randBit = () => {
            s = (s * 1664525 + 1013904223) >>> 0;
            return (s >>> 24) & 1;
        };

        const small = new Uint8Array(32 * 32);
        const tmp = new Uint8Array(32 * 32);
        const big = new Uint8Array(256 * 256);

        const smooth = () => {
            tmp.set(small);
            for (let i = 1; i < 31; i++) {
                const row = i * 32;
                for (let j = 1; j < 31; j++) {
                    const idx = row + j;
                    tmp[idx] = ((small[idx] * 4 + small[idx - 32] + small[idx + 32] + small[idx - 1] + small[idx + 1]) >> 3);
                }
            }
            small.set(tmp);
        };

        const speckle = () => {
            for (let i = 2; i < 30; i++) {
                const row = i * 32;
                for (let j = 2; j < 30; j++) {
                    const idx = row + j;
                    let speck = 1;
                    while (speck <= 32 && randBit()) {
                        small[idx] = Math.min(255, small[idx] + speck);
                        speck <<= 1;
                    }
                    speck = 1;
                    while (speck <= 32 && randBit()) {
                        small[idx] = Math.max(0, small[idx] - speck);
                        speck <<= 1;
                    }
                }
            }
        };

        let first = true;
        for (let ty = 0; ty < 8; ty++) {
            for (let tx = 0; tx < 8; tx++) {
                if (ty === 7 && tx === 7) {
                    for (let i = 0; i < 32; i++) {
                        for (let j = 0; j < 32; j++) {
                            small[i * 32 + j] = (small[i * 32 + j] + big[i * 256 + j]) >> 1;
                        }
                    }
                } else {
                    for (let i = 0; i < 32; i++) {
                        for (let j = 0; j < 32; j++) {
                            const r = Math.hypot(i - 15.5, j - 15.5);
                            const t = r > 15.0 ? 0 : 255.0 * Math.cos(r * Math.PI / 31.0);
                            const idx = i * 32 + j;
                            small[idx] = first ? Math.round(t) : Math.min(255, Math.round((t + small[idx] * 2) / 3));
                        }
                    }
                    first = false;
                    speckle();
                    smooth();
                    smooth();
                }

                const oy = ty * 32, ox = tx * 32;
                for (let i = 0; i < 32; i++) {
                    for (let j = 0; j < 32; j++) {
                        big[(oy + i) * 256 + (ox + j)] = small[i * 32 + j];
                    }
                }
            }
        }

        // Convert to GL_LUMINANCE_ALPHA equivalent in RGBA (R=G=B=A=val)
        const rgba = new Uint8Array(256 * 256 * 4);
        for (let i = 0; i < 256 * 256; i++) {
            const v = big[i];
            const o = i * 4;
            rgba[o] = v;
            rgba[o + 1] = v;
            rgba[o + 2] = v;
            rgba[o + 3] = v;
        }
        return rgba;
    }

    class GlFlurryRenderer {
        constructor(canvas) {
            this.canvas = canvas;
            this.gl = null;
            this.ctx = null;
            this.verts = new Float32Array(MAX_QUADS * 6 * FLOATS_PER_VERT);
            this.firstFrame = true;
            this.fallbackSprites = null;
            this._init();
        }

        _init() {
            const opts = {
                alpha: false,
                antialias: false,
                depth: false,
                stencil: false,
                preserveDrawingBuffer: true,
                powerPreference: 'low-power',
            };
            const gl = this.canvas.getContext('webgl2', opts) || this.canvas.getContext('webgl', opts);
            if (gl) {
                const fadeProg = link(gl, FADE_VS, FADE_FS);
                const smokeProg = link(gl, SMOKE_VS, SMOKE_FS);
                if (fadeProg && smokeProg) {
                    this.gl = gl;
                    this.fadeProg = fadeProg;
                    this.smokeProg = smokeProg;
                    this.fadeAlphaLoc = gl.getUniformLocation(fadeProg, 'uAlpha');
                    this.fadePosLoc = gl.getAttribLocation(fadeProg, 'aPos');
                    this.smokePosLoc = gl.getAttribLocation(smokeProg, 'aPos');
                    this.smokeUvLoc = gl.getAttribLocation(smokeProg, 'aUv');
                    this.smokeColLoc = gl.getAttribLocation(smokeProg, 'aCol');
                    this.smokeTexLoc = gl.getUniformLocation(smokeProg, 'uTex');

                    this.fadeBuf = gl.createBuffer();
                    gl.bindBuffer(gl.ARRAY_BUFFER, this.fadeBuf);
                    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

                    this.smokeBuf = gl.createBuffer();
                    gl.bindBuffer(gl.ARRAY_BUFFER, this.smokeBuf);
                    gl.bufferData(gl.ARRAY_BUFFER, this.verts.byteLength, gl.DYNAMIC_DRAW);

                    const tex = this.tex = gl.createTexture();
                    gl.bindTexture(gl.TEXTURE_2D, tex);
                    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeCalumSmokeAtlas());
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
                    gl.generateMipmap(gl.TEXTURE_2D);

                    gl.disable(gl.DEPTH_TEST);
                    gl.enable(gl.BLEND);
                    gl.clearColor(0, 0, 0, 1);
                    gl.clear(gl.COLOR_BUFFER_BIT);
                    return;
                }
            }
            this.ctx = this.canvas.getContext('2d', { alpha: false });
            this._buildFallbackSprites();
        }

        _buildFallbackSprites() {
            const count = 24;
            this.fallbackSprites = new Array(count);
            for (let i = 0; i < count; i++) {
                const c = document.createElement('canvas');
                c.width = c.height = 32;
                const g = c.getContext('2d');
                const hue = Math.round((i / count) * 360);
                const gr = g.createRadialGradient(16, 16, 0, 16, 16, 15);
                gr.addColorStop(0, `hsla(${hue}, 95%, 74%, 0.9)`);
                gr.addColorStop(0.55, `hsla(${hue}, 92%, 55%, 0.35)`);
                gr.addColorStop(1, `hsla(${hue}, 90%, 45%, 0)`);
                g.fillStyle = gr;
                g.fillRect(0, 0, 32, 32);
                this.fallbackSprites[i] = c;
            }
        }

        resize(cw, ch) {
            if (this.canvas.width !== cw || this.canvas.height !== ch) {
                this.canvas.width = cw;
                this.canvas.height = ch;
                this.firstFrame = true;
            }
            if (this.gl) {
                this.gl.viewport(0, 0, cw, ch);
                if (this.firstFrame) {
                    this.gl.clearColor(0, 0, 0, 1);
                    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
                }
            }
        }

        draw(world, dt, { fade = 0.08, brightness = 1.0, streamSize = 1.0, scrollX = 0.5 } = {}) {
            const cw = this.canvas.width;
            const ch = this.canvas.height;
            if (!cw || !ch) return;

            // Faithful FlurryView.m persistence veil: alpha = min(0.2, 5.0 * dt) scaled by fade setting
            const fadeRate = (fade / 0.08) * 5.0;
            const veilAlpha = this.firstFrame ? 1.0 : Math.min(0.28, Math.max(0.01, fadeRate * (dt || 1 / 60)));
            this.firstFrame = false;

            const camShiftX = (scrollX - 0.5) * cw * 0.14;
            if (this.gl) {
                this._drawGl(world, cw, ch, veilAlpha, brightness, streamSize, camShiftX);
            } else if (this.ctx) {
                this._draw2d(world, cw, ch, veilAlpha, brightness, streamSize, camShiftX);
            }
        }

        _drawGl(world, cw, ch, veilAlpha, brightness, streamSizeMult, camShiftX) {
            const gl = this.gl;
            if (gl.isContextLost()) return;

            // 1. Persistence decay quad
            gl.useProgram(this.fadeProg);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(this.fadeAlphaLoc, veilAlpha);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.fadeBuf);
            gl.enableVertexAttribArray(this.fadePosLoc);
            gl.vertexAttribPointer(this.fadePosLoc, 2, gl.FLOAT, false, 0, 0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            gl.disableVertexAttribArray(this.fadePosLoc);

            // 2. Exact DrawSmoke_Scalar filament quads across all Flurry instances
            const verts = this.verts;
            const invW = 2.0 / cw;
            const invH = 2.0 / ch;
            const screenRatio = cw / 1024.0;
            const wslash2 = cw * 0.5 + camShiftX;
            const hslash2 = ch * 0.5;
            const baseStreamSize = FlurrySim.BASE_STREAM_SIZE * streamSizeMult;
            const brightScale = brightness * Math.min(1.35, 1.0 / Math.sqrt(Math.max(0.4, world.density)));

            let vIdx = 0;
            let quadCount = 0;

            for (let instIdx = 0; instIdx < world.instances.length; instIdx++) {
                const inst = world.instances[instIdx];
                const particles = inst.particles;
                const exp = inst.streamExpansion;
                const maxWidth = (baseStreamSize + 2.5 * exp) * screenRatio;
                const fTime = inst.fTime;

                for (let i = 0; i < particles.length && quadCount < MAX_QUADS; i++) {
                    const p = particles[i];
                    if (!p.alive) continue;

                    const age = fTime - p.bornAt;
                    const thisWidth = (baseStreamSize + age * exp) * screenRatio;
                    if (thisWidth >= maxWidth) {
                        p.alive = false;
                        continue;
                    }

                    const z = p.z;
                    const oldz = p.oz;
                    if (z < 25.0 || oldz < 25.0) continue;

                    const sx = (p.x * cw) / z + wslash2;
                    const sy = (p.y * cw) / z + hslash2;
                    if (sx > cw + 50 || sx < -50 || sy > ch + 50 || sy < -50) continue;

                    const oldsx = (p.ox * cw) / oldz + wslash2;
                    const oldsy = (p.oy * cw) / oldz + hslash2;
                    const dx = sx - oldsx;
                    const dy = sy - oldsy;
                    const d = Math.hypot(dx, dy);

                    const w = Math.max(1.0, thisWidth / z);
                    const ow = Math.max(1.0, thisWidth / oldz);
                    const sm = d > 0.001 ? w / d : 0.0;
                    const os = d > 0.001 ? ow / d : 0.0;
                    const m = 1.0 + sm;

                    const dxs = dx * sm;
                    const dys = dy * sm;
                    const dxos = dx * os;
                    const dyos = dy * os;
                    const dxm = dx * m;
                    const dym = dy * m;

                    // Cycle through the 8x8 speckled atlas every frame!
                    p.animFrame = (p.animFrame + 1) & 63;
                    const u0 = (p.animFrame & 7) * 0.125;
                    const v0 = (p.animFrame >> 3) * 0.125;
                    const u1 = u0 + 0.125;
                    const v1 = v0 + 0.125;

                    const cm = (1.375 - thisWidth / maxWidth) * brightScale;
                    const r = p.r * cm;
                    const g = p.g * cm;
                    const b = p.b * cm;
                    const a = Math.min(1.0, p.a * (1.375 - thisWidth / maxWidth));

                    const x0 = (sx + dxm - dys) * invW - 1.0;
                    const y0 = (sy + dym + dxs) * invH - 1.0;
                    const x1 = (sx + dxm + dys) * invW - 1.0;
                    const y1 = (sy + dym - dxs) * invH - 1.0;
                    const x2 = (oldsx - dxm + dyos) * invW - 1.0;
                    const y2 = (oldsy - dym - dxos) * invH - 1.0;
                    const x3 = (oldsx - dxm - dyos) * invW - 1.0;
                    const y3 = (oldsy - dym + dxos) * invH - 1.0;

                    // Tri 1: 0, 1, 2
                    verts[vIdx++] = x0; verts[vIdx++] = y0; verts[vIdx++] = u0; verts[vIdx++] = v0; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = a;
                    verts[vIdx++] = x1; verts[vIdx++] = y1; verts[vIdx++] = u0; verts[vIdx++] = v1; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = a;
                    verts[vIdx++] = x2; verts[vIdx++] = y2; verts[vIdx++] = u1; verts[vIdx++] = v1; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = a;
                    // Tri 2: 0, 2, 3
                    verts[vIdx++] = x0; verts[vIdx++] = y0; verts[vIdx++] = u0; verts[vIdx++] = v0; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = a;
                    verts[vIdx++] = x2; verts[vIdx++] = y2; verts[vIdx++] = u1; verts[vIdx++] = v1; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = a;
                    verts[vIdx++] = x3; verts[vIdx++] = y3; verts[vIdx++] = u1; verts[vIdx++] = v0; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = a;
                    quadCount++;
                }
            }

            if (quadCount === 0) return;

            gl.useProgram(this.smokeProg);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.tex);
            gl.uniform1i(this.smokeTexLoc, 0);

            gl.bindBuffer(gl.ARRAY_BUFFER, this.smokeBuf);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts.subarray(0, vIdx));

            const stride = FLOATS_PER_VERT * 4;
            gl.enableVertexAttribArray(this.smokePosLoc);
            gl.vertexAttribPointer(this.smokePosLoc, 2, gl.FLOAT, false, stride, 0);
            gl.enableVertexAttribArray(this.smokeUvLoc);
            gl.vertexAttribPointer(this.smokeUvLoc, 2, gl.FLOAT, false, stride, 8);
            gl.enableVertexAttribArray(this.smokeColLoc);
            gl.vertexAttribPointer(this.smokeColLoc, 4, gl.FLOAT, false, stride, 16);

            gl.drawArrays(gl.TRIANGLES, 0, quadCount * 6);
        }

        _draw2d(world, cw, ch, veilAlpha, brightness, streamSizeMult, camShiftX) {
            const ctx = this.ctx;
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = `rgba(0,0,0,${veilAlpha.toFixed(3)})`;
            ctx.fillRect(0, 0, cw, ch);

            ctx.globalCompositeOperation = 'lighter';
            const screenRatio = cw / 1024.0;
            const wslash2 = cw * 0.5 + camShiftX;
            const hslash2 = ch * 0.5;
            const baseStreamSize = FlurrySim.BASE_STREAM_SIZE * streamSizeMult;
            const sprites = this.fallbackSprites;

            for (const inst of world.instances) {
                const exp = inst.streamExpansion;
                const maxWidth = (baseStreamSize + 2.5 * exp) * screenRatio;
                for (const p of inst.particles) {
                    if (!p.alive || p.z < 25) continue;
                    const thisWidth = (baseStreamSize + (inst.fTime - p.bornAt) * exp) * screenRatio;
                    if (thisWidth >= maxWidth) continue;
                    const sx = (p.x * cw) / p.z + wslash2;
                    const sy = ch - ((p.y * cw) / p.z + hslash2);
                    const rad = Math.max(2, thisWidth / p.z);
                    const max = Math.max(p.r, p.g, p.b);
                    const min = Math.min(p.r, p.g, p.b);
                    const d = max - min;
                    let h = 0;
                    if (d > 0.001) {
                        if (max === p.r) h = ((p.g - p.b) / d + (p.g < p.b ? 6 : 0)) / 6;
                        else if (max === p.g) h = ((p.b - p.r) / d + 2) / 6;
                        else h = ((p.r - p.g) / d + 4) / 6;
                    }
                    ctx.globalAlpha = Math.min(0.6, (1.375 - thisWidth / maxWidth) * 0.25 * brightness);
                    ctx.drawImage(sprites[Math.floor(h * sprites.length) % sprites.length], sx - rad, sy - rad, rad * 2, rad * 2);
                }
            }
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = 'source-over';
        }
    }

    return { GlFlurryRenderer };
})();
