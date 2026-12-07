// Aurora Cabin (SPEC §10.53): the animals. Four kinds, each a skeleton in
// metres seen from the side, on Lone Tree's IK gaits (lone-animals.js) where
// one fits, so a foot bearing weight stays where it was put:
//
//   - reindeer: a small herd in single file along the ridge, against the
//     aurora; a deer's four-beat walk on a reindeer's proportions (a.K),
//     antlered, the leader stopping to look about and to dig for lichen,
//     the rest keeping their spacing behind it;
//   - a red fox: Lone Tree's trot, and the mousing pounce: it listens, head
//     down, crouches, leaps high in an arc and dives nose first into the
//     snow, wriggles, pulls out and shakes;
//   - a raccoon at night along the cabin front: the bear's plantigrade amble
//     at a raccoon's size (K.scale), hunched, ringed, masked; it stands up to
//     look in at the lit window;
//   - a red squirrel by day: a bounding gallop of its own (the hind feet land
//     ahead of the fore, in fours), a sit on its haunches to nibble, the tail
//     curled up over its back.
//
// The plans and poses are pure (tools/aurora-cabin-animals.test.mjs runs
// them in a Node vm); sprite() paints a pose with the scene's light.

const CabinAnimals = (() => {
    const TAU = Math.PI * 2;
    const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
    const mix = (a, b, t) => a + (b - a) * t;
    const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
    const ease = (v, target, dt, tau) => target + (v - target) * Math.exp(-dt / tau);
    const { ik2 } = LoneAnimals;
    const hidden = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, configurable: true, enumerable: false });

    // ---- The kinds -------------------------------------------------------------------------------

    // A reindeer in winter coat: heavier and lower on the leg than a deer, a
    // long face carried low, big hooves; the deer's gait (LoneAnimals) on
    // these bones.
    const REINDEER = {
        speed: 1.05, stride: 1.05, stance: 0.64, lift: { fore: 0.12, hind: 0.1 },
        phases: { nh: 0, nf: 0.25, fh: 0.5, ff: 0.75 },
        fore: { x: 0.36, elbow: [0.36, 0.52], l1: 0.25, l2: 0.205, pastern: 0.08 },
        hind: { x: -0.42, stifle: [-0.36, 0.58], l1: 0.3, l2: 0.235, pastern: 0.08 },
        neck: { base: [0.46, 0.9], len: 0.42 }, height: 1.9, length: 1.9,
    };
    // A raccoon: the yearling bear's amble at a raccoon's size (K.scale for
    // the bear's own constants). Hind root high: the back arches over the hips.
    const RACCOON = {
        speed: 0.42, stride: 0.3, stance: 0.62, lift: { fore: 0.035, hind: 0.03 },
        phases: { nh: 0, nf: 0.1, fh: 0.5, ff: 0.6 },
        fore: { x: 0.13, root: [0.1, 0.165], l1: 0.085, l2: 0.085, paw: 0.04 },
        hind: { x: -0.075, root: [-0.13, 0.205], l1: 0.105, l2: 0.1, sole: 0.07 },
        neck: { base: [0.15, 0.2], len: 0.08 }, height: 0.55, length: 0.85, scale: 0.45,
    };
    // A red squirrel's bound: fore feet down first, the hind swinging past
    // them to land ahead, the push, a flight with the body stretched.
    const SQUIRREL = {
        speed: 1.0, stride: 0.4, fore: [0, 0.28], hind: [0.18, 0.5], F0: 0.09, ahead: 0.06,
        shoulder: [0.072, 0.078], hip: [-0.07, 0.088], foreL: [0.042, 0.04], hindL: [0.05, 0.056, 0.046],
        height: 0.36, length: 0.45,
    };
    const FOX = LoneAnimals.KINDS.fox;
    const KINDS = {
        reindeer: { ...REINDEER, like: 'deer', z: 110 },
        fox: { ...FOX, like: 'fox', length: 1.2, height: 1.75, z: 16 },
        raccoon: { ...RACCOON, like: 'bear', z: 21.5 },
        squirrel: { ...SQUIRREL, z: 11 },
    };
    // The box each kind needs about the ground under its middle, metres
    // (front: toward its head). The fox's grows for the pounce.
    const EXTENT = {
        reindeer: { front: 1.05, back: 0.8, up: 1.95, down: 0.08 },
        fox: { front: 0.62, back: 0.9, up: 0.78, down: 0.06 },
        raccoon: { front: 0.4, back: 0.56, up: 0.62, down: 0.05 },
        squirrel: { front: 0.2, back: 0.3, up: 0.36, down: 0.03 },
    };
    const POUNCE = ['listen', 'crouch', 'leap', 'dive', 'pull', 'shake'];
    const extent = a => a.kind === 'fox' && POUNCE.includes(a.state) ? { front: 1.0, back: 1.0, up: 1.85, down: 0.35 } : EXTENT[a.kind];

    // When each may come: a squirrel is about by day, a raccoon by night.
    const HOURS = { reindeer: ['day', 'dusk', 'night'], fox: ['day', 'dusk', 'night'], raccoon: ['dusk', 'night'], squirrel: ['day', 'dusk'] };
    const ODDS = {
        day: { reindeer: 0.3, fox: 0.35, squirrel: 0.35 },
        dusk: { reindeer: 0.3, fox: 0.3, raccoon: 0.2, squirrel: 0.2 },
        night: { reindeer: 0.45, fox: 0.3, raccoon: 0.25 },
    };
    function pickKind(R, look) {
        const odds = ODDS[look] || ODDS.night, r = R();
        let acc = 0;
        for (const [kind, p] of Object.entries(odds)) { acc += p; if (r < acc) return kind; }
        return 'fox';
    }
    // How often (as Lone Tree): often is four times rare.
    const VISITS = { often: { first: [15, 37.5], then: [50, 120] }, rare: { first: [60, 150], then: [200, 480] } };
    function nextVisit(mode, first, R) {
        const V = VISITS[mode];
        if (!V) return Infinity;
        const [lo, hi] = first ? V.first : V.then;
        return lo + R() * (hi - lo);
    }

    // ---- Making them -----------------------------------------------------------------------------

    // New visitors beyond one edge of the view [x0, x1] (world m at depth z),
    // walking in: a herd for reindeer (the leader first, the rest strung out
    // behind it, further out), else one.
    function make(kind, o) {
        const R = o.R || Math.random, dir = o.dir || (R() < 0.5 ? 1 : -1), K = KINDS[kind], E = EXTENT[kind];
        const margin = Math.max(E.front, E.back) * 1.4 + 0.6;
        const start = dir > 0 ? o.x0 - margin : o.x1 + margin;
        const base = (x, like) => {
            const a = LoneAnimals.make(like, o.z, o.x0, o.x1, R);
            Object.assign(a, { kind, like, K: like === 'fox' ? undefined : K, dir, x, margin, x0: o.x0, x1: o.x1, targetX: o.targetX });
            return a;
        };
        if (kind === 'reindeer') {
            const n = 3 + Math.floor(R() * 4), herd = [];
            let x = start;
            for (let i = 0; i < n; i++) {
                const a = base(x, 'deer');
                a.antler = i === 0 ? 0.9 + R() * 0.15 : 0.5 + R() * 0.45;
                a.coat = 0.85 + R() * 0.3;
                a.neck = a.neckT = 0.5;
                a.gap = 2.7 + R() * 1.5;
                a.index = i;
                if (i) { a.maxStops = 0; hidden(a, 'ahead', herd[i - 1]); }
                herd.push(a);
                x -= dir * (a.gap + 0.4 + R() * 1.5);
            }
            herd[0].maxStops = 2 + Math.floor(R() * 2);
            return herd;
        }
        if (kind === 'fox') {
            const a = base(start, 'fox');
            a.pounces = 0; a.maxPounce = R() < 0.7 ? 1 : 2; a.walked = 0; a.pounceIn = 1.5 + R() * 3;
            a.lift = 0; a.tilt = 0; a.crouch = 0;
            return [a];
        }
        if (kind === 'raccoon') {
            const a = base(start, 'bear');
            a.willRear = o.targetX != null ? R() < 0.85 : false;
            if (o.targetX != null) a.treeX = o.targetX;
            a.neck = a.neckT = 0.15;
            return [a];
        }
        // The squirrel: a plan of its own.
        return [{
            kind, z: o.z, dir, x: start, x0: o.x0, x1: o.x1, margin, targetX: o.targetX,
            state: 'bound', t: 0, wait: 1.2 + R() * 2.5, phase: 0.6, amp: 1, stops: 0, maxStops: 1 + Math.floor(R() * 3),
            sit: 0, head: 0, flick: 0, nibble: 0, halt: false, done: false, prints: [],
        }];
    }

    // ---- Stepping them ---------------------------------------------------------------------------

    function step(a, dt, R = Math.random) {
        if (a.kind === 'squirrel') return stepSquirrel(a, dt, R);
        if (a.kind === 'reindeer' && a.ahead) follow(a, dt, R);
        if (a.kind === 'fox' && pounce(a, dt, R)) {
            const fresh = a.fresh || []; a.fresh = null;
            return fresh;
        }
        const fresh = LoneAnimals.step(a, dt, R);
        if (a.kind === 'fox' && a.state === 'walk') {
            a.lift = 0; a.tilt = 0; a.crouch = ease(a.crouch, 0, dt, 0.15);
            const inView = a.x > a.x0 + 1 && a.x < a.x1 - 1;
            if (inView) a.walked += dt;
            const there = a.targetX != null ? Math.abs(a.x - a.targetX) < 0.4 : a.walked > a.pounceIn;
            if (inView && a.pounces < a.maxPounce && there) { a.state = 'listen'; a.t = 0; a.wait = 1.6 + R() * 1.2; a.walked = 0; a.pounceIn = 3 + R() * 4; }
        }
        a.prints.length = 0;                       // (the caller keeps the prints it is given)
        return fresh;
    }

    // A follower in the herd: walks while the one ahead is far enough on,
    // holds (looking about, or nose down) when it closes up.
    function follow(a, dt, R) {
        const b = a.ahead;
        if (b.done) { if (a.state === 'hold') { a.state = 'walk'; a.t = 0; } return; }
        const gap = (b.x - a.x) * a.dir;
        if (a.state === 'hold') {
            a.amp = ease(a.amp, 0, dt, 0.25);
            if (gap > a.gap + 0.7) { a.state = 'walk'; a.t = 0; }
        } else if (gap < a.gap) {
            a.state = 'hold'; a.t = 0;
            a.neckT = R() < 0.55 ? -1 : 0.9;
        }
    }

    // The fox's mousing pounce. True while it has the fox (Lone Tree's step
    // then only eases the head and ears).
    function pounce(a, dt, R) {
        if (!POUNCE.includes(a.state)) return false;
        a.t += dt;
        const K = FOX;
        a.fresh = [];
        switch (a.state) {
            case 'listen':
                // Still, head down toward the sound under the snow, ears forward.
                a.amp = ease(a.amp, 0, dt, 0.18);
                a.neckT = -0.3; a.earT = 0.8;
                a.cock = Math.sin(a.t * 2.3) * 0.12;
                if (a.t > a.wait) { a.state = 'crouch'; a.t = 0; }
                break;
            case 'crouch':
                a.amp = 0;
                a.crouch = smooth(a.t / 0.45);
                a.tilt = 0.2 * a.crouch;
                a.neckT = 0.1;
                if (a.t > 0.45) { a.state = 'leap'; a.t = 0; a.leapFrom = a.x; a.fresh.push(...[-0.08, 0.08].map(dz => ({ x: a.x + K.hind.x * a.dir, z: a.z + dz, kind: 'fox', age: 0 }))); }
                break;
            case 'leap': {
                const T = 0.82, u = clamp(a.t / T);
                a.lift = 0.92 * 4 * u * (1 - u) - 0.2 * u * u;
                a.tilt = u < 0.22 ? mix(0.2, 0.65, u / 0.22) : mix(0.65, -1.0, smooth((u - 0.22) / 0.78));
                a.crouch = Math.max(0, 1 - u * 5);
                a.x = a.leapFrom + a.dir * 1.3 * u;
                a.neckT = mix(0.3, -0.5, u);
                if (u >= 1) {
                    a.state = 'dive'; a.t = 0; a.wait = 1.3 + R() * 0.6; a.puff = 0;
                    a.plant = [a.x - a.dir * 0.12, a.x - a.dir * 0.2];
                    a.fresh.push({ x: a.x + a.dir * 0.28, z: a.z, kind: 'fox', crater: true, dir: a.dir, age: 0 });
                }
                break;
            }
            case 'dive':
                // Nose in the snow, a wriggle, the brush up and swishing.
                a.lift = -0.2;
                a.tilt = -1.0 + 0.07 * Math.sin(a.t * 17) * Math.exp(-a.t * 0.8);
                a.puff = a.t;
                if (a.t > a.wait) { a.state = 'pull'; a.t = 0; a.pullFrom = a.x; }
                break;
            case 'pull': {
                const u = smooth(a.t / 0.6);
                a.lift = -0.2 * (1 - u);
                a.tilt = -1.0 * (1 - u);
                a.x = a.pullFrom - a.dir * 0.25 * u;
                a.puff = 9;
                if (a.t > 0.6) { a.state = 'shake'; a.t = 0; a.lift = 0; a.tilt = 0; a.neckT = 0.5; }
                break;
            }
            case 'shake':
                a.shake = Math.sin(a.t * 44) * Math.max(0, 1 - a.t / 0.75);
                if (a.t > 0.8) { a.state = 'walk'; a.t = 0; a.wait = 2.5 + R() * 3; a.shake = 0; a.pounces++; }
                break;
        }
        // Head and ears ease as Lone Tree's do.
        a.ears = ease(a.ears, a.earT, dt, 0.18);
        a.neck = ease(a.neck, a.neckT, dt, a.state === 'leap' ? 0.12 : 0.35);
        if (a.dir > 0 ? a.x > a.x1 + a.margin : a.x < a.x0 - a.margin) a.done = true;
        return true;
    }

    // ---- The squirrel ----------------------------------------------------------------------------

    // Where each foot is (local, x forward) at bound phase p: fore pair down
    // from 0 to 0.28, the hind from 0.18 to 0.5, landing a little ahead of
    // where the fore came down; in the air they swing to their next place.
    function squirrelFeet(p) {
        const S = SQUIRREL, st = S.stride;
        const F = (() => {
            const [a, b] = S.fore;
            if (p < b) return [S.F0 - st * p, 0];
            const u = (p - b) / (1 - b);
            return [mix(S.F0 - st * b, S.F0, smooth(u)), 0.035 * Math.sin(Math.PI * u)];
        })();
        const H0 = S.F0 - st * S.hind[0] + S.ahead;
        const H = (() => {
            const [a, b] = S.hind, q = ((p - a) % 1 + 1) % 1, len = b - a;
            if (q < len) return [H0 - st * q, 0];
            const u = (q - len) / (1 - len);
            return [mix(H0 - st * len, H0, smooth(u)), 0.03 * Math.sin(Math.PI * u)];
        })();
        return { fore: F, hind: H, foreDown: p < S.fore[1], hindDown: ((p - S.hind[0]) % 1 + 1) % 1 < S.hind[1] - S.hind[0] };
    }

    function stepSquirrel(a, dt, R) {
        a.t += dt;
        const fresh = [], S = SQUIRREL;
        const inView = a.x > a.x0 + 0.3 && a.x < a.x1 - 0.3;
        if (a.state === 'bound') {
            // It stops with all four down, gathered (at 0.24), so nothing
            // slides: the step is cut short there, at any frame rate.
            let adv = S.speed * dt / S.stride, stop = false;
            if (a.halt) { const need = ((0.24 - a.phase) % 1 + 1) % 1; if (need <= adv) { adv = need; stop = true; } }
            const was = a.phase;
            a.phase = (a.phase + adv) % 1;
            a.x += adv * S.stride * a.dir;
            if (was > a.phase) for (const dz of [-0.025, 0.025]) fresh.push({ x: a.x + (S.F0 - S.stride * a.phase) * a.dir, z: a.z + dz, kind: 'squirrel', fore: true, dir: a.dir, age: 0 });
            if (was <= a.phase ? was < S.hind[0] && a.phase >= S.hind[0] : was < S.hind[0] || a.phase >= S.hind[0]) {
                const h = squirrelFeet(a.phase).hind[0];
                for (const dz of [-0.03, 0.03]) fresh.push({ x: a.x + h * a.dir, z: a.z + dz, kind: 'squirrel', fore: false, dir: a.dir, age: 0 });
            }
            if (!a.halt && inView && a.stops < a.maxStops && a.t > a.wait) a.halt = true;
            if (stop) { a.halt = false; a.state = 'look'; a.t = 0; a.wait = 0.6 + R() * 1.2; a.stops++; }
        } else if (a.state === 'look') {
            a.head = ease(a.head, 0.3, dt, 0.15);
            if (a.t > a.wait) { a.state = a.next === 'bound' ? 'bound' : a.stops === 1 || R() < 0.6 ? 'sit' : 'bound'; a.next = null; a.t = 0; a.wait = a.state === 'sit' ? 2.2 + R() * 2.5 : 1.5 + R() * 3; }
        } else if (a.state === 'sit') {
            // Up on its haunches, the paws at its mouth, nibbling; then down.
            const up = smooth(a.t / 0.35), down = smooth((a.t - a.wait) / 0.35);
            a.sit = up * (1 - down);
            a.nibble = a.sit > 0.8 ? Math.sin(a.t * 19) * 0.5 + Math.sin(a.t * 7.3) * 0.5 : 0;
            if (a.t > a.wait + 0.4) { a.sit = 0; a.state = 'look'; a.t = 0; a.wait = 0.4 + R() * 0.6; a.next = 'bound'; }
        }
        if (a.state === 'look' && a.next === 'bound' && a.t > a.wait) { a.state = 'bound'; a.next = null; a.t = 0; a.wait = 1.5 + R() * 3; }
        if (a.state !== 'bound' && a.state !== 'look') a.head = ease(a.head, a.state === 'sit' ? -0.2 : 0, dt, 0.2);
        // The tail flicks now and then (more when it's still).
        a.flick = Math.max(0, a.flick - dt);
        if (R() < dt / (a.state === 'bound' ? 6 : 1.4)) a.flick = 0.35;
        if (a.dir > 0 ? a.x > a.x1 + a.margin : a.x < a.x0 - a.margin) a.done = true;
        return fresh;
    }

    function poseSquirrel(a) {
        const S = SQUIRREL, p = a.phase, F = squirrelFeet(p), sit = a.sit || 0;
        const moving = a.state === 'bound';
        // The spine gathers (the back arched high) while the hind feet come
        // down ahead, and stretches out in the flight.
        const d = ((p - 0.27 + 1.5) % 1) - 0.5, arch = moving ? Math.exp(-((d / 0.13) ** 2)) : 0.75;
        const flight = moving && p > 0.5 ? Math.sin(Math.PI * (p - 0.5) / 0.5) : 0;
        const lift = 0.055 * flight;
        const hip = [S.hip[0] + 0.035 * arch, S.hip[1] + lift + 0.01 * arch];
        let shoulder = [S.shoulder[0] - 0.008 * arch, S.shoulder[1] + lift * 1.15];
        let mid = [(hip[0] + shoulder[0]) / 2 - 0.004, Math.max(hip[1], shoulder[1]) + 0.03 + 0.035 * arch];
        // Sitting turns the body up about the hip.
        const th = sit * 1.25, cs = Math.cos(th), sn = Math.sin(th);
        const rot = ([x, y]) => { const dx = x - hip[0], dy = y - hip[1]; return [hip[0] + dx * cs - dy * sn, hip[1] + dx * sn + dy * cs]; };
        shoulder = rot(shoulder); mid = rot(mid);
        const hAng = mix(-0.12 + 0.25 * (a.head || 0) + 0.08 * flight, -0.35 + 0.05 * (a.nibble || 0), sit);
        const neck = rot([S.shoulder[0] + 0.03, S.shoulder[1] + 0.03 + lift]);
        const head = [neck[0] + Math.cos(hAng) * 0.02, neck[1] + Math.sin(hAng) * 0.02 + 0.006 * sit];
        // Legs: the fore from the shoulder (at the mouth when it sits), the
        // long hind with its foot flat on the snow.
        const pawSit = [head[0] + 0.03, head[1] - 0.03 + 0.004 * (a.nibble || 0)];
        const fore = [mix(F.fore[0], pawSit[0], sit), mix(F.fore[1], pawSit[1], sit)];
        const elbow = ik2(shoulder[0], shoulder[1], fore[0], fore[1], S.foreL[0], S.foreL[1], -1);
        const toe = [mix(F.hind[0], hip[0] + 0.06, sit), F.hind[1] * (1 - sit)];
        const heel = [toe[0] - S.hindL[2], toe[1] + (F.hindDown || sit ? 0.004 : 0.012)];
        const knee = ik2(hip[0], hip[1], heel[0], heel[1] + 0.005, S.hindL[0], S.hindL[1], 1);
        // The tail: a wave down its length as it bounds; curled up over the back as it sits.
        const base = rot([hip[0] - 0.04, hip[1] + 0.012]);
        const flick = a.flick > 0 ? Math.sin(Math.PI * a.flick / 0.35) : 0;
        const tail = [base];
        let ang = mix(2.25 + 0.25 * arch, 2.4, sit), x = base[0], y = base[1];
        for (let i = 1; i <= 6; i++) {
            const u = i / 6;
            const wave = moving ? 0.32 * Math.sin(p * TAU - i * 0.9) : 0.04 * Math.sin(i + (a.t || 0) * 2);
            ang += mix(0.12, -0.3, sit) + wave * 0.5 + flick * 0.25 * (u < 0.5 ? -1 : 1);
            x += Math.cos(ang) * 0.036; y += Math.sin(ang) * 0.036;
            tail.push([x, y]);
        }
        return { kind: 'squirrel', hip, shoulder, mid, head, hAng, elbow, fore, knee, heel, toe, tail, sit, F };
    }

    // ---- Poses -----------------------------------------------------------------------------------

    // A pose for any kind, in local metres (x forward, y up, the ground at 0
    // under the middle), with what the sprite turns and lifts it by.
    function pose(a) {
        if (a.kind === 'squirrel') return poseSquirrel(a);
        const P = LoneAnimals.pose(a);
        if (a.kind === 'reindeer') {
            // A long face carried low; the head comes up to look about.
            const N = REINDEER.neck, ang = mix(-52, 46, (a.neck + 1) / 2) * Math.PI / 180 + 0.03 * a.amp * Math.sin(a.phase * TAU * 2);
            P.ang = ang;
            P.head = [P.base[0] + Math.cos(ang) * N.len, P.base[1] + Math.sin(ang) * N.len];
            P.hAng = clamp(ang - 1.0, -1.85, -0.25);
            P.antler = a.antler; P.coat = a.coat;
            // Digging for lichen: the near forefoot scrapes the snow.
            if (a.state === 'graze' || (a.state === 'hold' && a.neckT < 0)) {
                const L = P.legs.nf, K = REINDEER.fore, c = Math.max(0, Math.sin((a.t || 0) * 5.5)), s = Math.cos((a.t || 0) * 5.5);
                reach(L, K, K.x + 0.07 + 0.09 * s, 0.07 * c, 1);
            }
            P.kind = 'reindeer';
        } else if (a.kind === 'fox') {
            foxPose(a, P);
        } else if (a.kind === 'raccoon') {
            P.kind = 'raccoon';
        }
        return P;
    }
    // Set a leg's hoof (and its joints) to a target, in local metres.
    function reach(L, K, tx, ty, bend) {
        const fet = [tx - 0.02, ty + K.pastern * 0.9];
        L.knee = ik2(L.root[0], L.root[1], fet[0], fet[1], K.l1, K.l2, bend);
        L.fet = fet; L.hoof = [tx, ty];
    }
    // The fox: crouched, flying with its forelegs reaching for the mouse and
    // its hind legs trailing, or down nose first with its hind feet in the snow.
    const FOX_PIVOT = [0, 0.33];
    function foxPose(a, P) {
        const c = 0.075 * (a.crouch || 0);
        P.tilt = a.tilt || 0; P.lift = a.lift || 0; P.pivot = FOX_PIVOT;
        if (a.cock) P.hAng += a.cock;
        if (c > 0) {
            P.bob -= c; P.base[1] -= c; P.head[1] -= c;
            for (const leg of ['nh', 'nf', 'fh', 'ff']) {
                const L = P.legs[leg], K = leg[1] === 'f' ? FOX.fore : FOX.hind;
                L.root = [L.root[0], L.root[1] - c * (leg[1] === 'h' ? 1.3 : 0.8)];
                L.knee = ik2(L.root[0], L.root[1], L.fet[0], L.fet[1], K.l1, K.l2, leg[1] === 'f' ? 1 : -1);
            }
        }
        // To local from the world frame of the sprite (the ground under its middle).
        const toLocal = (x, y) => {
            const dx = x - P.pivot[0], dy = y - P.lift - P.pivot[1], cs = Math.cos(-P.tilt), sn = Math.sin(-P.tilt);
            return [P.pivot[0] + dx * cs - dy * sn, P.pivot[1] + dx * sn + dy * cs];
        };
        if (a.state === 'leap') {
            const u = clamp(a.t / 0.82);
            for (const leg of ['nf', 'ff']) {
                const L = P.legs[leg], o = leg[0] === 'n' ? 0 : -0.02;
                const fold = 1 - smooth((u - 0.15) / 0.3);
                reach(L, FOX.fore, mix(0.2 + o + 0.16, FOX.fore.x + 0.06, fold), mix(0.1, 0.12, fold), 1);
            }
            for (const leg of ['nh', 'fh']) {
                const L = P.legs[leg], back = smooth(u / 0.3);
                if (u < 0.12) { const [x, y] = toLocal(FOX.hind.x - (a.x - a.leapFrom) * a.dir, 0); reach(L, FOX.hind, x, y, -1); }
                else reach(L, FOX.hind, mix(FOX.hind.x, -0.44 - (leg[0] === 'f' ? 0.03 : 0), back), mix(0.05, 0.2, back), -1);
            }
            P.tailSway = 0.05 * Math.sin(u * 6);
        } else if (a.state === 'dive' || a.state === 'pull') {
            for (const leg of ['nf', 'ff']) reach(P.legs[leg], FOX.fore, 0.36, 0.12, 1);
            const plant = a.plant || [a.x, a.x];
            for (const [i, leg] of ['nh', 'fh'].entries()) {
                const [x, y] = toLocal((plant[i] - a.x) * a.dir, 0);
                reach(P.legs[leg], FOX.hind, x, y, -1);
            }
            P.tailSway = 0.06 * Math.sin((a.t || 0) * 9);
        }
        if (a.shake) { P.bob += 0.008 * a.shake; P.base[1] += 0.01 * a.shake; P.head[1] += 0.012 * a.shake; P.tailSway = (P.tailSway || 0) + 0.04 * a.shake; }
        // Below the snow is hidden: the front half when it dives.
        if (a.state === 'dive' || a.state === 'pull' || (a.state === 'leap' && a.t > 0.6)) {
            P.clipY = 0; P.noseX = (a.state === 'leap' ? 0.28 : (a.state === 'pull' ? 0.28 + 0.25 * smooth(a.t / 0.6) : 0.28));
        }
        P.puff = a.puff;
    }

    // ---- Painting --------------------------------------------------------------------------------

    // Albedos (0..1) for each kind; no pink anywhere (a unit test checks).
    const ALBEDO = {
        reindeer: { coat: [0.3, 0.26, 0.22], far: [0.2, 0.17, 0.15], dark: [0.08, 0.07, 0.065], mane: [0.84, 0.82, 0.77], belly: [0.66, 0.63, 0.58], antler: [0.5, 0.43, 0.34], legs: [0.2, 0.16, 0.13] },
        fox: { coat: [0.62, 0.3, 0.13], dark: [0.07, 0.06, 0.06], belly: [0.9, 0.88, 0.84], white: [0.9, 0.9, 0.88], inner: [0.72, 0.68, 0.6] },
        raccoon: { coat: [0.4, 0.38, 0.35], far: [0.25, 0.24, 0.22], dark: [0.055, 0.05, 0.05], white: [0.86, 0.85, 0.81], belly: [0.52, 0.5, 0.46], ring: [0.1, 0.09, 0.085], buff: [0.58, 0.5, 0.39], tip: [0.6, 0.57, 0.52] },
        squirrel: { coat: [0.56, 0.27, 0.11], far: [0.36, 0.18, 0.08], belly: [0.9, 0.88, 0.83], dark: [0.09, 0.06, 0.05], tail: [0.5, 0.24, 0.1], tuft: [0.42, 0.2, 0.09], fringe: [0.72, 0.44, 0.22] },
    };
    // The colours a coat takes in the scene's light.
    function colours(kind, light) {
        const amb = light.amb || [0.3, 0.35, 0.5], warm = light.warm || 0, wt = light.warmTint || [1, 0.72, 0.42], au = light.aurora || 0, at = light.auroraTint || [0.3, 1, 0.7];
        const k3 = [0, 1, 2].map(i => amb[i] + wt[i] * warm * 0.45 + at[i] * au * 0.22);
        const rgb = (alb, k = 1) => `rgb(${alb.map((v, i) => Math.round(clamp(255 * v * k * k3[i], 0, 255))).join(',')})`;
        const rgba = (alb, al, k = 1) => rgb(alb, k).replace('rgb', 'rgba').replace(')', `,${al})`);
        const A = ALBEDO[kind], c = {};
        for (const [n, alb] of Object.entries(A)) c[n] = rgb(alb);
        c.back = rgba(A.coat, 0.85, 0.55); c.far = A.far ? rgb(A.far) : rgb(A.coat, 0.6);
        c.belly = rgba(A.belly || A.coat, 0.8);
        if (kind === 'raccoon' || kind === 'squirrel' || kind === 'fox') c.sheen = rgba([0.5, 0.42, 0.34], 0.25);
        c.eye = light.eyeShine > 0.02 ? `rgba(${wt.map(v => Math.round(255 * Math.min(1, v * 1.1 + 0.15))).join(',')},${Math.min(0.95, light.eyeShine).toFixed(2)})` : null;
        c.warmRim = `rgb(${wt.map(v => Math.round(255 * v * Math.min(1, 0.45 + warm * 1.4))).join(',')})`;
        c.auroraRim = `rgb(${at.map(v => Math.round(255 * clamp(v * (0.35 + 0.6 * au)))).join(',')})`;
        c.coolRim = light.coolRim || 'rgb(150,170,210)';
        c.snow = rgb([0.92, 0.94, 0.97]); c.snowLit = rgb([0.98, 0.99, 1], 1.15);
        c.warm = warm;
        return c;
    }

    let FUR = null;
    function furTile() {
        if (FUR) return FUR;
        const n = 48, c = LoneArt.canvas(n, n), g = c.getContext('2d'), R = LoneLogic.rng(311);
        g.lineCap = 'round';
        for (let i = 0; i < 280; i++) {
            const x = R() * n, y = R() * n, a = (R() - 0.5) * 0.6, l = 1 + R() * 2, light = R() < 0.5;
            g.strokeStyle = light ? `rgba(255,244,226,${0.07 + R() * 0.1})` : `rgba(0,0,0,${0.1 + R() * 0.14})`;
            g.lineWidth = 0.6 + R() * 0.6;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
        }
        return (FUR = c);
    }

    // Paint an actor now (device px), facing a.dir: brushed rims first (the
    // aurora from above, the cool sky, the warm light on its side), then the
    // coat, then a texture of fur dabs. (ox, oy) is the ground under its middle.
    function sprite(a, s, dpr, light, cache) {
        const E = extent(a), k = s * dpr, pad = 0.06 + 3 / k;
        const half = Math.max(E.front, E.back) + pad;
        const W = Math.ceil(2 * half * k), H = Math.ceil((E.up + E.down + pad * 2) * k);
        const store = cache || a;
        let c = store._c;
        if (!c || c.width < W || c.height < H) { c = LoneArt.canvas(W + 8, H + 8); hidden(store, '_c', c); }
        const g = c.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height);
        const ox = W / 2, oy = (E.up + pad) * k, P = pose(a), col = colours(a.kind, light);
        const px1 = 1 / k;                        // one device px, in metres
        const at = (dx, dy) => {
            g.restore(); g.save();
            g.setTransform(k * a.dir, 0, 0, -k, ox + dx, oy + dy);
            if (P.clipY != null) { g.beginPath(); g.rect(-5, P.clipY, 10, 10); g.clip(); }
            if (P.lift) g.translate(0, P.lift);
            if (P.tilt) { g.translate(P.pivot[0], P.pivot[1]); g.rotate(P.tilt); g.translate(-P.pivot[0], -P.pivot[1]); }
        };
        g.save();
        const rim = Math.max(1, 0.8 * dpr), toward = (light.toward || 1) * a.dir;
        const paint = (colour) => drawKind(g, P, col, colour, px1);
        if ((light.aurora || 0) > 0.02) for (const [kk, o] of [[0.5, 1.8], [1, 1]]) { g.globalAlpha = Math.min(1, light.aurora * 1.6) * kk; at(0, -rim * o); paint(col.auroraRim); at(rim * 0.6 * o, -rim * 0.4 * o); paint(col.auroraRim); at(-rim * 0.6 * o, -rim * 0.4 * o); paint(col.auroraRim); }
        if (col.warm > 0.03) for (const [kk, o] of [[0.6, 1.7], [1, 1]]) { g.globalAlpha = Math.min(1, col.warm * 3) * kk; at(toward * rim * o, -rim * 0.4 * o); paint(col.warmRim); }
        for (const [kk, o] of [[0.45, 1.8], [1, 1]]) { g.globalAlpha = (light.day ? 0.35 : 0.75) * kk; at(-toward * rim * 0.3 * o, -rim * o); paint(col.coolRim); }
        g.globalAlpha = 1; at(0, 0); paint(null);
        g.restore();
        // The painted texture: dabs of lighter and darker coat.
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.45;
        g.fillStyle = g.createPattern(furTile(), 'repeat'); g.fillRect(0, 0, W, H);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        if (a.kind === 'fox' && P.clipY != null) snowSpray(g, a, P, col, k, ox, oy);
        return { c, W, H, ox, oy };
    }

    // Where the fox went in: a lip of broken snow over the cut, and spray
    // thrown up that falls back.
    function snowSpray(g, a, P, col, k, ox, oy) {
        g.setTransform(k * a.dir, 0, 0, -k, ox, oy);
        const nx = P.noseX, R = LoneLogic.rng(Math.floor(a.x * 100) + 7), t = P.puff || 0;
        g.fillStyle = col.snow;
        g.beginPath(); g.ellipse(nx, 0.0, 0.22, 0.05, 0, 0, TAU); g.fill();
        g.fillStyle = col.snowLit;
        for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(nx + (R() - 0.5) * 0.36, 0.02 + R() * 0.03, 0.03 + R() * 0.04, 0.018 + R() * 0.02, 0, 0, TAU); g.fill(); }
        if (t < 1.2) {
            // Spray: clots thrown up and out, falling back under gravity.
            for (let i = 0; i < 14; i++) {
                const vx = (R() - 0.5) * 1.6, vy = 1 + R() * 1.8, tt = t * (0.8 + R() * 0.4);
                const x = nx + vx * tt, y = vy * tt - 4.9 * tt * tt;
                if (y < -0.02) continue;
                g.globalAlpha = Math.max(0, 1 - t / 1.2) * 0.9;
                g.beginPath(); g.arc(x, y, 0.012 + R() * 0.02, 0, TAU); g.fill();
            }
            g.globalAlpha = 1;
        }
    }

    function drawKind(g, P, c, sil, px1) {
        if (P.kind === 'reindeer') return drawReindeer(g, P, c, sil, px1);
        if (P.kind === 'raccoon') return drawRaccoon(g, P, c, sil, px1);
        if (P.kind === 'squirrel') return drawSquirrel(g, P, c, sil, px1);
        // The fox in its winter coat: Lone Tree's fox (25 px there) is lean
        // for 70 px here, so a ring of its own silhouette, a shade darker,
        // goes under it first: thicker fur round the body, the brush and the legs.
        const r = Math.max(0.022, px1 * 0.7);
        for (let i = 0, n = sil ? 4 : 6; i < n; i++) {
            const a = (i + 0.5) / n * TAU;
            g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r * 0.8); LoneAnimals.draw(g, P, c, sil || c.far); g.restore();
        }
        return LoneAnimals.draw(g, P, c, sil);
    }

    // A tapering segment, round at the far joint; never thinner than a pixel.
    function segment(g, a, b, wa, wb, px1) {
        wa = Math.max(wa, px1 * 1.1); wb = Math.max(wb, px1 * 1.1);
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-6, nx = -dy / l, ny = dx / l;
        g.beginPath();
        g.moveTo(a[0] + nx * wa / 2, a[1] + ny * wa / 2); g.lineTo(b[0] + nx * wb / 2, b[1] + ny * wb / 2);
        g.lineTo(b[0] - nx * wb / 2, b[1] - ny * wb / 2); g.lineTo(a[0] - nx * wa / 2, a[1] - ny * wa / 2);
        g.closePath(); g.fill();
        g.beginPath(); g.arc(b[0], b[1], wb / 2, 0, TAU); g.fill();
    }
    const disc = (g, x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(rx, 1e-4), Math.max(ry, 1e-4), a, 0, TAU); g.fill(); };
    // Light and shade over a shape already filled: dark along the top, pale below.
    function tone(g, path, yTop, yBot, dark, pale, sil) {
        if (sil) return;
        const gr = g.createLinearGradient(0, yTop, 0, yBot);
        gr.addColorStop(0, dark); gr.addColorStop(0.45, 'rgba(0,0,0,0)'); gr.addColorStop(1, pale);
        g.fillStyle = gr; g.fill(path);
    }

    // A reindeer: a heavy body, deep in the chest, the back nearly level; a
    // pale shaggy mane under the throat; a long, blunt face; short ears; big
    // antlers swept back and up, a brow tine forward over the face; thick
    // legs on big hooves, a pale band above them; a white rump and short tail.
    function drawReindeer(g, P, c, sil, px1) {
        const col = k => sil || c[k], b = P.bob, [hx, hy] = P.head, na = P.ang;
        const nx = -Math.sin(na), ny = Math.cos(na);
        const ha = P.hAng, ux = Math.cos(ha), uy = Math.sin(ha), qx = -uy, qy = ux;
        const H = (al, sd) => [hx + ux * al + qx * sd, hy + uy * al + qy * sd];
        const FORE = [0.12, 0.068, 0.055, 0.048, 0.07], HIND = [0.16, 0.08, 0.06, 0.048, 0.07];
        const leg = (L, w, colour) => {
            g.fillStyle = colour;
            segment(g, L.root, L.knee, w[0], w[1], px1);
            segment(g, L.knee, L.fet, w[2], w[3], px1);
            segment(g, L.fet, L.hoof, w[3], w[4] * 0.8, px1);
            if (!sil) { g.fillStyle = c.mane; disc(g, L.fet[0], L.fet[1] + 0.015, w[3] * 0.65, 0.022); }
            g.fillStyle = sil || c.dark; disc(g, L.hoof[0] + 0.02, L.hoof[1] + 0.02, w[4] * 0.65, 0.028);
        };
        // Antlers in the world's frame (they rise from the skull whatever the
        // face does, tipping a little with it): the beam back and up from the
        // skull in a long C, curving forward at the top into a palmed crown;
        // the brow tine a vertical shovel forward over the face; the bez
        // above it reaching forward with its points; one tine back.
        const antlers = (far) => {
            const s = P.antler || 0.8, w0 = Math.max(0.045 * s, px1 * (far ? 1 : 1.3)), tip = (ha + 0.65) * 0.7;
            const [bx, by] = H(-0.02 - (far ? 0.05 : 0), 0.075 + (far ? 0.01 : 0));
            const cs = Math.cos(tip), sn = Math.sin(tip);
            const A = (x, y) => [bx + (x * cs - y * sn) * s, by + (x * sn + y * cs) * s];
            g.strokeStyle = g.fillStyle = sil || (far ? c.far : c.antler); g.lineCap = 'round'; g.lineJoin = 'round';
            const curve = (pts, wa, wb) => {
                // A tapering stroke along a Catmull-like chain.
                for (let i = 0; i < pts.length - 1; i++) {
                    g.lineWidth = Math.max(mix(wa, wb, i / (pts.length - 1)), px1 * 0.9);
                    g.beginPath(); g.moveTo(...A(...pts[i])); g.lineTo(...A(...pts[i + 1])); g.stroke();
                }
            };
            const beam = [[0, 0], [-0.12, 0.16], [-0.24, 0.36], [-0.28, 0.58], [-0.24, 0.78], [-0.14, 0.92], [-0.02, 0.99]];
            curve(beam, w0, w0 * 0.55);
            // The crown: a palm with points up and back.
            const palm = new Path2D(), pc = [[-0.2, 0.86], [-0.08, 1.04], [0.03, 1.06], [0.02, 0.96], [-0.12, 0.82]];
            palm.moveTo(...A(...pc[0])); for (const p of pc.slice(1)) palm.lineTo(...A(...p)); palm.closePath(); g.fill(palm);
            for (const [x0, y0, x1, y1] of [[-0.06, 1.0, -0.1, 1.13], [0.01, 1.02, 0.05, 1.14], [-0.15, 0.92, -0.24, 1.03], [0.02, 0.98, 0.1, 1.04]]) curve([[x0, y0], [x1, y1]], w0 * 0.5, w0 * 0.3);
            curve([[-0.27, 0.55], [-0.38, 0.62], [-0.44, 0.7]], w0 * 0.6, w0 * 0.35);          // the back tine
            // The bez: forward and up, forked at its end.
            curve([[-0.1, 0.13], [0.04, 0.22], [0.14, 0.27]], w0 * 0.7, w0 * 0.45);
            curve([[0.1, 0.25], [0.17, 0.35]], w0 * 0.4, w0 * 0.3);
            if (!far || s > 0.9) {
                // The brow tine: a shovel, flat and upright, forward over the face.
                const sh = new Path2D(), sp = [[-0.03, 0.04], [0.1, 0.06], [0.2, 0.02], [0.24, 0.07], [0.22, 0.13], [0.12, 0.12], [0.0, 0.09]];
                sh.moveTo(...A(...sp[0])); for (const p of sp.slice(1)) sh.lineTo(...A(...p)); sh.closePath(); g.fill(sh);
            }
        };
        leg(P.legs.fh, HIND, col('far')); leg(P.legs.ff, FORE, col('far'));
        antlers(true);
        const body = new Path2D();
        body.moveTo(0.3, 1.06 + b);
        body.bezierCurveTo(0.1, 1.05 + b, -0.15, 1.0 + b, -0.36, 1.01 + b);
        body.bezierCurveTo(-0.52, 1.02 + b, -0.66, 0.98 + b, -0.7, 0.88 + b);
        body.bezierCurveTo(-0.74, 0.76 + b, -0.7, 0.62 + b, -0.58, 0.56 + b);
        body.bezierCurveTo(-0.46, 0.5 + b, -0.32, 0.53 + b, -0.12, 0.5 + b);
        body.bezierCurveTo(0.08, 0.47 + b, 0.3, 0.47 + b, 0.45, 0.53 + b);
        body.bezierCurveTo(0.55, 0.58 + b, 0.6, 0.7 + b, 0.6, 0.8 + b);
        body.quadraticCurveTo(hx - nx * 0.17 - Math.cos(na) * 0.22, hy - ny * 0.17 - Math.sin(na) * 0.22, hx - nx * 0.08, hy - ny * 0.08);
        body.lineTo(hx + nx * 0.085, hy + ny * 0.085);
        body.quadraticCurveTo(hx + nx * 0.15 - Math.cos(na) * 0.26, hy + ny * 0.15 - Math.sin(na) * 0.26, 0.2, 1.08 + b);
        body.closePath();
        body.moveTo(-0.27, 0.78 + b); body.ellipse(-0.47, 0.78 + b, 0.22, 0.24, 0.2, 0, TAU);
        body.moveTo(0.5, 0.76 + b); body.ellipse(0.35, 0.76 + b, 0.15, 0.23, -0.2, 0, TAU);
        g.fillStyle = col('coat'); g.fill(body);
        tone(g, body, 1.0 + b, 0.5 + b, c.back, c.belly, sil);
        // The mane: pale and shaggy, from under the jaw down the throat to the chest.
        const mane = new Path2D(), m0 = [hx - nx * 0.06, hy - ny * 0.06], m1 = [0.58, 0.62 + b];
        mane.moveTo(...m0);
        mane.quadraticCurveTo(hx - nx * 0.2 - Math.cos(na) * 0.18, hy - ny * 0.2 - Math.sin(na) * 0.18, m1[0], m1[1]);
        for (let i = 0; i <= 6; i++) { const t = i / 6, x = mix(m1[0], m0[0] + 0.02, t), y = mix(m1[1], m0[1] - 0.02, t); mane.lineTo(x + 0.06 + 0.02 * (i % 2), y - 0.045 - 0.03 * (i % 2)); }
        mane.lineTo(m0[0] + 0.05, m0[1]);
        mane.closePath();
        g.fillStyle = sil || c.mane; g.globalAlpha *= sil ? 1 : 0.92; g.fill(mane); g.globalAlpha /= sil ? 1 : 0.92;
        if (!sil) { g.fillStyle = c.mane; disc(g, -0.64, 0.86 + b, 0.07, 0.12, 0.25); }     // the white rump
        g.fillStyle = col('coat'); disc(g, -0.7, 0.93 + b, 0.06, 0.035, -1.1);         // the short tail
        // The head: long, the muzzle deep and blunt.
        const head = new Path2D();
        head.moveTo(...H(-0.05, 0.075));
        head.quadraticCurveTo(...H(0.08, 0.095), ...H(0.2, 0.065));
        head.quadraticCurveTo(...H(0.33, 0.05), ...H(0.4, 0.035));
        head.quadraticCurveTo(...H(0.43, 0.0), ...H(0.4, -0.04));
        head.quadraticCurveTo(...H(0.3, -0.07), ...H(0.15, -0.08));
        head.quadraticCurveTo(...H(-0.03, -0.09), ...H(-0.06, -0.03));
        head.closePath();
        g.fillStyle = col('coat'); g.fill(head);
        // Ears: short, out to the side.
        g.fillStyle = col('coat'); disc(g, ...H(-0.03, 0.09), 0.055, 0.025, ha + 1.9);
        if (!sil) {
            g.fillStyle = c.mane; disc(g, ...H(0.33, -0.035), 0.06, 0.03, ha);              // the pale muzzle
            g.fillStyle = c.dark; disc(g, ...H(0.4, 0.0), 0.03, 0.028, ha);                // the nose
            disc(g, ...H(0.1, 0.035), 0.017, 0.014, ha);                                     // the eye
        }
        antlers(false);
        leg(P.legs.nh, HIND, col('legs')); leg(P.legs.nf, FORE, col('legs'));
    }

    // A raccoon: hunched, the back arching high over the hips and falling to
    // the shoulders; grizzled grey; a thick tail ringed dark; a broad face
    // with full cheeks, the black mask across the eyes, a white brow and
    // muzzle, a pointed snout, small round pale-rimmed ears; short dark legs.
    function drawRaccoon(g, P, c, sil, px1) {
        const col = k => sil || c[k], b = P.bob, r = P.roll, th = P.th, [vx, vy] = P.pv;
        const limb = (L, colour) => {
            g.fillStyle = colour;
            if (L.fore) { segment(g, L.root, L.knee, 0.07, 0.045, px1); segment(g, L.knee, L.ankle, 0.045, 0.032, px1); segment(g, L.ankle, L.hoof, 0.03, 0.026, px1); }
            else { segment(g, L.root, L.knee, 0.085, 0.05, px1); segment(g, L.knee, L.ankle, 0.05, 0.034, px1); segment(g, L.ankle, L.heel, 0.034, 0.028, px1); segment(g, L.heel, L.hoof, 0.028, 0.024, px1); }
        };
        limb(P.legs.fh, col('dark')); limb(P.legs.ff, col('dark'));
        g.save();
        g.translate(vx, vy); g.rotate(th); g.translate(-vx, -vy);
        // The tail, ringed: out behind and down, resting on the snow when it stands.
        const tp = [[-0.21, 0.215 + b + r], [-0.31, 0.2 + b], [-0.4, 0.165 + b], [-0.47, 0.115 + b]];
        const tw = 0.078;
        g.lineCap = 'round'; g.lineJoin = 'round';
        g.strokeStyle = col('coat'); g.lineWidth = tw;
        g.beginPath(); g.moveTo(...tp[0]); g.bezierCurveTo(...tp[1], ...tp[2], ...tp[3]); g.stroke();
        if (!sil) {
            const at = t => { const m = 1 - t; return [0, 1].map(i => m * m * m * tp[0][i] + 3 * m * m * t * tp[1][i] + 3 * m * t * t * tp[2][i] + t * t * t * tp[3][i]); };
            g.lineCap = 'butt'; g.strokeStyle = c.ring; g.lineWidth = tw * 1.02;
            for (const t0 of [0.22, 0.42, 0.62, 0.8, 0.95]) { const p0 = at(t0), p1 = at(Math.min(1, t0 + 0.085)); g.beginPath(); g.moveTo(...p0); g.lineTo(...p1); g.stroke(); }
            g.lineCap = 'round';
        }
        const body = new Path2D();
        const [hx, hy] = (() => { const cs = Math.cos(-th), sn = Math.sin(-th), dx = P.head[0] - vx, dy = P.head[1] - vy; return [vx + dx * cs - dy * sn, vy + dx * sn + dy * cs]; })();
        body.moveTo(0.09, 0.2 + b);
        body.bezierCurveTo(0.03, 0.24 + b, -0.02, 0.29 + b + r * 0.5, -0.08, 0.295 + b + r);        // up to the hump over the hips
        body.bezierCurveTo(-0.15, 0.3 + b + r, -0.21, 0.27 + b + r, -0.235, 0.21 + b + r);
        body.bezierCurveTo(-0.255, 0.16 + b, -0.24, 0.1 + b, -0.19, 0.075 + b);                    // the haunch
        body.bezierCurveTo(-0.12, 0.06 + b, 0.0, 0.065 + b, 0.07, 0.075 + b);                      // the belly, shaggy
        body.bezierCurveTo(0.13, 0.085 + b, 0.17, 0.11 + b, 0.18, 0.14 + b);                       // the chest
        body.quadraticCurveTo(hx - 0.03, hy - 0.07, hx - 0.01, hy - 0.04);
        body.lineTo(hx - 0.02, hy + 0.04);
        body.quadraticCurveTo(hx - 0.06, hy + 0.04, 0.09, 0.2 + b);
        body.closePath();
        body.moveTo(-0.06, 0.16 + b + r * 0.6); body.ellipse(-0.14, 0.16 + b + r * 0.6, 0.085, 0.1, 0.1, 0, TAU);
        g.fillStyle = col('coat'); g.fill(body);
        // Shag along the belly and the back of the haunch.
        g.beginPath();
        for (let i = 0; i < 8; i++) { const x = -0.17 + i * 0.03, y = 0.07 + b; g.moveTo(x - 0.014, y + 0.01); g.lineTo(x + 0.002, y - 0.014 - (i % 2) * 0.006); g.lineTo(x + 0.015, y + 0.01); }
        g.fill();
        if (!sil) {
            tone(g, body, 0.3 + b, 0.07 + b, c.back, c.belly, sil);
            const gr = g.createRadialGradient(-0.1, 0.25 + b, 0, -0.1, 0.25 + b, 0.13);
            gr.addColorStop(0, c.sheen); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fill(body);
        }
        g.restore();
        // The head: a round skull, full cheeks, the snout tapering to the nose.
        const ha = P.hAng, hu = Math.cos(ha), hv = Math.sin(ha), qx = -hv, qy = hu;
        const [wx, wy] = P.head, Hd = (al, sd) => [wx + hu * al + qx * sd, wy + hv * al + qy * sd];
        g.fillStyle = col('far'); disc(g, ...Hd(0.0, 0.058), 0.017, 0.019);                        // the far ear
        const head = new Path2D();
        head.moveTo(...Hd(-0.04, -0.03));
        head.quadraticCurveTo(...Hd(-0.055, 0.04), ...Hd(0.0, 0.055));
        head.quadraticCurveTo(...Hd(0.05, 0.06), ...Hd(0.07, 0.035));
        head.quadraticCurveTo(...Hd(0.1, 0.02), ...Hd(0.125, 0.01));
        head.quadraticCurveTo(...Hd(0.132, -0.002), ...Hd(0.12, -0.01));
        head.quadraticCurveTo(...Hd(0.08, -0.025), ...Hd(0.05, -0.045));
        head.quadraticCurveTo(...Hd(0.0, -0.062), ...Hd(-0.04, -0.03));                             // the cheek ruff
        head.closePath();
        g.fillStyle = col('coat'); g.fill(head);
        g.fillStyle = col('coat'); disc(g, ...Hd(-0.012, 0.06), 0.02, 0.022);                       // the near ear
        if (!sil) {
            g.fillStyle = c.white;
            disc(g, ...Hd(-0.012, 0.064), 0.021, 0.008, ha);                                        // its pale rim
            disc(g, ...Hd(0.045, 0.034), 0.03, 0.009, ha + 0.1);                                    // the white brow
            disc(g, ...Hd(0.09, -0.012), 0.032, 0.014, ha);                                         // the white muzzle
            disc(g, ...Hd(0.0, -0.035), 0.03, 0.016, ha - 0.4);                                     // the pale cheek
            g.fillStyle = c.dark;
            const mask = new Path2D();                                                              // the mask across the eye
            const m = [Hd(0.085, 0.012), Hd(0.05, 0.03), Hd(0.0, 0.018), Hd(-0.03, -0.012), Hd(0.0, -0.01), Hd(0.05, -0.006)];
            mask.moveTo(...m[0]); for (const p of m.slice(1)) mask.lineTo(...p); mask.closePath(); g.fill(mask);
            disc(g, ...Hd(0.126, 0.0), 0.011, 0.01, ha);                                            // the nose
            if (c.eye) { g.fillStyle = c.eye; disc(g, ...Hd(0.052, 0.012), 0.006, 0.006); }
        }
        limb(P.legs.nh, col('dark')); limb(P.legs.nf, col('dark'));
    }

    // A red squirrel: a body that arches and stretches as it bounds, white
    // below; a round head, a big dark eye, ear tufts; long hind legs and
    // small forepaws; the big bushy tail as long again as the body.
    function drawSquirrel(g, P, c, sil, px1) {
        const col = k => sil || c[k];
        g.lineCap = 'round'; g.lineJoin = 'round';
        // The tail first (behind): a plume, narrow at the root, widest past
        // its middle, its long hairs fanning out on both sides, the fringe lighter.
        const T = P.tail, n = T.length - 1, at = u => { const f = u * n, i = Math.min(n - 1, Math.floor(f)), t = f - i; return [mix(T[i][0], T[i + 1][0], t), mix(T[i][1], T[i + 1][1], t)]; };
        const R = LoneLogic.rng(41);
        const width = u => 0.012 + 0.036 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.15 + u * 0.95)), 0.6);
        // The hairs: short strokes out from the core, swept toward the tip.
        g.lineCap = 'round';
        for (const pass of sil ? [0] : [0, 1]) {
            g.strokeStyle = pass ? c.fringe : col('tail');
            g.globalAlpha *= pass ? 0.5 : 0.85;
            for (let j = 0; j < 140; j++) {
                const u = 0.06 + R() * 0.94, p = at(u), q = at(Math.min(1, u + 0.03)), ang = Math.atan2(q[1] - p[1], q[0] - p[0]), side = j % 2 ? 1 : -1;
                const w = width(u) * (pass ? 1.05 : 0.95) * (0.8 + R() * 0.4), a2 = ang + side * (1.0 + R() * 0.35);
                g.lineWidth = Math.max(px1 * 0.8, pass ? 0.004 : 0.007);
                g.beginPath(); g.moveTo(...p); g.lineTo(p[0] + Math.cos(a2) * w, p[1] + Math.sin(a2) * w); g.stroke();
            }
            g.globalAlpha /= pass ? 0.5 : 0.85;
        }
        g.fillStyle = col('tail');
        for (let j = 0; j <= 24; j++) { const u = j / 24, p = at(u); disc(g, p[0], p[1], width(u) * 0.88, width(u) * 0.88); }
        // Far legs.
        g.fillStyle = col('far');
        segment(g, P.shoulder, P.elbow, 0.022, 0.014, px1); segment(g, P.elbow, P.fore, 0.014, 0.011, px1);
        segment(g, P.hip, P.knee, 0.04, 0.02, px1); segment(g, P.knee, P.heel, 0.02, 0.014, px1); segment(g, P.heel, P.toe, 0.014, 0.012, px1);
        // The body: a soft sausage along the arched spine, the haunch round.
        const body = new Path2D(); body.moveTo(...P.hip); body.quadraticCurveTo(...P.mid, ...P.shoulder);
        g.strokeStyle = col('coat'); g.lineWidth = 0.066; g.stroke(body);
        g.fillStyle = col('coat'); disc(g, P.hip[0] - 0.005, P.hip[1] - 0.004, 0.04, 0.036); disc(g, P.shoulder[0], P.shoulder[1] - 0.004, 0.03, 0.03);
        if (!sil) {
            // White belly and chest: a lighter stroke along the underside.
            const dx = P.shoulder[0] - P.hip[0], dy = P.shoulder[1] - P.hip[1], l = Math.hypot(dx, dy) || 1, ox = dy / l * 0.022, oy = -dx / l * 0.022;
            const belly = new Path2D(); belly.moveTo(P.hip[0] + ox * 0.6 + 0.01, P.hip[1] + oy * 0.6); belly.quadraticCurveTo((P.hip[0] + P.shoulder[0]) / 2 + ox, (P.hip[1] + P.shoulder[1]) / 2 + oy, P.shoulder[0] + ox * 0.8 + 0.008, P.shoulder[1] + oy * 0.8);
            g.strokeStyle = c.belly; g.lineWidth = 0.022; g.stroke(belly);
        }
        // The head.
        const ha = P.hAng, hu = Math.cos(ha), hv = Math.sin(ha), qx = -hv, qy = hu, [hx, hy] = P.head;
        const Hd = (al, sd) => [hx + hu * al + qx * sd, hy + hv * al + qy * sd];
        g.fillStyle = col('coat');
        segment(g, P.shoulder, Hd(0, 0), 0.05, 0.04, px1);
        disc(g, ...Hd(0.012, 0.004), 0.03, 0.025, ha);
        disc(g, ...Hd(0.04, -0.004), 0.017, 0.014, ha);                                           // the snout
        // Ears with winter tufts.
        g.fillStyle = col('tuft');
        const e = Hd(-0.008, 0.026); g.beginPath(); g.moveTo(e[0] - 0.008, e[1]); g.lineTo(...Hd(-0.016, 0.06)); g.lineTo(...Hd(-0.004, 0.058)); g.lineTo(e[0] + 0.01, e[1]); g.closePath(); g.fill();
        if (!sil) {
            g.fillStyle = c.belly; disc(g, ...Hd(0.022, -0.016), 0.016, 0.008, ha);                  // the white throat
            g.fillStyle = c.dark; disc(g, ...Hd(0.022, 0.009), 0.0065, 0.0065);                     // the eye
            disc(g, ...Hd(0.055, -0.002), 0.004, 0.004);                                            // the nose
        }
        // Near legs: the long hind foot flat on the snow, the small forepaw.
        g.fillStyle = col('coat');
        segment(g, P.hip, P.knee, 0.044, 0.022, px1); segment(g, P.knee, P.heel, 0.02, 0.014, px1); segment(g, P.heel, P.toe, 0.014, 0.012, px1);
        segment(g, P.shoulder, P.elbow, 0.024, 0.015, px1); segment(g, P.elbow, P.fore, 0.015, 0.011, px1);
    }

    // ---- Prints ----------------------------------------------------------------------------------

    // A print at screen (x, y), s px per metre, seen low across the snow
    // (squashed in depth). Colour and alpha are set by the caller.
    function drawPrint(g, p, x, y, s) {
        const fs = 0.38, d = p.dir || 1;
        const e = (cx, cy, rx, ry) => { g.beginPath(); g.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.4, ry), 0, 0, TAU); g.fill(); };
        switch (p.kind) {
            case 'reindeer':
                // Broad, cloven, round: two crescents side by side.
                e(x - 0.035 * s, y, 0.04 * s, 0.07 * s * fs); e(x + 0.035 * s, y, 0.04 * s, 0.07 * s * fs);
                break;
            case 'fox':
                if (p.crater) {
                    // Where it dived: a hole in the snow, its far wall in shadow, thrown snow about it.
                    e(x, y, 0.2 * s, 0.13 * s * fs);
                    const a = g.globalAlpha; g.globalAlpha = a * 0.5; e(x - d * 0.12 * s, y + 0.02 * s, 0.13 * s, 0.07 * s * fs); g.globalAlpha = a;
                } else e(x, y, 0.035 * s, 0.045 * s * fs);
                break;
            case 'raccoon':
                // A little hand: the palm and five fingers spread.
                e(x, y, 0.025 * s, 0.03 * s * fs);
                for (let i = -2; i <= 2; i++) e(x + d * 0.03 * s, y + i * 0.012 * s * fs * 2, 0.007 * s, 0.006 * s * fs);
                break;
            case 'squirrel':
                // Small: the hind long, the fore round.
                e(x, y, (p.fore ? 0.012 : 0.022) * s, 0.012 * s * fs);
                break;
            default:
                e(x, y, 0.04 * s, 0.04 * s * fs);
        }
    }

    return { KINDS, EXTENT, HOURS, ALBEDO, VISITS, POUNCE, nextVisit, pickKind, make, step, pose, sprite, drawPrint, colours, squirrelFeet, extent };
})();
