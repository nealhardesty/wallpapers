// Ice Patrol's world, with no DOM and no WebGL, so tools/tests/ice-patrol.test.mjs
// can run it in Node (SPEC §10.34):
//
//   bake      two tileable noise fields: smooth drifts and ridged mountains
//   terrain   the endless snowfield built from them: height(x, z) in metres.
//             The renderer's shaders evaluate the same formula from the same
//             fields (as textures), so what the pilot avoids is what is drawn.
//   flight    the autopilot: follows the low ground, climbs over what it must
//   sky       where the sun and the two moons are, and the light they give
//   weather   snow that comes and goes
//   bob       what the air does to the craft: a float in still air, buffets in wind
//   scan      one cell of the scope's terrain map: height, relief, contour
//   greebles  the cockpit's small life: switches thrown, lamps that blink

const IceLogic = (() => {
    const { clamp, smooth, mix, mix3, lattice, perlin, addOctave, normalise, slopes, pack, sample, light } = Snowfield;
    const RAD = Math.PI / 180;

    // ---- Noise ------------------------------------------------------------
    // The two fields, n × n (a power of two), each 0 to 1 and tileable:
    //   a  soft fractal noise: the biome map, hills, rolls and drifts
    //   b  ridged and domain-warped: mountain chains with broad valleys
    function bake(random, n = 512) {
        const a = new Float32Array(n * n), b = new Float32Array(n * n);
        let amp = 1;
        for (const cells of [2, 4, 8, 16, 32, 64]) {
            addOctave(a, n, lattice(cells, random), amp);
            amp *= 0.5;
        }
        const wu = new Float32Array(n * n), wv = new Float32Array(n * n);
        addOctave(wu, n, lattice(4, random), 0.045);
        addOctave(wv, n, lattice(4, random), 0.045);
        const ridged = [3, 6, 12, 24, 48].map(cells => lattice(cells, random));
        for (let y = 0; y < n; y++) {
            for (let x = 0; x < n; x++) {
                const i = y * n + x, u = x / n + wu[i], v = y / n + wv[i];
                let ridge = 0, weight = 1;
                amp = 1;
                for (let o = 0; o < ridged.length; o++) {
                    const l = ridged[o];
                    let r = 1 - Math.abs(perlin(l, u * l.cells, v * l.cells)) * 1.7;
                    r = r < 0 ? 0 : r * r * weight;
                    weight = r * 1.8 > 1 ? 1 : r * 1.8;
                    ridge += r * amp;
                    amp *= 0.5;
                }
                b[i] = ridge;
            }
        }
        normalise(a);
        normalise(b);
        return { n, a, b };
    }

    // ---- Terrain ------------------------------------------------------------
    // Six looks at the two fields, each at its own scale and turned its own
    // way, so the tiles never line up. Sizes are metres per tile.
    const LAYERS = [
        { field: 'a', size: 26000, turn: 0.0 },    // 0  biome: plain, hills or mountains
        { field: 'b', size: 9000, turn: 0.6 },     // 1  mountain chains
        { field: 'a', size: 3300, turn: 1.9 },     // 2  hills
        { field: 'a', size: 610, turn: 2.7 },      // 3  rolls
        { field: 'a', size: 97, turn: 0.9 },       // 4  drifts
        { field: 'b', size: 2300, turn: 2.2 },     // 5  gullies and spurs on the mountains
    ].map(l => ({ ...l, cos: Math.cos(l.turn), sin: Math.sin(l.turn) }));
    const SHAPE = { mountain: 1150, gully: 190, cut: 0.34, hill: 320, roll: 46, drift: 2.2, m0: 0.47, m1: 0.72, k0: 0.30, k1: 0.62 };

    // Where layer `l` reads its tile at world (x, z), in tile widths.
    const uvOf = (l, x, z) => [(x * l.cos + z * l.sin) / l.size, (-x * l.sin + z * l.cos) / l.size];

    function terrain(baked) {
        const { n } = baked;
        const at = (i, x, z) => {
            const l = LAYERS[i];
            return sample(baked[l.field], n, (x * l.cos + z * l.sin) / l.size, (-x * l.sin + z * l.cos) / l.size);
        };
        // How mountainous it is here, 0 (open plain) to 1.
        const mountains = (x, z) => smooth(SHAPE.m0, SHAPE.m1, at(0, x, z));
        function height(x, z) {
            const a0 = at(0, x, z);
            const m = smooth(SHAPE.m0, SHAPE.m1, a0), k = 0.3 + 0.7 * smooth(SHAPE.k0, SHAPE.k1, a0);
            return m * (SHAPE.mountain * at(1, x, z) + SHAPE.gully * (at(5, x, z) - SHAPE.cut)) + SHAPE.hill * k * (at(2, x, z) - 0.5)
                + SHAPE.roll * (at(3, x, z) - 0.5) + SHAPE.drift * (at(4, x, z) - 0.5);
        }
        return { height, mountains };
    }

    // ---- Flight ---------------------------------------------------------------
    // The autopilot. x east, z north, y up, in metres; heading in radians
    // clockwise from north; roll positive to the right; pitch positive up.
    const FLIGHT = {
        feel: [-0.95, -0.5, 0, 0.5, 0.95],   // where it looks for low ground, radians off the nose
        reach: [260, 620, 1150],             // and how far, metres (weights below)
        weight: [0.45, 0.33, 0.22],
        ahead: [0, 30, 70, 120, 190, 280, 400],   // the profile it climbs for, metres at 80 m/s
        maxTurn: 0.2,                        // radians a second
        maxBank: 0.62,
        grade: 0.12,                         // a rise it takes in its stride, metres per metre
    };

    function flightStart(ground, clearance, seed = 0) {
        return { x: 0, z: 0, y: ground(0, 0) + clearance, heading: seed * 6.283, turn: 0, climb: 0, roll: 0, pitch: 0, t: seed * 1000, distance: 0, agl: clearance, pull: 0, target: 0 };
    }

    // One step of at most 1/60 s; flightAdvance splits a frame into them.
    // `pilot` (pilotStart, below) is a hand on the stick: it turns, and
    // raises or lowers the height being held. The height-keeping stays the
    // autopilot's throughout, so nothing the hand does can reach the ground.
    function flightStep(s, dt, ground, speed, clearance, lure, pilot) {
        const here = ground(s.x, s.z), hold = pilot ? pilot.hold : 0;
        if (pilot) clearance += pilot.lift;
        // Steering: a slow wander, bent away from whatever stands higher
        // than it could comfortably climb to. Open country costs nothing, so
        // the wander leads; in the mountains the passes win. `lure` (0 to 1
        // at a place) is scenery worth a detour: by turns the pilot makes
        // for the mountains and keeps clear of them, out over the plain.
        const wander = 0.55 * Math.sin(s.t / 41) + 0.35 * Math.sin(s.t / 17.3 + 1.7) + 0.2 * Math.sin(s.t / 7.1 + 4);
        const level = s.y - clearance, appetite = lure ? clamp(0.4 + 0.9 * Math.sin(s.t / 130), -0.6, 1) : 0;
        let best = Infinity;
        const costs = FLIGHT.feel.map(az => {
            const sin = Math.sin(s.heading + az), cos = Math.cos(s.heading + az);
            let cost = 70 * Math.abs(az - wander);
            if (appetite) cost -= 60 * appetite * (lure(s.x + sin * 2200, s.z + cos * 2200) + lure(s.x + sin * 4500, s.z + cos * 4500));
            for (let i = 0; i < FLIGHT.reach.length; i++) {
                const d = FLIGHT.reach[i];
                cost += FLIGHT.weight[i] * Math.max(0, ground(s.x + sin * d, s.z + cos * d) - level - FLIGHT.grade * d);
            }
            best = Math.min(best, cost);
            return cost;
        });
        let sum = 0, want = 0;
        costs.forEach((cost, i) => {
            const w = Math.exp(-(cost - best) / 28);
            sum += w;
            want += w * FLIGHT.feel[i];
        });
        let turnTarget = clamp(want / sum * 0.38, -FLIGHT.maxTurn, FLIGHT.maxTurn);
        if (hold > 0) {
            // The hand steers, until the ground ahead wants more climb than
            // there is: then the autopilot turns for lower ground instead.
            const danger = clamp(((s.target - s.y) / (speed * 0.55) - 0.6) / 0.9, 0, 1);
            turnTarget = mix(turnTarget, mix(pilot.turn * PILOT.turn, turnTarget, danger), hold);
        }
        s.turn += (turnTarget - s.turn) * (1 - Math.exp(-dt / mix(1.3, 0.35, hold)));
        s.heading += s.turn * dt;

        // Height: clear the ground it is about to cross; nearer counts in
        // full, further only for what it couldn't climb in time.
        const sin = Math.sin(s.heading), cos = Math.cos(s.heading), k = speed / 80;
        let target = here + clearance;
        for (const d of FLIGHT.ahead) {
            const far = d * k;
            target = Math.max(target, ground(s.x + sin * far, s.z + cos * far) + clearance - 0.42 * Math.max(0, far - 130 * k));
        }
        const climbTarget = clamp((target - s.y) / (target > s.y ? 0.55 : 2.0), -speed * 0.42, speed * 0.55);
        s.climb += (climbTarget - s.climb) * (1 - Math.exp(-dt / 0.3));
        s.y += s.climb * dt;
        const floor = here + Math.max(4, clearance * 0.3);
        if (s.y < floor) { s.y = floor; s.climb = Math.max(s.climb, 0); }

        s.x += sin * speed * dt;
        s.z += cos * speed * dt;
        s.distance += speed * dt;
        s.t += dt;
        s.roll += (clamp(s.turn * 3.1, -1, 1) * mix(FLIGHT.maxBank, PILOT.bank, hold) - s.roll) * (1 - Math.exp(-dt / 0.45));
        s.pitch += (Math.atan2(s.climb, speed) - s.pitch) * (1 - Math.exp(-dt / 0.35));
        s.agl = s.y - here;
        s.target = target;
        s.pull = clamp((target - s.y) / clearance, 0, 1);   // how hard it is pulling up, for the caution lamp
        return s;
    }

    // A frame of dtMs (clamped at 100 ms): the same ground covered at any frame rate.
    function flightAdvance(s, dtMs, ground, speed, clearance, lure, pilot) {
        let left = clamp(dtMs, 0, 100) / 1000;
        while (left > 1e-9) {
            const dt = Math.min(left, 1 / 60);
            flightStep(s, dt, ground, speed, clearance, lure, pilot);
            left -= dt;
        }
        return s;
    }

    // ---- A hand on the stick ------------------------------------------------------
    // Manual control over the autopilot. `input` is { turn, climb, throttle },
    // each -1 to 1, while a key or a finger is down, and null when hands are
    // off. Five seconds of that and the autopilot has it back: the heading
    // eases into its own wander, the height sinks to the setting, and the
    // throttle returns to cruise.
    const PILOT = {
        handBack: 5,          // seconds hands-off before the autopilot takes over
        turn: 0.42,           // radians a second at full stick
        bank: 0.85,           // radians, against the autopilot's gentler FLIGHT.maxBank
        lift: 55,             // metres a second the held height moves
        low: 8, high: 420,    // the heights it can be flown between, metres above the snow
        slow: 0.45, fast: 2.2,   // × the Speed setting
    };

    function pilotStart() {
        return { turn: 0, climb: 0, lift: 0, throttle: 1, hold: 0, idle: Infinity, active: false };
    }

    function pilotStep(p, dt, input, clearance) {
        p.idle = input ? 0 : p.idle + dt;
        p.active = p.idle < PILOT.handBack;
        const ease = 1 - Math.exp(-dt / 0.2);
        p.turn += (clamp(input ? input.turn : 0, -1, 1) - p.turn) * ease;
        p.climb += (clamp(input ? input.climb : 0, -1, 1) - p.climb) * ease;
        p.hold += ((p.active ? 1 : 0) - p.hold) * (1 - Math.exp(-dt / (p.active ? 0.25 : 1.6)));
        if (p.hold < 1e-4) p.hold = 0;
        if (p.active) {
            p.lift = clamp(p.lift + p.climb * PILOT.lift * dt, Math.min(0, PILOT.low - clearance), Math.max(0, PILOT.high - clearance));
            p.throttle = clamp(p.throttle * Math.exp(clamp(input ? input.throttle : 0, -1, 1) * 0.6 * dt), PILOT.slow, PILOT.fast);
        } else {
            p.lift *= Math.exp(-dt / 4);
            p.throttle += (1 - p.throttle) * (1 - Math.exp(-dt / 3));
        }
        return p;
    }

    // ---- Sky ------------------------------------------------------------------
    // A low polar sun: it never climbs past 34°, so the shadows stay long.
    // `day` is the fraction of a day since midnight. Directions are unit
    // vectors [east, up, north].
    const SUN_MAX = 34;
    const dirOf = (el, az) => [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];

    function bodies(day) {
        const phase = 2 * Math.PI * (day - 0.25);
        const sunEl = SUN_MAX * Math.sin(phase), sunAz = 2 * Math.PI * day + Math.PI;
        // The big moon rides opposite the sun, wandering a little; the small
        // one laps the sky every nine hours on a tilted path.
        const big = 2 * Math.PI * (day + 0.5 + 0.07 * Math.sin(day * 0.9));
        const small = 2 * Math.PI * day / 0.37;
        return {
            sunEl,
            sun: dirOf(sunEl * RAD, sunAz),
            moons: [
                dirOf(40 * RAD * Math.sin(big - Math.PI / 2) + 6 * RAD, big + Math.PI + 0.5),
                dirOf(52 * RAD * Math.sin(small) - 4 * RAD, small * 0.83 + 2.1),
            ],
        };
    }

    // ---- Weather ----------------------------------------------------------------
    // level 0 is clear air, 1 a whiteout. In 'auto' fronts come and go;
    // `often` scales how much of the time it snows.
    const WEATHER = { clear: 0, flurries: 0.3, snow: 0.62, blizzard: 1 };

    function weatherStart(mode, random) {
        const fixed = WEATHER[mode];
        return { level: fixed ?? 0, target: fixed ?? 0, timer: fixed === undefined ? 25 + random() * 60 : 0 };
    }

    function weatherStep(w, dt, mode, random, often = 1) {
        if (mode in WEATHER) w.target = WEATHER[mode];
        else {
            w.timer -= dt;
            if (w.timer <= 0) {
                if (w.target > 0) {
                    w.target = 0;
                    w.timer = (90 + random() * 170) / Math.max(0.25, often);
                } else {
                    const roll = random();
                    w.target = roll < 0.4 ? 0.22 + random() * 0.18 : roll < 0.8 ? 0.5 + random() * 0.2 : 0.85 + random() * 0.15;
                    w.timer = (70 + random() * 110) * Math.max(0.5, Math.sqrt(often));
                }
            }
        }
        // A front rolls in over half a minute; a weather picked in the panel arrives sooner.
        w.level += (w.target - w.level) * (1 - Math.exp(-dt / (mode in WEATHER ? 5 : 16)));
        return w;
    }

    // What a snow level does to the air: how far you can see (metres to
    // lose 63% of the contrast), cloud cover, how many flakes.
    function air(level) {
        return {
            visibility: 26000 * Math.pow(420 / 26000, smooth(0, 1, level) * 0.5 + level * 0.5),
            overcast: smooth(0.02, 0.4, level),
            flakes: clamp(level * 1.15, 0, 1),
        };
    }

    // ---- Rough air ---------------------------------------------------------------
    // What the air does to the craft at `t` seconds: `pitch` and `roll` for
    // the view (radians), `x` and `y` for the airframe about the pilot's
    // head (px). Still air is a slow float you would have to look for; wind
    // (0 calm to 1 a blizzard) buffets, in gusts. All of it scales with
    // `turbulence` (the setting): at 0 the flight is dead level. A function
    // of the time alone, so it is the same ride at any frame rate.
    function bob(t, wind, turbulence, out = {}) {
        const k = turbulence, w = clamp(wind, 0, 1) * (0.78 + 0.22 * Math.sin(t / 6.3));
        out.pitch = k * (0.0007 * Math.sin(t * 0.71) + 0.0004 * Math.sin(t * 0.33 + 1)
            + w * (0.014 * Math.sin(t * 7.3) * Math.sin(t * 1.9) + 0.004 * Math.sin(t * 3.1 + 0.5)));
        out.roll = k * (0.0006 * Math.sin(t * 0.53 + 2) + w * 0.015 * Math.sin(t * 5.1 + 1) * Math.sin(t * 1.3));
        out.x = k * (0.1 * Math.sin(t * 0.47 + 4) + w * 2.6 * Math.sin(t * 6.1) * Math.sin(t * 1.7));
        out.y = k * (0.16 * Math.sin(t * 0.71 + 0.6) + w * (2.6 * Math.sin(t * 7.7 + 2) * Math.sin(t * 2.3) + 1.2 * Math.sin(t * 2.9)));
        return out;
    }

    // ---- The terrain scan -----------------------------------------------------------
    // One cell of the scope's map, `cell` metres across with its corner at
    // (x, z): out[0] its height, out[1] its relief (0 to 1, lit from the
    // north-west as a map is, 0.42 on the flat), out[2] 1 where a contour
    // line (every `interval` metres) crosses it.
    function scanCell(ground, x, z, cell, interval, out) {
        const h = ground(x, z), east = ground(x + cell, z), north = ground(x, z + cell);
        const band = Math.floor(h / interval);
        out[0] = h;
        out[1] = clamp(0.42 + 0.9 * ((east - h) - (north - h)) / cell, 0, 1);
        out[2] = Math.floor(east / interval) !== band || Math.floor(north / interval) !== band ? 1 : 0;
        return out;
    }

    // ---- The cockpit's small life ----------------------------------------------------
    // Switches, lamps and needles that drive nothing, but keep house as a
    // crew would. Everything is a function of the time, a seed and the
    // flight's state, so it needs no memory and no clock of its own.
    //   switches  the first GREEBLE.wired.length follow the craft (the names
    //             in `wired`); the rest are thrown now and then, each on its
    //             own long period (one somewhere every twenty seconds or so)
    //   lamps     each steady, dark, blinking slowly or flickering like data
    //   load      the engine's, 0 to 1: throttle, climb and a little wander
    //   creep     three levels that drift over minutes (the first is the
    //             cells' heat, and rises with the load)
    //   warn      rough air or a steep bank; `blink` is its lamp's phase
    // `calm` (Low tier, reduced motion): lamps hold, needles don't wander,
    // and a switch is thrown eight times less often.
    const GREEBLE = { wired: ['auto', 'lamps', 'deice', 'panel', 'heat', 'boost'], switches: 17, lamps: 12, period: 110, calm: 8, storm: 0.8, bank: 0.5 };
    const hash = (seed, i, k) => { const s = Math.sin(seed * 12.9898 + i * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

    function greebles(t, seed, state = {}, out = {}) {
        const { throttle = 1, climb = 0, pull = 0, level = 0, night = 0, manual = false, roll = 0, lamps = 0, calm = false } = state;
        const sw = out.switches || (out.switches = new Uint8Array(GREEBLE.switches)), lm = out.lamps || (out.lamps = new Uint8Array(GREEBLE.lamps));
        const wired = [!manual, lamps > 0.3, level > 0.5, night > 0.5, level > 0.15 || night > 0.5, throttle > 1.25];
        for (let i = 0; i < sw.length; i++) {
            if (i < wired.length) { sw[i] = wired[i] ? 1 : 0; continue; }
            const period = GREEBLE.period * (0.6 + 0.8 * hash(seed, i, 1)) * (calm ? GREEBLE.calm : 1);
            sw[i] = hash(seed, i, 3 + Math.floor(t / period + hash(seed, i, 2))) < 0.62 ? 1 : 0;
        }
        for (let i = 0; i < lm.length; i++) {
            const kind = hash(seed, i, 101), a = hash(seed, i, 102), b = hash(seed, i, 103);
            if (kind < 0.3) lm[i] = 1;
            else if (kind < 0.45) lm[i] = 0;
            else if (calm) lm[i] = a < 0.6 ? 1 : 0;
            else if (kind < 0.78) lm[i] = (t / (1.6 + 3.4 * a) + b) % 1 < 0.5 ? 1 : 0;
            else lm[i] = hash(seed, i, 200 + Math.floor(t / (0.3 + 0.6 * a) + b)) < 0.55 ? 1 : 0;
        }
        const thrust = clamp((throttle - PILOT.slow) / (PILOT.fast - PILOT.slow), 0, 1), p = hash(seed, 0, 300) * 6.283;
        const wander = calm ? 0 : 0.025 * Math.sin(t * 0.9 + p) + 0.015 * Math.sin(t * 2.3 + p * 2);
        out.load = clamp(0.18 + 0.6 * thrust + 0.2 * clamp(climb / 40, 0, 1) + 0.12 * pull + wander, 0, 1);
        const creep = out.creep || (out.creep = [0, 0, 0]);
        for (let i = 0; i < 3; i++) {
            const q = hash(seed, i, 400) * 6.283;
            creep[i] = clamp(0.5 + 0.22 * Math.sin(t / (170 + 60 * i) + q) + 0.08 * Math.sin(t / (41 + 9 * i) + q * 3) + (i ? 0 : 0.3 * (thrust - 0.3)), 0, 1);
        }
        out.warn = level > GREEBLE.storm || Math.abs(roll) > GREEBLE.bank;
        out.blink = calm || t % 0.9 < 0.55;
        return out;
    }

    return {
        clamp, smooth, mix, mix3, RAD,
        bake, pack, slopes, sample, lattice,
        LAYERS, SHAPE, uvOf, terrain,
        FLIGHT, flightStart, flightStep, flightAdvance, PILOT, pilotStart, pilotStep,
        SUN_MAX, bodies, light,
        WEATHER, weatherStart, weatherStep, air,
        bob, scanCell, GREEBLE, greebles,
    };
})();
