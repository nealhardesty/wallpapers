// What the three landscapes in WebGL (Ice Patrol, Fresh Tracks, Wayfarer) do
// alike: open a context, compile and link, fill buffers and textures, aim the
// camera, make a shadow map and a box of falling flakes. Hand-written WebGL 1
// (it runs unchanged on a WebGL 2 context). Each one's own renderer extends it
// with its shaders and what it draws.

// The precision line every fragment shader starts with.
const GL_HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

class GlRenderer {
    // near and far: what the camera sees between, metres. slots: [attribute, slot]
    // pairs, the same in every program, so a buffer is described once.
    constructor(canvas, id, near, far, slots = []) {
        this.canvas = canvas;
        this.id = id;
        this.near = near;
        this.far = far;
        this.slots = slots;
        this.gl = null;
        this.lost = false;
        this.matVP = new Float32Array(16);
    }

    // Drawn on the CPU (a VM, a remote desktop, headless Chrome): every pixel is dear.
    static onCpu(gl) {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '');
    }

    // The canvas's context, or null when there is no WebGL to be had.
    open(antialias) {
        const options = { antialias, alpha: false, depth: true, stencil: false, preserveDrawingBuffer: true, powerPreference: 'low-power' };
        const gl = this.gl = this.canvas.getContext('webgl2', options) || this.canvas.getContext('webgl', options);
        if (gl) this.software = GlRenderer.onCpu(gl);
        return gl;
    }

    program(name, vs, fs) {
        const gl = this.gl, program = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`${this.id} ${name} shader: ${gl.getShaderInfoLog(shader)}`);
            gl.attachShader(program, shader);
        }
        for (const [key, slot] of this.slots) gl.bindAttribLocation(program, slot, key);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${this.id} ${name} program: ${gl.getProgramInfoLog(program)}`);
        const uniforms = new Map(), attributes = new Map();
        return {
            program,
            u: key => { if (!uniforms.has(key)) uniforms.set(key, gl.getUniformLocation(program, key)); return uniforms.get(key); },
            a: key => { if (!attributes.has(key)) attributes.set(key, gl.getAttribLocation(program, key)); return attributes.get(key); },
        };
    }

    buffer(target, data) {
        const gl = this.gl, buffer = gl.createBuffer();
        gl.bindBuffer(target, buffer);
        gl.bufferData(target, data, gl.STATIC_DRAW);
        return buffer;
    }

    // A tile n pixels square that repeats, from its mips (RGBA bytes).
    texture(n, mips) {
        const gl = this.gl, texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        mips.forEach((bytes, level) => gl.texImage2D(gl.TEXTURE_2D, level, gl.RGBA, n >> level, n >> level, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        return texture;
    }

    resize(width, height) {
        if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height; }
    }

    // The camera's own directions (unit vectors), and the matrix from the world about it to the screen. tanY is the
    // tangent of half the vertical field of view; lift raises the picture's middle by that share of the screen's
    // height (what the host's insets leave clear).
    aim(cam, tanY, aspect, lift = 0) {
        const { near, far } = this, sh = Math.sin(cam.heading), ch = Math.cos(cam.heading), sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch), sr = Math.sin(cam.roll || 0), cr = Math.cos(cam.roll || 0);
        const f = [sh * cp, sp, ch * cp], r0 = [ch, 0, -sh];
        const u0 = [f[1] * r0[2] - f[2] * r0[1], f[2] * r0[0] - f[0] * r0[2], f[0] * r0[1] - f[1] * r0[0]];
        const r = r0.map((v, i) => v * cr - u0[i] * sr), u = u0.map((v, i) => v * cr + r0[i] * sr);
        const sx = 1 / (tanY * aspect), sy = 1 / tanY, a = -(far + near) / (far - near), b = -2 * far * near / (far - near);
        // projection × view, column-major; view rows are r, u, -f.
        this.matVP.set([sx * r[0], sy * u[0] + lift * f[0], -a * f[0], f[0], sx * r[1], sy * u[1] + lift * f[1], -a * f[1], f[1], sx * r[2], sy * u[2] + lift * f[2], -a * f[2], f[2], 0, 0, b, 0]);
        return { f, r, u, tan: [tanY * aspect, tanY], lift };
    }

    // A square of `size` px to draw the sun's view into, in place of `old`; null for size 0, or where it can't be had.
    shadowMap(size, old) {
        const gl = this.gl;
        if (old) { gl.deleteFramebuffer(old.frame); gl.deleteTexture(old.texture); gl.deleteRenderbuffer(old.depth); }
        if (!size) return null;
        const texture = gl.createTexture(), frame = gl.createFramebuffer(), depth = gl.createRenderbuffer();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size);
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return ok ? { size, texture, frame, depth } : null;
    }

    // A box of falling snow or rain, in place of `old`. Four corners a flake (aSeed, aCorner); its rank (w) decides
    // how early it joins a snowfall.
    flakeBox(wanted, old) {
        const gl = this.gl;
        if (old) { gl.deleteBuffer(old.vertices); gl.deleteBuffer(old.indices); }
        const count = Math.min(wanted, 16000), vertices = new Float32Array(count * 4 * 6), indices = new Uint16Array(count * 6);
        const corners = [[0, -1], [0, 1], [1, 1], [1, -1]];
        for (let i = 0; i < count; i++) {
            const seed = [Math.random(), Math.random(), Math.random(), (i + 0.5) / count];
            corners.forEach((corner, c) => vertices.set([...seed, ...corner], (i * 4 + c) * 6));
            indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
        }
        return { count, vertices: this.buffer(gl.ARRAY_BUFFER, vertices), indices: this.buffer(gl.ELEMENT_ARRAY_BUFFER, indices) };
    }

    dispose() {
        this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
        this.gl = null;
    }
}
