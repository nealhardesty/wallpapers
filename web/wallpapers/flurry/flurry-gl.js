// ============================================================================
// Flurry — authentic WebGL additive ribbon renderer + Canvas 2D fallback.
//
// Matches Mac OS X Jaguar's OpenGL pipeline:
//   1. Translucent black persistence veil (smooth trail decay, never hard clear)
//   2. GL_SRC_ALPHA / GL_ONE additive blending over a single dynamic vertex
//      buffer of velocity-stretched smoke quads textured with a radial
//      (1 - r^2)^2 Gaussian-like smoke puff.
// ============================================================================

const FlurryArt = (() => {
    'use strict';

    const MAX_QUADS = FlurrySim.MAX_PARTICLES;
    // 6 vertices per quad, 8 floats per vertex: x, y, u, v, r, g, b, a
    const FLOATS_PER_VERT = 8;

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
    float m = texture2D(uTex, vUv).a;
    gl_FragColor = vec4(vCol.rgb, vCol.a * m);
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

    function makeSmokeAlphaBytes(size) {
        const bytes = new Uint8Array(size * size * 4);
        const half = (size - 1) * 0.5;
        for (let y = 0; y < size; y++) {
            const dy = (y - half) / half;
            for (let x = 0; x < size; x++) {
                const dx = (x - half) / half;
                const r2 = dx * dx + dy * dy;
                let a = 0;
                if (r2 < 1) {
                    // Authentic Calum Robinson falloff: soft radiant core + silky smoky halo
                    const d = 1 - r2;
                    a = Math.min(1, d * d * 0.85 + Math.pow(d, 5) * 0.45);
                }
                const idx = (y * size + x) * 4;
                bytes[idx] = 255;
                bytes[idx + 1] = 255;
                bytes[idx + 2] = 255;
                bytes[idx + 3] = Math.round(a * 255);
            }
        }
        return bytes;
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
                    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeSmokeAlphaBytes(64));
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

                    gl.disable(gl.DEPTH_TEST);
                    gl.enable(gl.BLEND);
                    gl.clearColor(0, 0, 0, 1);
                    gl.clear(gl.COLOR_BUFFER_BIT);
                    return;
                }
            }
            // Canvas 2D fallback (zero external dependencies)
            this.ctx = this.canvas.getContext('2d', { alpha: false });
            this._buildFallbackSprites();
        }

        _buildFallbackSprites() {
            const count = 24;
            this.fallbackSprites = new Array(count);
            for (let i = 0; i < count; i++) {
                const c = document.createElement('canvas');
                c.width = c.height = 64;
                const g = c.getContext('2d');
                const hue = Math.round((i / count) * 360);
                const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
                gr.addColorStop(0, `hsla(${hue}, 95%, 72%, 0.95)`);
                gr.addColorStop(0.35, `hsla(${hue}, 92%, 55%, 0.45)`);
                gr.addColorStop(1, `hsla(${hue}, 90%, 45%, 0)`);
                g.fillStyle = gr;
                g.fillRect(0, 0, 64, 64);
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

        clear() {
            this.firstFrame = true;
            if (this.gl) {
                this.gl.clearColor(0, 0, 0, 1);
                this.gl.clear(this.gl.COLOR_BUFFER_BIT);
            } else if (this.ctx) {
                this.ctx.globalCompositeOperation = 'source-over';
                this.ctx.fillStyle = '#000';
                this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            }
        }

        draw(world, dt, { fade = 0.11, brightness = 1.0, scrollX = 0.5 } = {}) {
            const cw = this.canvas.width;
            const ch = this.canvas.height;
            if (!cw || !ch) return;

            // Frame-rate independent persistence veil
            const stepFrames = Math.max(0.25, Math.min(4.0, (dt || 0.016) * 60));
            const veilAlpha = this.firstFrame ? 1.0 : Math.min(0.65, 1 - Math.pow(1 - Math.min(0.4, fade), stepFrames));
            this.firstFrame = false;

            const scaleRef = Math.min(cw, ch);
            const camShiftX = (scrollX - 0.5) * 0.22;

            if (this.gl) {
                this._drawGl(world, cw, ch, scaleRef, veilAlpha, brightness, camShiftX);
            } else if (this.ctx) {
                this._draw2d(world, cw, ch, scaleRef, veilAlpha, brightness, camShiftX);
            }
        }

        _drawGl(world, cw, ch, scaleRef, veilAlpha, brightness, camShiftX) {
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

            // 2. Build additive velocity-stretched ribbon quads in NDC
            const particles = world.particles;
            const verts = this.verts;
            const invW = 2 / cw;
            const invH = 2 / ch;
            const focal = scaleRef * 1.05;
            const baseRadius = scaleRef * 0.024;
            const densityGain = Math.min(1.35, 1 / Math.sqrt(Math.max(0.35, world.density)));
            const streamComp = Math.min(1.1, Math.sqrt(5 / Math.max(2, world.activeStreams)));
            const alphaScale = 0.088 * brightness * densityGain * streamComp;

            let vIdx = 0;
            let quadCount = 0;

            for (let i = 0; i < MAX_QUADS; i++) {
                const p = particles[i];
                if (!p.alive) continue;

                const z1 = 1050 + p.z;
                const z0 = 1050 + p.oz;
                if (z1 < 120 || z0 < 120) continue;

                const s1 = focal / z1;
                const s0 = focal / z0;
                const x1 = cw * (0.5 + camShiftX) + p.x * s1;
                const y1 = ch * 0.5 - p.y * s1;
                const x0 = cw * (0.5 + camShiftX) + p.ox * s0;
                const y0 = ch * 0.5 - p.oy * s0;

                const life = p.age / p.maxAge;
                const env = Math.sin(life * Math.PI);
                const alpha = Math.min(0.85, env * env * alphaScale);
                if (alpha < 0.004) continue;

                const width = baseRadius * p.size * (0.55 + life * 1.35) * (1050 / z1);
                let dx = x1 - x0;
                let dy = y1 - y0;
                let len = Math.hypot(dx, dy);
                if (len < 0.5) {
                    dx = 1; dy = 0; len = 1;
                } else {
                    dx /= len; dy /= len;
                }

                // Stretch quad smoothly along motion direction so puffs fuse into silk ribbons
                const stretch = Math.min(width * 3.4, Math.max(width, len * 1.85));
                const px = -dy * width;
                const py = dx * width;
                const tx = dx * stretch;
                const ty = dy * stretch;

                const ax = (x1 - tx - px) * invW - 1, ay = 1 - (y1 - ty - py) * invH;
                const bx = (x1 + tx - px) * invW - 1, by = 1 - (y1 + ty - py) * invH;
                const cx = (x1 + tx + px) * invW - 1, cy = 1 - (y1 + ty + py) * invH;
                const ex = (x1 - tx + px) * invW - 1, ey = 1 - (y1 - ty + py) * invH;

                const r = p.r, g = p.g, b = p.b;

                // Tri 1: a, b, c
                verts[vIdx++] = ax; verts[vIdx++] = ay; verts[vIdx++] = 0; verts[vIdx++] = 0; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = alpha;
                verts[vIdx++] = bx; verts[vIdx++] = by; verts[vIdx++] = 1; verts[vIdx++] = 0; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = alpha;
                verts[vIdx++] = cx; verts[vIdx++] = cy; verts[vIdx++] = 1; verts[vIdx++] = 1; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = alpha;
                // Tri 2: a, c, e
                verts[vIdx++] = ax; verts[vIdx++] = ay; verts[vIdx++] = 0; verts[vIdx++] = 0; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = alpha;
                verts[vIdx++] = cx; verts[vIdx++] = cy; verts[vIdx++] = 1; verts[vIdx++] = 1; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = alpha;
                verts[vIdx++] = ex; verts[vIdx++] = ey; verts[vIdx++] = 0; verts[vIdx++] = 1; verts[vIdx++] = r; verts[vIdx++] = g; verts[vIdx++] = b; verts[vIdx++] = alpha;
                quadCount++;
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

        _draw2d(world, cw, ch, scaleRef, veilAlpha, brightness, camShiftX) {
            const ctx = this.ctx;
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = `rgba(0,0,0,${veilAlpha.toFixed(3)})`;
            ctx.fillRect(0, 0, cw, ch);

            ctx.globalCompositeOperation = 'lighter';
            const particles = world.particles;
            const focal = scaleRef * 1.15;
            const baseRadius = scaleRef * 0.04;
            const sprites = this.fallbackSprites;
            const alphaScale = 0.24 * brightness;

            for (let i = 0; i < MAX_QUADS; i++) {
                const p = particles[i];
                if (!p.alive) continue;
                const z1 = 1050 + p.z;
                if (z1 < 120) continue;
                const s1 = focal / z1;
                const x1 = cw * (0.5 + camShiftX) + p.x * s1;
                const y1 = ch * 0.5 - p.y * s1;
                const life = p.age / p.maxAge;
                const env = Math.sin(life * Math.PI);
                const alpha = Math.min(0.85, env * env * alphaScale);
                if (alpha < 0.006) continue;
                const rad = baseRadius * p.size * (0.55 + life * 1.35) * (1050 / z1);

                // Quantize particle RGB to nearest hue sprite
                const max = Math.max(p.r, p.g, p.b);
                const min = Math.min(p.r, p.g, p.b);
                const d = max - min;
                let h = 0;
                if (d > 0.001) {
                    if (max === p.r) h = ((p.g - p.b) / d + (p.g < p.b ? 6 : 0)) / 6;
                    else if (max === p.g) h = ((p.b - p.r) / d + 2) / 6;
                    else h = ((p.r - p.g) / d + 4) / 6;
                }
                const spr = sprites[Math.floor(h * sprites.length) % sprites.length];
                ctx.globalAlpha = alpha;
                ctx.drawImage(spr, x1 - rad, y1 - rad, rad * 2, rad * 2);
            }
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = 'source-over';
        }
    }

    return { GlFlurryRenderer };
})();
