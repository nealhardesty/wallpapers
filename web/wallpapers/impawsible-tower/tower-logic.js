// ============================================================================
// Im-paw-sible Tower: the pure parts (SPEC §10.49)
//
// Everything here runs without a DOM, so the unit tests can drive it:
//   - the cast as data: heroes' moves, villains, rooms, treats
//   - physics: one body (the hero) on one-way platforms and climbables
//   - hazards: rolling, bouncing, dropping, flying, patrolling, lying about
//   - levels: handcrafted recipes laid out at any size, a seeded generator,
//     and a repair pass, so every level can be finished
//   - the planner: a route over platforms, climbables and jumps, using each
//     hero's real jump arc, which the autoplay follows and the tests verify
//
// Units are game pixels (8 to a tile), y grows downward, time in seconds.
// The game (tower-game.js) steps all of this at a fixed 60 Hz.
// ============================================================================

const TowerLogic = (() => {
    'use strict';

    const TITLE = 'Im-paw-sible Tower';   // the in-game name; the catalog has the menu's
    const STEP = 1 / 60;
    const G = 600;                 // gravity, px/s²
    const FLOOR_GAP = 42;          // nominal distance between floors
    const TOP_ROOM = 40;           // room above the top floor for the villain and its bubble
    const HERO_W = 7, HERO_H = 10; // the hero's hitbox

    // ---- Random numbers: a tiny seedable generator, state kept as a number --------------
    function mulberry(seed) {
        let a = seed >>> 0;
        const next = () => {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        next.state = () => a;
        return next;
    }
    // One step of the same generator over a number held on an object (hazards)
    function rnd(o) {
        o.s = (o.s + 0x6D2B79F5) >>> 0;
        let t = o.s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

    // ---- Heroes ------------------------------------------------------------------------
    // A shared move set, tuned per hero. Keys are Pixel Quest's hero keys, so
    // any of QuestArt.HEROES can play; heroes not listed get BASE scaled by
    // their Quest speed.
    //   run, climb   px/s          jump    height of a jump, px
    //   airRun       steering speed in the air (the frog leaps far)
    //   gScale       gravity (the astronaut floats)
    //   hover        seconds held at the top of a jump (the robot)
    //   flutter      the fastest it falls, px/s (the duck), so no fall stuns it
    //   slide        belly-slides down slopes (the penguin)
    //   safeFall     the longest fall without seeing stars
    //   push         knocks small hazards aside (the chonker)
    //   shrug        hits it shrugs off each stage (the Maine Coon)
    const BASE = { run: 56, climb: 38, jump: 24, airRun: 0, gScale: 1, hover: 0, flutter: 0, slide: false, safeFall: 30, push: false, shrug: 0 };
    const MOVES = {
        cat: { run: 62, climb: 42, jump: 30, safeFall: 54, note: 'jumps high, lands softly, drops a floor without a wobble' },
        chonker: { run: 48, climb: 32, jump: 16, safeFall: 26, push: true, note: 'short hops, but body-checks small hazards aside' },
        coon: { run: 50, climb: 34, jump: 38, safeFall: 30, shrug: 1, note: 'slower, a tall jump, shrugs off one hit a stage' },
        frog: { run: 54, jump: 28, airRun: 96, note: 'leaps a long way' },
        robot: { run: 52, jump: 22, hover: 0.45, airRun: 64, note: 'hovers at the top of a jump' },
        duck: { run: 50, jump: 22, flutter: 46, airRun: 52, safeFall: 9999, note: 'flutters down gently' },
        penguin: { run: 46, jump: 18, slide: true, note: 'belly-slides down slopes' },
        astronaut: { run: 52, jump: 36, gScale: 0.42, airRun: 50, safeFall: 9999, note: 'floaty low-gravity jumps' },
        bunny: { run: 62, jump: 34, note: 'springy' },
        dog: { run: 66, jump: 24, note: 'zooms' },
        cow: { run: 46, climb: 30, jump: 18, push: true, note: 'unstoppable, gently' },
        ninja: { run: 64, jump: 30, safeFall: 50, note: 'lands silently' },
        slime: { run: 44, jump: 26, safeFall: 9999, note: 'goes splat, harmlessly' },
        bear: { run: 50, climb: 44, jump: 20, push: true, note: 'a strong climber' },
        moose: { run: 52, jump: 22, push: true },
        marmot: { run: 60, jump: 26 },
        otter: { run: 58, jump: 24, slide: true, note: 'slides like it is a river' },
        wizard: { run: 52, jump: 24, flutter: 70, safeFall: 9999, note: 'floats down on a little magic' },
    };
    const CATS = ['cat', 'chonker', 'coon'];

    function moves(key, questSpeed = 1) {
        const m = { ...BASE, ...(MOVES[key] || { run: Math.round(BASE.run * questSpeed) }) };
        m.g = G * m.gScale;
        m.jumpV = Math.sqrt(2 * m.g * m.jump);
        if (!m.airRun) m.airRun = m.run;
        m.key = key;
        return m;
    }

    // The hero pool: Cats (default), Everyone, or one hero.
    function heroPool(setting, allKeys) {
        if (setting === 'cats' || !setting) return CATS.slice();
        if (setting === 'everyone') return allKeys.slice();
        return allKeys.includes(setting) ? [setting] : CATS.slice();
    }

    // ---- Treats ------------------------------------------------------------------------
    // What the villain took, as each hero sees it. Names map to sprites in
    // tower-art.js (or a Quest icon, prefixed 'icon:'). No brand names.
    const TREATS = {
        cats: ['fishcracker', 'tuna', 'tube', 'salmon', 'catnipmouse', 'icon:fish'],
        fishy: ['icon:fish', 'tuna', 'fishcracker', 'salmon'],
        bunny: ['carrot', 'carrot', 'icon:acorn', 'lettuce'],
        robot: ['icon:bolt', 'battery', 'icon:bolt', 'nut'],
        cow: ['hay', 'icon:milk', 'hay', 'clover'],
        dog: ['icon:bone', 'biscuit', 'icon:bone', 'sausage'],
        duck: ['icon:bread', 'peas', 'icon:bread'],
        frog: ['icon:bug', 'icon:bug', 'fly'],
        nutty: ['icon:acorn', 'honey', 'berries'],
        sweet: ['icon:candy', 'cookie', 'cupcake'],
        shiny: ['icon:star', 'icon:gem', 'icon:coin', 'cookie'],
    };
    function treatsFor(heroKey, currency) {
        if (CATS.includes(heroKey)) return TREATS.cats;
        if (heroKey === 'penguin' || heroKey === 'otter') return TREATS.fishy;
        if (TREATS[heroKey]) return TREATS[heroKey];
        if (['bear', 'moose', 'marmot', 'mushroom'].includes(heroKey)) return TREATS.nutty;
        if (heroKey === 'pumpkin') return TREATS.sweet;
        if (currency === 'fish') return TREATS.fishy;
        return TREATS.shiny;
    }
    // Who each treat brings along. Any of Quest's single companions may come.
    const FRIEND_FOR = {
        fishcracker: ['kittenOrange', 'kittenGray', 'kittenTux', 'kittenBuff', 'kittenCalico'],
        tuna: ['kittenBlack', 'kittenWhite', 'kittenSiamese', 'kittenCow', 'kittenTortie'],
        salmon: ['coonKitten', 'coonSilver', 'coonRed', 'coonSmoke', 'otter'],
        catnipmouse: ['mouse', 'mouse', 'hedgehog'],
        carrot: ['bunny', 'piglet', 'snail'], lettuce: ['snail', 'speedy', 'ladybug'],
        hay: ['calf', 'calfJersey', 'calfStrawberry', 'piglet'], clover: ['bee', 'ladybug', 'calf'],
        'icon:milk': ['calf', 'kittenWhite', 'piglet'],
        'icon:bolt': ['drone', 'drone', 'firefly'], battery: ['drone', 'firefly'], nut: ['drone', 'crab'],
        'icon:bone': ['puppy', 'puppy', 'wombat'], biscuit: ['puppy', 'hedgehog'], sausage: ['puppy', 'piglet'],
        'icon:bread': ['chick', 'bird', 'chick'], peas: ['chick', 'bird'],
        'icon:bug': ['froggy', 'axolotl', 'firefly'], fly: ['froggy', 'bee'],
        'icon:acorn': ['marmot', 'hedgehog', 'owl', 'moose'], honey: ['bee', 'wombat'], berries: ['bird', 'owl', 'hedgehog'],
        'icon:candy': ['ghost', 'bat', 'babyslime'], cookie: ['mouse', 'babyslime', 'ghost'], cupcake: ['fairy', 'dragon'],
        'icon:star': ['star', 'fairy', 'dragon'], 'icon:gem': ['babyslime', 'crab', 'jelly'], 'icon:coin': ['dragon', 'crab', 'owl'],
        'icon:fish': ['kittenOrange', 'otter', 'crab', 'jelly'], tube: ['kittenGray', 'chick', 'kittenBuff'],
    };
    const ANY_FRIEND = ['kittenOrange', 'chick', 'mouse', 'bunny', 'hedgehog', 'snail', 'speedy', 'bird', 'puppy', 'froggy', 'owl', 'axolotl', 'dragon', 'crab', 'ladybug', 'bee', 'babyslime', 'ghost', 'jelly', 'wombat', 'marmot'];
    function friendFor(treat, r) {
        return r() < 0.75 && FRIEND_FOR[treat] ? pick(r, FRIEND_FOR[treat]) : pick(r, ANY_FRIEND);
    }

    // ---- Villains ----------------------------------------------------------------------
    // spawn: [hazard, weight]; every: seconds between throws at Normal.
    // home: the room it favours when a game tours the house; months: only
    // in rotation then (0 = January), though the setting can pick it any time.
    const VILLAINS = {
        trashpanda: {
            name: 'The Suspicious Trash Panda', short: 'TRASH PANDA', every: 2.6,
            spawn: [['can', 5], ['peel', 1], ['lid', 1.2]],
            taunts: ['NOTHING TO SEE HERE.', 'I FOUND THESE. FAIR AND SQUARE.', 'FINDERS KEEPERS!', 'THIS IS NOT A MASK. IT IS MY FACE.', 'HAVE A CAN. HAVE SEVERAL.'],
            intro: 'THE SUSPICIOUS TRASH PANDA HAS THE TREATS!',
            flee: 'PUTS ON A FAKE MOUSTACHE AND TIPTOES AWAY',
            gag: 'disguise',
        },
        vacuumort: {
            name: 'Lord Vacuumort', short: 'LORD VACUUMORT', every: 2.4,
            spawn: [['dust', 5], ['henchvac', 1]],
            taunts: ['I SHALL HOOVER EVERY CRUMB!', 'RESISTANCE IS DUST.', 'BEEP. BOOP. MINE.', 'MY HENCH-VAC WILL DEAL WITH YOU.', 'SUCTION: MAXIMUM!'],
            intro: 'LORD VACUUMORT HAS SUCKED UP THE TREATS!',
            flee: 'LOW BATTERY... BEEPS SADLY ALL THE WAY TO ITS DOCK',
            gag: 'battery',
        },
        crumbsworth: {
            name: 'Count Crumbsworth', short: 'COUNT CRUMBSWORTH', every: 3,
            spawn: [['cheese', 4], ['crumbs', 2]],
            taunts: ['HOW FRIGHTFULLY COMMON.', 'A CHEESE WHEEL FOR THE PEASANT!', 'MIND THE CRUMBS, DARLING.', 'I DINE ALONE.', 'MONOCLE: ADJUSTED.'],
            intro: 'COUNT CRUMBSWORTH REQUISITIONS THE TREATS!',
            flee: 'DROPS HIS MONOCLE AND ROLLS OFF ON A CHEESE WHEEL',
            gag: 'monocle',
        },
        sockgoblin: {
            name: 'The Sock Goblin', short: 'SOCK GOBLIN', every: 2.6,
            spawn: [['sockball', 4], ['stinksock', 1]],
            taunts: ['WHERE DO SOCKS GO? HERE!', 'NO PAIRS ALLOWED.', 'SMELL THIS!', 'HEE HEE HEE.', 'ONE SOCK. ALWAYS ONE SOCK.'],
            intro: 'THE SOCK GOBLIN STUFFED THE TREATS IN A SOCK!',
            flee: 'TURNS INSIDE OUT AND FLOPS AWAY, JUST A SOCK',
            gag: 'insideout',
        },
        squirrel: {
            name: 'A Very Rude Squirrel', short: 'RUDE SQUIRREL', every: 2.2,
            spawn: [['acorn', 5], ['shells', 1]],
            taunts: ['PBBBBT!', 'NUTS TO YOU!', 'CHITTER CHITTER (RUDE)', 'NYEH NYEH!', 'I BURIED YOUR SNACKS. SOMEWHERE.'],
            intro: 'A VERY RUDE SQUIRREL HAS BURIED THE TREATS!',
            flee: 'BLOWS A RASPBERRY AND LEAPS OUT THE WINDOW',
            gag: 'raspberry',
        },
        magpie: {
            name: 'The Magpie Marauder', short: 'MAGPIE MARAUDER', every: 2.8,
            spawn: [['bauble', 3], ['swoop', 1.4], ['cap', 2]],
            taunts: ['SHINY! MINE!', 'CAW. CAW. KEEPS.', 'ALL THAT GLITTERS IS MINE.', 'OOH, WHAT IS THAT? ALSO MINE.', 'FINDERS. KEEPERS. CAW.'],
            intro: 'THE MAGPIE MARAUDER FLEW OFF WITH THE TREATS!',
            flee: 'SPOTS SOMETHING SHINIER AND FLAPS AWAY',
            gag: 'shiny',
        },
        bunnyking: {
            name: 'The Dust Bunny King', short: 'DUST BUNNY KING', every: 3,
            spawn: [['bigdust', 4], ['dust', 1.5]],
            taunts: ['KNEEL BEFORE THE FLUFF!', 'UNDER THE SOFA I REIGN!', 'MY SUBJECTS MULTIPLY.', 'ACHOO! ROYALLY.', 'ALL HAIL THE LINT.'],
            intro: 'THE DUST BUNNY KING CLAIMS THE TREATS!',
            flee: 'A DRAFT BLOWS HIM APART. THE CROWN GOES CLINK.',
            gag: 'poof',
        },
        quackers: {
            name: 'Captain Quackers', short: 'CAPTAIN QUACKERS', every: 2.6, home: 'bathroom',
            spawn: [['cannonbubble', 4], ['soap', 1.6]],
            taunts: ['ARR! QUACK!', 'FIRE THE BUBBLES!', 'YE BE WALKIN\' THE PLANK. THE SOAP PLANK.', 'SQUEAK SQUEAK, LANDLUBBER!', 'X MARKS THE SNACKS.'],
            intro: 'CAPTAIN QUACKERS HAS PLUNDERED THE TREATS!',
            flee: 'SPRINGS A LEAK AND SINKS, SQUEAKING, OUT OF SIGHT',
            gag: 'sink',
        },
        toaster: {
            name: 'The Toaster Tyrant', short: 'TOASTER TYRANT', every: 2.5, home: 'kitchen',
            spawn: [['toast', 4], ['jam', 1.4]],
            taunts: ['ALL BOW TO THE TOAST!', 'YOU ARE TOAST. LITERALLY.', 'SETTING: TYRANNICAL.', 'POP! POP! POP!', 'JAM SIDE DOWN, ALWAYS.'],
            intro: 'THE TOASTER TYRANT HAS SEIZED THE TREATS!',
            flee: 'POPS ITSELF UP AND OUT, SPRING AND ALL',
            gag: 'popup',
        },
        wobble: {
            name: 'Baron von Wobble', short: 'BARON VON WOBBLE', every: 2.8, home: 'pantry',
            spawn: [['jelly', 4], ['jam', 1]],
            taunts: ['I DO NOT WOBBLE. I QUIVER WITH MENACE.', 'SET IN MY WAYS!', 'BOING-OING-OING.', 'A JELLY FOR EVERY OCCASION.', 'STAND STILL. I CANNOT.'],
            intro: 'BARON VON WOBBLE HAS WOBBLED OFF WITH THE TREATS!',
            flee: 'WOBBLES SO HARD HE WOBBLES RIGHT OFF THE SHELF',
            gag: 'wobble',
        },
        gnome: {
            name: 'The Garden Gnome General', short: 'GNOME GENERAL', every: 2.6, home: 'greenhouse',
            spawn: [['pot', 4], ['droplet', 2]],
            taunts: ['TROOPS! TO THE POTS!', 'HUP, TWO, THREE, FOUR!', 'I OUTRANK YOU, CAT.', 'RETREAT IS NOT IN MY VOCABULARY.', 'ATTENTION! WATERING CAN!'],
            intro: 'THE GARDEN GNOME GENERAL HAS CAPTURED THE TREATS!',
            flee: 'FREEZES. JUST A GARDEN ORNAMENT. THEN TIPTOES OFF.',
            gag: 'statue',
        },
        grumbleton: {
            name: 'Lord Grumbleton', short: 'LORD GRUMBLETON', every: 2.7, home: 'livingroom',
            spawn: [['steam', 3], ['sugar', 3]],
            taunts: ['HARRUMPH.', 'I AM STEAMING MAD!', 'ONE LUMP OR TWO? BOTH. AT YOU.', 'SHORT AND STOUT AND FURIOUS.', 'NOT MY CUP OF TEA, YOU.'],
            intro: 'LORD GRUMBLETON IS SITTING ON THE TREATS!',
            flee: 'WHISTLES HIMSELF INTO A HUFF AND STEAMS AWAY',
            gag: 'boil',
        },
        mothington: {
            name: 'Madame Mothington', short: 'MADAME MOTHINGTON', every: 2.8, home: 'attic',
            spawn: [['loopmoth', 3], ['dustcloud', 2]],
            taunts: ['DARLING, THOSE ARE MY TREATS.', 'I SIMPLY ADORE A CARDIGAN.', 'FLUTTER, FLUTTER, DEAR.', 'OH! A LAMP! ...WHERE WAS I?', 'MIND THE DUST, DARLING.'],
            intro: 'MADAME MOTHINGTON HAS FLUTTERED OFF WITH THE TREATS!',
            flee: 'SEES A LAMP AND FORGETS EVERYTHING',
            gag: 'lamp',
        },
        nutcracker: {
            name: 'The Naughty Nutcracker', short: 'NAUGHTY NUTCRACKER', every: 2.4, months: [11],
            spawn: [['walnut', 5], ['shells', 1]],
            taunts: ['CLACK! CLACK!', 'I CRACK NUTS. AND SNACKS.', 'ON THE NAUGHTY LIST AND PROUD.', 'LEFT, RIGHT, CLACK!', 'NUTS FOR EVERYONE! AT SPEED!'],
            intro: 'THE NAUGHTY NUTCRACKER HAS CRACKED OPEN THE TREATS!',
            flee: 'MARCHES OFF IN A HUFF. LEFT, RIGHT, CLACK.',
            gag: 'march',
        },
        slush: {
            name: 'Sir Slush the Snowman', short: 'SIR SLUSH', every: 2.6, months: [11, 0],
            spawn: [['snowball', 5], ['droplet', 1]],
            taunts: ['CHILL OUT.', 'SNOW WAY YOU GET THESE!', 'ICE TO MEET YOU.', 'I HAVE A HEART OF... SNOW.', 'IT IS GETTING WARM IN HERE...'],
            intro: 'SIR SLUSH THE SNOWMAN HAS FROZEN THE TREATS!',
            flee: 'MELTS INTO A PUDDLE. A CARROT AND TWO COALS REMAIN.',
            gag: 'melt',
        },
        jester: {
            name: 'The Jack-o\'-Lantern Jester', short: 'PUMPKIN JESTER', every: 2.4, months: [9], home: 'toybox',
            spawn: [['candycorn', 5], ['pea', 1]],
            taunts: ['TRICK! ALSO TRICK!', 'HEE HEE HO HO!', 'CANDY CORN FOR ALL!', 'I AM THE GOURD OF MISCHIEF.', 'JINGLE JANGLE, CATCH ME!'],
            intro: 'THE JACK-O\'-LANTERN JESTER HAS TRICKED YOU OUT OF THE TREATS!',
            flee: 'CARTWHEELS AWAY IN A JINGLE OF BELLS',
            gag: 'cartwheel',
        },
    };
    const VILLAIN_ORDER = Object.keys(VILLAINS);
    // The villains in rotation this month: everyone, and the seasonal ones in season
    const villainsFor = month => VILLAIN_ORDER.filter(k => !VILLAINS[k].months || VILLAINS[k].months.includes(month));

    // ---- Hazards -----------------------------------------------------------------------
    //   m    motion: roll, bounce, drop, fly, patrol, peel, rise
    //   r    radius     v  speed     eff  bonk (a life), slip, sneeze, none
    //   small: the chonker knocks it aside      climb: may come down a climbable
    const HAZARDS = {
        can: { m: 'roll', r: 4, v: 46, eff: 'bonk', small: true, climb: 0.3 },
        peel: { m: 'peel', r: 3, eff: 'slip', life: 9 },
        lid: { m: 'fly', r: 5, v: 70, eff: 'bonk', boomerang: true },
        dust: { m: 'roll', r: 4, v: 40, eff: 'bonk', small: true, climb: 0.25 },
        bigdust: { m: 'roll', r: 5, v: 34, eff: 'bonk', split: true, climb: 0.15 },
        henchvac: { m: 'patrol', r: 5, v: 30, eff: 'bonk', life: 18, one: true },
        cheese: { m: 'roll', r: 6, v: 32, eff: 'bonk', climb: 0.1 },
        crumbs: { m: 'drop', r: 3, v: 0, eff: 'sneeze', rest: 0 },
        sockball: { m: 'bounce', r: 4, v: 38, bounce: 150, eff: 'bonk', small: true },
        stinksock: { m: 'fly', r: 5, v: 26, eff: 'sneeze', wobble: 6 },
        acorn: { m: 'bounce', r: 3, v: 52, bounce: 120, eff: 'bonk', small: true },
        shells: { m: 'peel', r: 3, eff: 'slip', life: 8 },
        bauble: { m: 'drop', r: 4, eff: 'bonk', shatter: true },
        swoop: { m: 'fly', r: 6, v: 90, eff: 'bonk', dive: true },
        cap: { m: 'roll', r: 3, v: 50, eff: 'bonk', small: true, climb: 0.3 },
        // The rooms' own
        pea: { m: 'roll', r: 2, v: 36, eff: 'slip', small: true, climb: 0.2 },
        book: { m: 'drop', r: 5, eff: 'bonk', rest: 1.2 },
        sock: { m: 'bounce', r: 4, v: 44, bounce: 130, eff: 'sneeze', small: true },
        bubble: { m: 'rise', r: 4, v: 14, eff: 'none' },
        windup: { m: 'patrol', r: 4, v: 22, eff: 'bonk', life: 22, one: true, small: true },
        train: { m: 'patrol', r: 6, v: 40, eff: 'bonk', life: 30, one: true },
        bee: { m: 'fly', r: 3, v: 34, eff: 'sneeze', wobble: 10 },
        moth: { m: 'fly', r: 3, v: 22, eff: 'sneeze', wobble: 12 },
        ornament: { m: 'roll', r: 4, v: 38, eff: 'bonk', shatter: true },
        tennis: { m: 'bounce', r: 3, v: 48, bounce: 160, eff: 'bonk', small: true },
        // The newer villains' (grow: a bounce grows by that much each landing,
        // a roll grows to that radius; loop: loops the loop as it flies)
        cannonbubble: { m: 'bounce', r: 4, v: 44, bounce: 140, eff: 'bonk' },
        soap: { m: 'roll', r: 3, v: 58, eff: 'slip', small: true, climb: 0.2, life: 12 },
        toast: { m: 'bounce', r: 4, v: 40, bounce: 95, eff: 'bonk', small: true, life: 9 },
        jam: { m: 'peel', r: 3, eff: 'slip', life: 9 },
        jelly: { m: 'bounce', r: 4, v: 34, bounce: 80, grow: 1.18, eff: 'bonk' },
        pot: { m: 'roll', r: 4, v: 42, eff: 'bonk', climb: 0.25, shatter: true },
        droplet: { m: 'drop', r: 2, eff: 'slip' },
        steam: { m: 'rise', r: 4, v: 20, eff: 'sneeze', life: 3.2 },
        sugar: { m: 'roll', r: 3, v: 50, eff: 'bonk', small: true, climb: 0.3, life: 10 },
        loopmoth: { m: 'fly', r: 4, v: 30, eff: 'bonk', loop: true },
        dustcloud: { m: 'drop', r: 5, eff: 'sneeze' },
        walnut: { m: 'roll', r: 4, v: 48, eff: 'bonk', small: true, climb: 0.3, life: 16 },
        snowball: { m: 'roll', r: 3, v: 40, eff: 'bonk', grow: 6, climb: 0.15, life: 14 },
        candycorn: { m: 'bounce', r: 3, v: 50, bounce: 135, eff: 'bonk', small: true },
        // Distractions: harmless, but terribly interesting
        yarn: { m: 'roll', r: 3, v: 22, eff: 'none', toy: true },
    };

    // ---- Rooms -------------------------------------------------------------------------
    //   climbs     climbable kinds, by look      plat   platform look     bridge  span between towers
    //   bouncy     a springy spot's look         drips  a tap or can that makes puddles
    //   hazard     [kind, every s] the room throws on its own
    const ROOMS = {
        kitchen: { name: 'THE KITCHEN', plat: 'shelf', climbs: ['handles', 'towel'], bridge: 'rollingpin', drips: 'tap', tilt: true },
        pantry: { name: 'THE PANTRY', plat: 'pantry', climbs: ['twine', 'handles'], bridge: 'spoon', hazard: ['pea', 7] },
        laundry: { name: 'THE LAUNDRY', plat: 'laundry', climbs: ['curtain', 'twine'], bridge: 'line', bouncy: 'basket', hazard: ['sock', 6] },
        bathroom: { name: 'THE BATHROOM', plat: 'tile', climbs: ['towel', 'chain'], bridge: 'rail', drips: 'tap', hazard: ['bubble', 1.6] },
        library: { name: 'THE LIBRARY', plat: 'books', climbs: ['ribbon', 'ladder'], bridge: 'books', hazard: ['book', 6] },
        livingroom: { name: 'THE LIVING ROOM', plat: 'mantel', climbs: ['curtain', 'post'], bridge: 'rod', bouncy: 'cushion', hazard: ['tennis', 9] },
        toybox: { name: 'THE TOY BOX', plat: 'blocks', climbs: ['rope', 'ladder'], bridge: 'plank', bouncy: 'drum', hazard: ['windup', 12] },
        trainset: { name: 'THE TRAIN LAYOUT', plat: 'trestle', climbs: ['signal', 'ladder'], bridge: 'trestle', hazard: ['train', 14] },
        greenhouse: { name: 'THE GREENHOUSE', plat: 'pots', climbs: ['vine', 'cane'], bridge: 'plank', bouncy: 'leaf', drips: 'can', hazard: ['bee', 7] },
        attic: { name: 'THE ATTIC', plat: 'beam', climbs: ['rope', 'curtain'], bridge: 'beam', hazard: ['moth', 5], creaky: true },
        tree: { name: 'THE CHRISTMAS TREE', plat: 'garland', climbs: ['tinsel'], bridge: 'garland', hazard: ['ornament', 4.5] },
    };
    // The house from the cellar up: a game climbs through it in this order.
    const HOUSE = ['kitchen', 'pantry', 'laundry', 'bathroom', 'library', 'livingroom', 'toybox', 'trainset', 'greenhouse', 'attic'];

    // Which rooms a game visits. 'tour' climbs through four of them in house
    // order; December opens on the Christmas tree. A fixed room repeats.
    function stagesFor(setting, r, month, xmasTree = true, home = null) {
        if (setting && setting !== 'tour') return [setting, setting, setting, setting];
        const rooms = HOUSE.slice();
        const chosen = [];
        while (chosen.length < 4) {
            const room = rooms.splice(Math.floor(r() * rooms.length), 1)[0];
            chosen.push(room);
        }
        // A villain likes to lead the way through its own room
        if (home && HOUSE.includes(home) && !chosen.includes(home) && r() < 0.6) chosen[Math.floor(r() * chosen.length)] = home;
        chosen.sort((a, b) => HOUSE.indexOf(a) - HOUSE.indexOf(b));
        if (month === 11 && xmasTree) chosen.splice(0, 1, 'tree');
        return chosen;
    }

    // Seasonal dressing by the calendar (host.now()).
    function season(date) {
        const m = date.getMonth(), d = date.getDate();
        if (m === 9) return 'halloween';
        if (m === 11) return 'christmas';
        if (m === 10) return 'autumn';
        if (m === 1 && d <= 14) return 'hearts';
        if (m === 0 || m === 1) return 'winter';
        if (m >= 2 && m <= 4) return 'spring';
        return 'summer';
    }

    // ---- Handcrafted towers ------------------------------------------------------------
    // Each floor, bottom up (floor 0, the ground, is implied): s = segments as
    // [from, to, rise] in fractions of the tower's width (rise in px, + down
    // to the right); c = climbables up to it from the floor below, at a
    // fraction; l = little ledges a good jumper can use, [from, to, height
    // as a fraction of the gap]; b = a springy spot [from, to] on this floor.
    // A tower with more floors than a recipe repeats its middle; fewer drops it.
    const RECIPES = [
        { id: 'kitchen-a', room: 'kitchen', name: 'THE SPICE RACK SCRAMBLE', floors: [
            { s: [[0, 0.62, 3], [0.74, 1]], c: [[0.85]] },
            { s: [[0.14, 1, -4]], c: [[0.22]], l: [[0, 0.12, 0.5]] },
            { s: [[0, 0.4], [0.52, 0.86]], c: [[0.7]] },
            { s: [[0.12, 0.55], [0.66, 1, 4]], c: [[0.3]] },
            { s: [[0, 0.78]], c: [[0.9], [0.18]] },
            { s: [[0.3, 1]], c: [[0.62]] },
        ] },
        { id: 'kitchen-b', room: 'kitchen', name: 'MOUNT FRIDGE', floors: [
            { s: [[0.2, 1]], c: [[0.3]] },
            { s: [[0, 0.5, -3], [0.6, 0.9]], c: [[0.82]], l: [[0.92, 1, 0.5]] },
            { s: [[0.1, 1]], c: [[0.18]] },
            { s: [[0, 0.35], [0.45, 0.85, 3]], c: [[0.7], [0.25]] },
            { s: [[0.2, 1]], c: [[0.5]] },
        ] },
        { id: 'pantry-a', room: 'pantry', name: 'THE GREAT CAN STACK', floors: [
            { s: [[0, 0.3], [0.4, 0.7], [0.8, 1]], c: [[0.55]] },
            { s: [[0.15, 0.85]], c: [[0.2]], l: [[0, 0.1, 0.5], [0.9, 1, 0.5]] },
            { s: [[0, 0.45], [0.55, 1]], c: [[0.75]] },
            { s: [[0.1, 0.6], [0.7, 0.92]], c: [[0.3]] },
            { s: [[0, 1]], c: [[0.8]] },
        ] },
        { id: 'pantry-b', room: 'pantry', name: 'PASTA PASS', floors: [
            { s: [[0, 0.7]], c: [[0.6]] },
            { s: [[0.25, 1]], c: [[0.8]], l: [[0.05, 0.18, 0.45]] },
            { s: [[0, 0.55], [0.65, 0.85]], c: [[0.35]] },
            { s: [[0.15, 1]], c: [[0.75]] },
        ] },
        { id: 'laundry-a', room: 'laundry', name: 'SPIN CYCLE SUMMIT', floors: [
            { s: [[0, 0.55], [0.65, 1]], c: [[0.25]], b: [0.72, 0.86] },
            { s: [[0.1, 0.9]], c: [[0.8]] },
            { s: [[0, 0.4], [0.5, 1]], c: [[0.3]], l: [[0.42, 0.48, 0.5]] },
            { s: [[0.2, 0.8]], c: [[0.7]] },
            { s: [[0, 0.5], [0.6, 1]], c: [[0.35]] },
        ] },
        { id: 'laundry-b', room: 'laundry', name: 'THE LINT TRAP', floors: [
            { s: [[0.15, 1]], c: [[0.2]] },
            { s: [[0, 0.75]], c: [[0.65]], b: [0.05, 0.2] },
            { s: [[0.3, 1]], c: [[0.4]] },
            { s: [[0, 0.45], [0.55, 0.9]], c: [[0.8]] },
        ] },
        { id: 'bathroom-a', room: 'bathroom', name: 'BUBBLE BATH BLUFF', floors: [
            { s: [[0, 0.6]], c: [[0.5]] },
            { s: [[0.3, 1]], c: [[0.85]], l: [[0.05, 0.2, 0.5]] },
            { s: [[0, 0.7]], c: [[0.2]] },
            { s: [[0.25, 0.6], [0.7, 1]], c: [[0.5]] },
            { s: [[0, 0.8]], c: [[0.75]] },
        ] },
        { id: 'bathroom-b', room: 'bathroom', name: 'THE TOWEL RAIL ASCENT', floors: [
            { s: [[0, 0.4], [0.55, 1]], c: [[0.7]] },
            { s: [[0.1, 0.9]], c: [[0.2]] },
            { s: [[0, 0.5], [0.62, 1]], c: [[0.8]] },
            { s: [[0.15, 0.85]], c: [[0.3]] },
        ] },
        { id: 'library-a', room: 'library', name: 'OVERDUE AND OVER THERE', floors: [
            { s: [[0, 0.5], [0.6, 1]], c: [[0.3]] },
            { s: [[0.2, 1]], c: [[0.85]], l: [[0, 0.14, 0.5]] },
            { s: [[0, 0.85]], c: [[0.15]] },
            { s: [[0.12, 0.45], [0.55, 1]], c: [[0.7]] },
            { s: [[0, 0.6]], c: [[0.3]] },
            { s: [[0.35, 1]], c: [[0.5]] },
        ] },
        { id: 'library-b', room: 'library', name: 'THE QUIET SECTION', floors: [
            { s: [[0.1, 1]], c: [[0.9]] },
            { s: [[0, 0.65]], c: [[0.1]] },
            { s: [[0.2, 0.5], [0.6, 1]], c: [[0.4]], l: [[0.85, 1, 0.5]] },
            { s: [[0, 0.8]], c: [[0.7]] },
        ] },
        { id: 'livingroom-a', room: 'livingroom', name: 'MANTELPIECE MOUNTAIN', floors: [
            { s: [[0, 0.45], [0.55, 1]], c: [[0.8]], b: [0.1, 0.25] },
            { s: [[0.15, 0.85]], c: [[0.25]] },
            { s: [[0, 1]], c: [[0.75]] },
            { s: [[0.2, 0.8]], c: [[0.3]] },
            { s: [[0, 0.4], [0.6, 1]], c: [[0.7]] },
        ] },
        { id: 'livingroom-b', room: 'livingroom', name: 'SOFA CUSHION CANYON', floors: [
            { s: [[0, 0.7]], c: [[0.2]] },
            { s: [[0.3, 1]], c: [[0.6]], b: [0.8, 0.95] },
            { s: [[0, 0.55], [0.65, 1]], c: [[0.85]] },
            { s: [[0.1, 0.9]], c: [[0.15]] },
        ] },
        { id: 'toybox-a', room: 'toybox', name: 'CASTLE KEEP OF BLOCKS', floors: [
            { s: [[0, 0.3], [0.38, 0.62], [0.7, 1]], c: [[0.5]], b: [0.05, 0.2] },
            { s: [[0.1, 0.9]], c: [[0.8]] },
            { s: [[0, 0.45], [0.55, 1]], c: [[0.2]] },
            { s: [[0.2, 0.8]], c: [[0.6]], l: [[0, 0.1, 0.5], [0.9, 1, 0.5]] },
            { s: [[0.05, 0.3], [0.38, 0.62], [0.7, 0.95]], c: [[0.25], [0.75]] },
        ] },
        { id: 'toybox-b', room: 'toybox', name: 'THE MARBLE RUN', floors: [
            { s: [[0, 0.8, 4]], c: [[0.7]] },
            { s: [[0.2, 1, -4]], c: [[0.3]] },
            { s: [[0, 0.8, 4]], c: [[0.65]] },
            { s: [[0.2, 1, -4]], c: [[0.4]] },
        ] },
        { id: 'trainset-a', room: 'trainset', name: 'ALL ABOARD THE TRESTLES', floors: [
            { s: [[0, 1]], c: [[0.85]] },
            { s: [[0, 0.4], [0.5, 1]], c: [[0.2]] },
            { s: [[0.15, 0.85]], c: [[0.75]] },
            { s: [[0, 0.55], [0.65, 1]], c: [[0.4]], l: [[0.57, 0.63, 0.5]] },
            { s: [[0.2, 1]], c: [[0.85]] },
        ] },
        { id: 'trainset-b', room: 'trainset', name: 'THE SIGNAL BOX', floors: [
            { s: [[0.1, 0.9]], c: [[0.2]] },
            { s: [[0, 0.6]], c: [[0.5]] },
            { s: [[0.35, 1]], c: [[0.85]] },
            { s: [[0, 0.7]], c: [[0.15]] },
        ] },
        { id: 'greenhouse-a', room: 'greenhouse', name: 'THE POTTING BENCHES', floors: [
            { s: [[0, 0.55], [0.65, 1]], c: [[0.3]], b: [0.7, 0.84] },
            { s: [[0.2, 1]], c: [[0.8]] },
            { s: [[0, 0.7]], c: [[0.25]], l: [[0.8, 0.95, 0.5]] },
            { s: [[0.25, 1]], c: [[0.6]] },
            { s: [[0, 0.5], [0.6, 0.9]], c: [[0.35]] },
        ] },
        { id: 'greenhouse-b', room: 'greenhouse', name: 'BEANSTALK BOULEVARD', floors: [
            { s: [[0.1, 1]], c: [[0.5]] },
            { s: [[0, 0.45], [0.55, 1]], c: [[0.5], [0.15]] },
            { s: [[0.1, 0.9]], c: [[0.5]] },
            { s: [[0, 0.4], [0.6, 1]], c: [[0.85]] },
        ] },
        { id: 'attic-a', room: 'attic', name: 'RAFTERS OF MYSTERY', floors: [
            { s: [[0, 0.4], [0.5, 1]], c: [[0.7]] },
            { s: [[0.1, 0.8]], c: [[0.2]] },
            { s: [[0.25, 1]], c: [[0.75]], l: [[0, 0.12, 0.5]] },
            { s: [[0, 0.65]], c: [[0.35]] },
            { s: [[0.3, 1]], c: [[0.55]] },
        ] },
        { id: 'attic-b', room: 'attic', name: 'THE BOX FORT', floors: [
            { s: [[0, 0.3], [0.4, 1]], c: [[0.2]] },
            { s: [[0.2, 0.9]], c: [[0.85]] },
            { s: [[0, 0.6]], c: [[0.3]] },
            { s: [[0.3, 1]], c: [[0.5]] },
        ] },
    ];

    // ---- Segment helpers ---------------------------------------------------------------
    const segY = (s, x) => s.x1 === s.x0 ? s.y0 : s.y0 + (s.y1 - s.y0) * clamp((x - s.x0) / (s.x1 - s.x0), 0, 1);
    const onSeg = (s, x, pad = 0) => x >= s.x0 - pad && x <= s.x1 + pad;

    // The highest segment top at or below y at x (a landing spot), or null
    function segBelow(L, x, y, skip = -1) {
        let best = null, by = Infinity;
        for (const s of L.segs) {
            if (s.id === skip || !onSeg(s, x)) continue;
            const sy = segY(s, x);
            if (sy >= y - 0.01 && sy < by) { by = sy; best = s; }
        }
        return best;
    }

    // ---- Layout ------------------------------------------------------------------------
    // A level at W×H game px: floors, towers side by side on a wide screen,
    // climbables, bridges, the room's features, treats and power-ups.
    function layout({ W, H, room, recipe = null, seed = 1, generated = false }) {
        const r = mulberry(seed);
        const R = ROOMS[room] || ROOMS.kitchen;
        const yG = H - 6;
        const F = clamp(Math.round((yG - TOP_ROOM) / FLOOR_GAP), 3, 10);
        const S = (yG - TOP_ROOM) / F;
        const ys = []; for (let i = 0; i <= F; i++) ys.push(Math.round(yG - i * S));
        const tree = room === 'tree';
        const nT = tree ? 1 : W >= 640 ? 3 : W >= 330 ? 2 : 1;
        const GAP = nT > 1 ? 26 : 0;
        const towers = [];
        if (tree) {
            const tw = W < 300 ? W - 10 : Math.min(W - 16, Math.max(150, Math.round(W * 0.64)));
            towers.push({ x0: Math.round((W - tw) / 2), x1: Math.round((W + tw) / 2) });
        } else {
            const tw = (W - GAP * (nT - 1)) / nT;
            for (let t = 0; t < nT; t++) towers.push({ x0: Math.round(t * (tw + GAP)), x1: Math.round(t * (tw + GAP) + tw) });
        }
        const L = { W, H, yG, F, S, ys, room, towers, segs: [], climbs: [], treats: [], powerups: [], props: [], seed, puddles: [] };
        L.name = recipe ? recipe.name : generatedName(room, r);
        L.recipe = recipe ? recipe.id : null;
        // The ground: one floor across the whole room
        addSeg(L, 0, W, yG, yG, { ground: true, floor: 0, tower: -1 });
        towers.forEach((T, t) => {
            if (tree) treeTower(L, T, r);
            else if (recipe && !generated) recipeTower(L, T, t, recipe, r);
            else genTower(L, T, t, r, R);
        });
        // Bridges between towers: one about halfway up and one near the top
        for (let t = 0; t + 1 < nT; t++) {
            const floors = [Math.max(1, Math.round(F * 0.5) - (t % 2)), F - 1].filter((f, i, a) => a.indexOf(f) === i && f >= 1);
            for (const f of floors) {
                const a = towers[t].x1, b = towers[t + 1].x0, y = ys[f];
                reachEdge(L, t, f, 'right'); reachEdge(L, t + 1, f, 'left');
                addSeg(L, a - 2, b + 2, y, y, { floor: f, tower: t, bridge: true });
            }
        }
        // Where the hero starts and where the villain waits
        const last = towers[nT - 1];
        const topSegs = L.segs.filter(s => s.floor === F && s.x0 >= last.x0 - 2 && s.x1 <= last.x1 + 2);
        const top = topSegs.sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0];
        const villainRight = top.x1 - last.x0 > last.x1 - top.x0 ? (top.x1 > (last.x0 + last.x1) / 2) : true;
        L.goal = { seg: top.id, x: villainRight ? top.x1 - Math.min(22, (top.x1 - top.x0) / 3) : top.x0 + Math.min(22, (top.x1 - top.x0) / 3), side: villainRight ? 1 : -1 };
        L.start = { seg: 0, x: towers[0].x0 + 12 };
        repair(L, r);
        features(L, R, r);
        // Shelves were stretched and split: climbables meet them where they are now
        L.climbs = L.climbs.filter(c => onSeg(L.segs[c.sBot], c.x) && onSeg(L.segs[c.sTop], c.x));
        L.climbs.forEach((c, i) => { c.id = i; c.top = segY(L.segs[c.sTop], c.x); c.bot = segY(L.segs[c.sBot], c.x); });
        L.climbs = L.climbs.filter(c => c.bot - c.top >= 6);
        L.climbs.forEach((c, i) => { c.id = i; });
        repair(L, r);
        for (const c of L.climbs) { c.kind = c.kind || pick(r, R.climbs); }
        placeTreats(L, r);
        return L;
    }

    function addSeg(L, x0, x1, y0, y1, extra = {}) {
        const s = { id: L.segs.length, x0: Math.round(x0), x1: Math.round(x1), y0: Math.round(y0), y1: Math.round(y1), ...extra };
        L.segs.push(s);
        return s;
    }
    function addClimb(L, x, sBot, sTop, kind) {
        x = Math.round(x);
        const c = { id: L.climbs.length, x, sBot: sBot.id, sTop: sTop.id, top: segY(sTop, x), bot: segY(sBot, x), kind };
        if (c.bot - c.top < 6) return null;
        L.climbs.push(c);
        return c;
    }
    // Stretch a floor's outermost segment in a tower to its edge (for a bridge)
    function reachEdge(L, t, f, side) {
        const T = L.towers[t];
        const segs = L.segs.filter(s => s.floor === f && s.tower === t && !s.ledge);
        if (!segs.length) { addSeg(L, side === 'right' ? T.x1 - 30 : T.x0, side === 'right' ? T.x1 : T.x0 + 30, L.ys[f], L.ys[f], { floor: f, tower: t }); return; }
        const s = side === 'right' ? segs.reduce((a, b) => b.x1 > a.x1 ? b : a) : segs.reduce((a, b) => b.x0 < a.x0 ? b : a);
        if (side === 'right') { s.x1 = T.x1; s.y1 = s.y0; } else { s.x0 = T.x0; s.y0 = s.y1; }
    }

    function recipeIndex(j, F, n) {
        if (j === F) return n - 1;
        if (j - 1 < n - 1) return j - 1;
        return 1 + ((j - 1 - 1) % Math.max(1, n - 2));
    }
    function recipeTower(L, T, t, recipe, r) {
        const w = T.x1 - T.x0, mirror = t % 2 === 1;
        const fx = f => mirror ? T.x1 - f * w : T.x0 + f * w;
        for (let j = 1; j <= L.F; j++) {
            const fl = recipe.floors[recipeIndex(j, L.F, recipe.floors.length)];
            const y = L.ys[j];
            for (const [a, b, rise = 0] of fl.s) {
                let x0 = fx(a), x1 = fx(b), ry = mirror ? -rise : rise;
                if (x0 > x1) [x0, x1] = [x1, x0];
                const seg = addSeg(L, x0, x1, y - ry / 2, y + ry / 2, { floor: j, tower: t });
                if (fl.b && a <= Math.min(fl.b[0], fl.b[1]) && b >= Math.max(fl.b[0], fl.b[1])) seg.bouncyAt = [fx(fl.b[0]), fx(fl.b[1])].sort((p, q) => p - q);
            }
            for (const [a, b, h] of fl.l || []) {
                let x0 = fx(a), x1 = fx(b); if (x0 > x1) [x0, x1] = [x1, x0];
                const ly = Math.round(L.ys[j - 1] - (L.ys[j - 1] - y) * h);
                addSeg(L, x0, x1, ly, ly, { floor: j - 0.5, tower: t, ledge: true });
            }
            L.pendingClimbs = (L.pendingClimbs || []).concat((fl.c || []).map(([f]) => ({ x: fx(f), floor: j, tower: t })));
        }
        placePending(L);
    }
    // Climbables wanted at an x between floor j-1 and j: snapped to where a
    // segment sits on both floors, or dropped (repair adds what's missing).
    // How far inside both ends a climbable stands; garland pieces run on
    // into the next piece, so the tinsel can hang near where they meet
    const inset = s => s.garland ? 2 : 5;
    function placePending(L) {
        for (const p of L.pendingClimbs || []) {
            const below = L.segs.filter(s => (s.floor === p.floor - 1) && !s.ledge && (s.tower === p.tower || s.ground));
            const above = L.segs.filter(s => s.floor === p.floor && !s.ledge && s.tower === p.tower);
            let best = null, bd = Infinity;
            for (const a of above) for (const b of below) {
                const lo = Math.max(a.x0 + inset(a), b.x0 + inset(b)), hi = Math.min(a.x1 - inset(a), b.x1 - inset(b));
                if (lo > hi) continue;
                const x = clamp(p.x, lo, hi), d = Math.abs(x - p.x);
                if (d < bd) { bd = d; best = { x, a, b }; }
            }
            if (best && bd < 40 && !L.climbs.some(c => Math.abs(c.x - best.x) < 8 && (c.sTop === best.a.id || c.sBot === best.b.id))) addClimb(L, best.x, best.b, best.a);
        }
        L.pendingClimbs = [];
    }

    // The generator: floors of one to three shelves with hops between them,
    // an opening each floor for hazards to fall through (alternating sides),
    // a climbable or two, ledges for jumpers, now and then a slope or a
    // springy spot.
    function genTower(L, T, t, r, R) {
        const w = T.x1 - T.x0;
        let openLeft = r() < 0.5;
        for (let j = 1; j <= L.F; j++) {
            const y = L.ys[j];
            const open = 14 + Math.round(r() * 14);
            let a = T.x0 + (openLeft ? open : 0), b = T.x1 - (openLeft ? 0 : open);
            if (t > 0 && openLeft && j % 2 === 0) a = T.x0 + 4;
            const pieces = w > 150 && r() < 0.6 ? (r() < 0.3 ? 3 : 2) : (r() < 0.35 ? 2 : 1);
            const gapW = () => 10 + Math.round(r() * 2);
            let cuts = [];
            for (let i = 1; i < pieces; i++) cuts.push(a + (b - a) * (i / pieces) + (r() - 0.5) * 16);
            let x = a;
            for (const cut of cuts.concat([b])) {
                const g = cut === b ? 0 : gapW();
                const x1 = cut === b ? b : cut - g / 2;
                if (x1 - x >= 18) {
                    const tilt = R.tilt && r() < 0.3 ? Math.round((r() < 0.5 ? -1 : 1) * (3 + r() * 4)) : 0;
                    const s = addSeg(L, x, x1, y - tilt / 2, y + tilt / 2, { floor: j, tower: t });
                    if (R.bouncy && j < L.F - 1 && !L.segs.some(q => q.bouncyAt && q.tower === t) && r() < 0.35 && x1 - x > 40) {
                        const bx = x + 6 + r() * (x1 - x - 26);
                        s.bouncyAt = [Math.round(bx), Math.round(bx + 14)];
                    }
                }
                x = cut + g / 2;
            }
            // A climbable from the floor below, away from last floor's
            const n = w > 140 && r() < 0.4 ? 2 : 1;
            const wanted = [];
            for (let k = 0; k < n; k++) wanted.push({ x: T.x0 + w * (openLeft ? 0.6 + r() * 0.3 : 0.1 + r() * 0.3) + (k ? (openLeft ? -w * 0.45 : w * 0.45) : 0), floor: j, tower: t });
            L.pendingClimbs = wanted;
            placePending(L);
            // A ledge in the opening, for whoever can jump that high
            if (r() < 0.45 && j < L.F) {
                const ly = Math.round(L.ys[j - 1] - (L.ys[j - 1] - y) * (0.45 + r() * 0.1));
                const lx = openLeft ? T.x0 + 2 : T.x1 - 14;
                addSeg(L, lx, lx + 12, ly, ly, { floor: j - 0.5, tower: t, ledge: true });
            }
            openLeft = !openLeft;
        }
    }

    // The Christmas tree: garland swagged back and forth across a narrowing
    // cone, tinsel to climb, the star on top.
    function treeTower(L, T, r) {
        const cx = (T.x0 + T.x1) / 2, half = (T.x1 - T.x0) / 2;
        let dir = r() < 0.5 ? 1 : -1;
        L.treeCone = { cx, half, top: Math.max(16, L.ys[L.F] - 30), base: L.yG };
        L.swags = [];
        for (let j = 1; j <= L.F; j++) {
            const y = L.ys[j];
            const k = (y - L.treeCone.top) / (L.treeCone.base - L.treeCone.top);
            const hw = Math.round(Math.max(22, (30 + (half - 30) * k) * 0.76));
            const spans = j < L.F && hw > 70 && r() < 0.5 ? [[cx - hw, cx - 6], [cx + 6, cx + hw]] : [[cx - hw, cx + hw]];
            for (const [a, b] of spans) swags(L, a, b, y, j === L.F ? 0 : 1, j);
            const want = cx + dir * hw * 0.55;
            L.pendingClimbs = [{ x: want, floor: j, tower: 0 }];
            if (hw > 60 && r() < 0.5) L.pendingClimbs.push({ x: cx - dir * hw * 0.5, floor: j, tower: 0 });
            placePending(L);
            dir = -dir;
        }
    }
    // Garland hung in swags between anchors: each swag a catenary-ish sag,
    // walked as four short pieces that follow the curve
    function swags(L, a, b, y, sag, floor) {
        a = Math.round(a); b = Math.round(b);
        const n = sag ? Math.max(1, Math.round((b - a) / 46)) : 1;
        for (let i = 0; i < n; i++) {
            const x0 = Math.round(a + (b - a) * i / n), x1 = Math.round(a + (b - a) * (i + 1) / n);
            const d = sag ? Math.min(7, Math.round((x1 - x0) * 0.13)) : 0;
            L.swags.push({ x0, x1, y, d });
            const P = 4, pts = [];
            for (let k = 0; k <= P; k++) { const t = k / P; pts.push([Math.round(x0 + (x1 - x0) * t), Math.round(y + d * 4 * t * (1 - t))]); }
            for (let k = 0; k < P; k++) if (pts[k + 1][0] > pts[k][0]) addSeg(L, pts[k][0], pts[k + 1][0], pts[k][1], pts[k + 1][1], { floor, tower: 0, garland: true });
        }
    }

    // ---- Repair: every segment reachable by the weakest climber ------------------------
    // The weakest climber walks, climbs, and hops level gaps of 12 px; that
    // is all a level may ask, so every hero can finish every level.
    function weakReach(L) {
        const seen = new Set([L.start.seg]), queue = [L.start.seg];
        const adj = L.segs.map(() => []);
        for (const c of L.climbs) { adj[c.sBot].push(c.sTop); adj[c.sTop].push(c.sBot); }
        for (const a of L.segs) for (const b of L.segs) if (weakLink(a, b)) adj[a.id].push(b.id);
        while (queue.length) { const s = queue.shift(); for (const n of adj[s]) if (!seen.has(n)) { seen.add(n); queue.push(n); } }
        return seen;
    }
    // Walk or hop across, no climbing
    function weakLink(a, b) {
        if (a === b || a.ledge || b.ledge) return false;
        const gap = Math.max(b.x0 - a.x1, a.x0 - b.x1);
        if (gap > 12) return false;
        const m = gap <= 0 ? (Math.max(a.x0, b.x0) + Math.min(a.x1, b.x1)) / 2 : null;
        const ya = m !== null ? segY(a, m) : gap === b.x0 - a.x1 ? a.y1 : a.y0, yb = m !== null ? segY(b, m) : gap === b.x0 - a.x1 ? b.y0 : b.y1;
        return Math.abs(ya - yb) <= 3;
    }
    // Everything reachable from s without climbing (a swag's pieces, say)
    function weakGroup(L, s, seen) {
        const group = [s];
        for (let i = 0; i < group.length; i++) for (const b of L.segs) if (!seen.has(b.id) && !group.includes(b) && weakLink(group[i], b)) group.push(b);
        return group;
    }
    function repair(L, r) {
        for (let guard = 0; guard < 60; guard++) {
            const seen = weakReach(L);
            // Lowest first, but shelves before bridges: a bridge has nothing
            // under it to climb from, so it would be stretched over the
            // tower's own shelves (a long runway for the hazards) when the
            // shelf it meets just needs a climbable.
            const lost = L.segs.filter(s => !s.ledge && !seen.has(s.id)).sort((a, b) => (a.bridge ? 1 : 0) - (b.bridge ? 1 : 0) || b.y0 - a.y0);
            if (!lost.length) return;
            const u = lost[0];
            // Something reachable below it, overlapping: put a climbable there
            const cands = L.segs.filter(s => seen.has(s.id) && !s.ledge && Math.min(s.y0, s.y1) > Math.max(u.y0, u.y1) + 6 && Math.min(s.y0, s.y1) - Math.max(u.y0, u.y1) < L.S * 1.6)
                .sort((a, b) => Math.min(a.y0, a.y1) - Math.min(b.y0, b.y1));
            let done = false;
            // The climbable may reach it, or anything it walks to: a swag's
            // pieces are each too short, but the swag isn't
            for (const t of weakGroup(L, u, seen)) {
                for (const d of cands) {
                    const lo = Math.max(t.x0 + inset(t), d.x0 + inset(d)), hi = Math.min(t.x1 - inset(t), d.x1 - inset(d));
                    if (lo > hi || Math.min(d.y0, d.y1) <= Math.max(t.y0, t.y1) + 6) continue;
                    // Nothing in between to climb through
                    const x = lo + (hi - lo) * (0.3 + r() * 0.4);
                    const yt = segY(t, x), yb = segY(d, x);
                    const blocked = L.segs.some(s => s !== t && s !== d && !s.ledge && onSeg(s, x) && segY(s, x) > yt + 2 && segY(s, x) < yb - 2);
                    if (blocked) continue;
                    addClimb(L, x, d, t);
                    done = true;
                    break;
                }
                if (done) break;
            }
            if (!done) {
                // Nothing overlaps: widen it toward the nearest reachable one below
                const d = cands[0] || L.segs[0];
                if (d.x1 < u.x0) u.x0 = Math.max(0, d.x1 - 20); else if (d.x0 > u.x1) u.x1 = Math.min(L.W, d.x0 + 20); else { u.x0 = Math.max(0, u.x0 - 20); u.x1 = Math.min(L.W, u.x1 + 20); }
                if (u.y0 !== u.y1) u.y0 = u.y1 = Math.round((u.y0 + u.y1) / 2);
            }
        }
    }

    // ---- Features: springy spots, puddles, props ---------------------------------------
    function features(L, R, r) {
        for (const s of L.segs) if (s.bouncyAt) {
            const [a, b] = s.bouncyAt;
            // Split the shelf so the springy bit is a segment of its own
            if (b - a < 8 || a < s.x0 || b > s.x1) { delete s.bouncyAt; continue; }
            const y = segY(s, a);
            s.y0 = s.y1 = y;
            const right = s.x1;
            s.x1 = a;
            const sp = addSeg(L, a, b, y, y, { floor: s.floor, tower: s.tower, bouncy: R.bouncy });
            if (right - b >= 6) addSeg(L, b, right, y, y, { floor: s.floor, tower: s.tower });
            void sp;
            delete s.bouncyAt;
        }
        const gone = new Set(L.segs.filter(s => s.x1 - s.x0 < 4).map(s => s.id));
        L.climbs = L.climbs.filter(c => !gone.has(c.sBot) && !gone.has(c.sTop));
        L.segs = L.segs.filter(s => !gone.has(s.id));
        const ids = new Map(L.segs.map((s, i) => [s.id, i]));
        for (const c of L.climbs) { c.sBot = ids.get(c.sBot); c.sTop = ids.get(c.sTop); }
        L.goal.seg = ids.get(L.goal.seg) ?? L.goal.seg; L.start.seg = ids.get(L.start.seg) ?? 0;
        L.segs.forEach((s, i) => { s.id = i; });
        L.climbs.forEach((c, i) => { c.id = i; });
        // A split shelf: whatever stood on it now stands on the piece under it
        const under = (id, x) => {
            const s = L.segs[id];
            if (onSeg(s, x)) return id;
            const q = L.segs.find(q => q.floor === s.floor && onSeg(q, x) && Math.abs(segY(q, x) - segY(s, clamp(x, s.x0, s.x1))) <= 3);
            return q ? q.id : id;
        };
        for (const c of L.climbs) { c.sBot = under(c.sBot, c.x); c.sTop = under(c.sTop, c.x); }
        L.goal.seg = under(L.goal.seg, L.goal.x);
        if (R.drips) {
            // A tap (or a watering can) over a shelf; its drips make a puddle
            const shelves = L.segs.filter(s => !s.ground && !s.ledge && !s.bouncy && s.floor >= 1 && s.floor < L.F && s.y0 === s.y1 && s.x1 - s.x0 > 36);
            if (shelves.length) {
                const s = pick(r, shelves);
                const x = Math.round(s.x0 + 10 + r() * (s.x1 - s.x0 - 20));
                L.puddles.push({ seg: s.id, x, w: 12 });
                L.props.push({ kind: R.drips, x, y: s.y0 - Math.round(L.S * 0.7) });
            }
        }
        if (R.creaky) for (const s of L.segs) if (!s.ground && !s.ledge && r() < 0.3) s.creaky = true;
    }

    // ---- Treats and power-ups ----------------------------------------------------------
    function placeTreats(L, r) {
        const seen = weakReach(L);
        const ok = s => seen.has(s.id) && !s.bouncy && s.x1 - s.x0 >= (s.garland ? 10 : 16);
        const used = [];
        const spot = s => {
            for (let k = 0; k < 8; k++) {
                const m = Math.min(6, (s.x1 - s.x0) / 2 - 1), x = Math.round(s.x0 + m + r() * (s.x1 - s.x0 - 2 * m));
                if (L.climbs.some(c => (c.sBot === s.id || c.sTop === s.id) && Math.abs(c.x - x) < 6) || used.some(u => Math.abs(u.x - x) < 14 && Math.abs(u.y - segY(s, x)) < 10)) continue;
                if (s.id === L.goal.seg && Math.abs(x - L.goal.x) < 30) continue;
                const p = { seg: s.id, x, y: segY(s, x) - 5 };
                used.push(p);
                return p;
            }
            return null;
        };
        const floors = [];
        for (let f = 0; f <= L.F; f++) floors.push(f);
        const n = Math.min(8, 3 + Math.ceil(L.F * 0.6) + (L.towers.length - 1));
        const want = [];
        while (want.length < n) want.push(floors[Math.floor((want.length + 0.5) / n * floors.length)] ?? L.F);
        for (const f of want) {
            const segs = L.segs.filter(s => s.floor === f && ok(s));
            if (!segs.length) continue;
            for (let k = 0; k < 4; k++) { const p = spot(pick(r, segs)); if (p) { L.treats.push(p); break; } }
        }
        // A jumper's bonus on a ledge
        const ledge = L.segs.find(s => s.ledge);
        if (ledge && r() < 0.6) { const x = Math.round((ledge.x0 + ledge.x1) / 2); used.push({ x, y: ledge.y0 }); L.treats.push({ seg: ledge.id, x, y: ledge.y0 - 5, bonus: true }); }
        for (const [kind, chance, lo, hi] of [['laser', 0.65, 0.3, 0.75], ['catnip', 0.55, 0.05, 0.5]]) {
            if (r() > chance) continue;
            const segs = L.segs.filter(s => ok(s) && s.floor >= Math.floor(L.F * lo) && s.floor <= Math.ceil(L.F * hi) && !s.ground);
            if (!segs.length) continue;
            const p = spot(pick(r, segs));
            if (p) L.powerups.push({ ...p, kind });
        }
    }

    const ADJ = ['WOBBLY', 'SNEAKY', 'DUSTY', 'SQUEAKY', 'TOPSY-TURVY', 'RICKETY', 'GIGANTIC', 'SUSPICIOUS', 'SLIGHTLY STICKY', 'MOSTLY HARMLESS', 'TOWERING', 'TERRIBLY TALL'];
    const NOUN = {
        kitchen: ['CUPBOARDS', 'SPICE RACK', 'COUNTERTOPS', 'DISH RACK'], pantry: ['PANTRY', 'CAN PILE', 'CEREAL CLIFFS', 'JAM JAR STAIRS'],
        laundry: ['LAUNDRY PILE', 'SOCK DRAWER', 'IRONING HEIGHTS'], bathroom: ['BATHTUB', 'TOWEL TOWER', 'SOAP SHELF'],
        library: ['STACKS', 'BOOKCASE', 'ENCYCLOPEDIAS'], livingroom: ['MANTEL', 'BOOKSHELF', 'SOFA'],
        toybox: ['TOY CASTLE', 'BLOCK TOWER', 'TOY SHELF'], trainset: ['RAILWAY', 'JUNCTION', 'TRESTLES'],
        greenhouse: ['GREENHOUSE', 'POTTING SHED', 'BEAN ROWS'], attic: ['ATTIC', 'RAFTERS', 'BOX PILE'], tree: ['TREE', 'BOUGHS'],
    };
    function generatedName(room, r) { return `THE ${pick(r, ADJ)} ${pick(r, NOUN[room] || NOUN.kitchen)}`; }

    // A level for a stage: a handcrafted recipe for the room, or one from the
    // generator; the choice and the seed are the stage's.
    function stageLevel({ W, H, room, seed, levels = 'mixed' }) {
        const r = mulberry(seed ^ 0x9e3779b9);
        const own = RECIPES.filter(q => q.room === room);
        const useRecipe = room !== 'tree' && own.length && (levels === 'handcrafted' || (levels === 'mixed' && r() < 0.5));
        return layout({ W, H, room, recipe: useRecipe ? pick(r, own) : null, seed });
    }

    // ---- Physics -----------------------------------------------------------------------
    // body: { x, y (feet), vx, vy, state: ground|air|climb, seg, climb, face,
    //         peak, ignore, ignoreT, hoverT, slip, slide }
    // input: { dir: -1|0|1, up, down, jump (a press this step) }
    function newBody(x, y, seg) {
        return { x, y, vx: 0, vy: 0, state: 'ground', seg, climb: -1, face: 1, peak: y, ignore: -1, ignoreT: 0, hoverT: 0, landed: null, slide: false };
    }
    function stepBody(b, inp, L, M, dt, mods = {}) {
        b.landed = null;
        const speed = mods.speed || 1;
        if (b.ignoreT > 0 && (b.ignoreT -= dt) <= 0) b.ignore = -1;
        const dir = inp.dir || 0;
        if (dir) b.face = dir;
        if (b.state === 'climb') {
            const c = L.climbs[b.climb];
            b.x = c.x;
            const v = M.climb * speed;
            if (inp.jump && dir) { b.state = 'air'; b.vy = -M.jumpV * 0.6; b.peak = b.y; b.hoverT = 0; b.vx = dir * M.airRun; return b; }
            if (inp.up) b.y -= v * dt; else if (inp.down) b.y += v * dt;
            if (b.y <= c.top) { b.y = c.top; b.state = 'ground'; b.seg = c.sTop; }
            else if (b.y >= c.bot) { b.y = c.bot; b.state = 'ground'; b.seg = c.sBot; }
            b.vx = 0; b.vy = 0;
            return b;
        }
        if (b.state === 'ground') {
            const s = L.segs[b.seg];
            // Start a climb
            if (inp.up || inp.down) {
                for (const c of L.climbs) {
                    if (Math.abs(c.x - b.x) > 4) continue;
                    // From its own shelf, or one level with it (where two shelves
                    // meet, the hero may still count as on the other one)
                    if ((inp.up && (c.sBot === b.seg || Math.abs(c.bot - b.y) < 1.5)) || (inp.down && (c.sTop === b.seg || Math.abs(c.top - b.y) < 1.5))) {
                        b.state = 'climb'; b.climb = c.id; b.x = c.x; b.vx = 0;
                        return b;
                    }
                }
            }
            if (inp.jump) {
                b.state = 'air'; b.vy = -M.jumpV * (mods.jump || 1); b.peak = b.y; b.hoverT = M.hover; b.vx = dir * M.airRun * speed;
                b.y -= 0.01;
                return b;
            }
            if (inp.down && !s.ground) {
                // Drop through the shelf
                b.state = 'air'; b.vy = 20; b.peak = b.y; b.ignore = s.id; b.ignoreT = 0.25; b.hoverT = 0;
                return b;
            }
            let v = M.run * speed;
            const slope = s.x1 > s.x0 ? (s.y1 - s.y0) / (s.x1 - s.x0) : 0;
            b.slide = false;
            if (M.slide && slope && dir && Math.sign(slope) === dir) { v *= 1.9; b.slide = true; }
            if (mods.slip) { b.vx = mods.slip * M.run * 1.5; } else b.vx = dir * v;
            b.x += b.vx * dt;
            b.x = clamp(b.x, 3, L.W - 3);
            if (!onSeg(s, b.x, 0.5)) {
                // Walked off the end; a touching neighbour carries on
                const next = L.segs.find(q => q !== s && onSeg(q, b.x, 0.5) && Math.abs(segY(q, b.x) - segY(s, clamp(b.x, s.x0, s.x1))) <= 3);
                if (next) { b.seg = next.id; b.y = segY(next, b.x); }
                else { b.state = 'air'; b.vy = 0; b.peak = b.y; b.hoverT = 0; }
            } else b.y = segY(s, b.x);
            return b;
        }
        // In the air
        if (b.hoverT > 0 && b.vy >= 0) { b.hoverT -= dt; b.vy = 0; }
        else b.vy += M.g * dt;
        if (M.flutter && b.vy > M.flutter) b.vy = M.flutter;
        if (b.vy > 320) b.vy = 320;
        b.vx = mods.slip ? b.vx : dir * M.airRun * speed;
        const y0 = b.y;
        b.x = clamp(b.x + b.vx * dt, 3, L.W - 3);
        b.y += b.vy * dt;
        if (b.y < b.peak) b.peak = b.y;
        if (b.vy >= 0) {
            let land = null, ly = Infinity;
            for (const s of L.segs) {
                if (s.id === b.ignore || !onSeg(s, b.x)) continue;
                const sy = segY(s, b.x);
                if (sy >= y0 - 0.5 && sy <= b.y + 0.5 && sy < ly) { ly = sy; land = s; }
            }
            if (land) {
                const fall = ly - b.peak;
                b.y = ly; b.seg = land.id; b.vy = 0;
                if (land.bouncy) {
                    b.vy = -Math.sqrt(2 * M.g * 74); b.peak = b.y; b.y -= 0.01; b.hoverT = M.hover;
                    b.landed = { fall, bounce: true, seg: land.id };
                } else {
                    b.state = 'ground';
                    b.landed = { fall, seg: land.id, hard: fall > M.safeFall };
                }
            }
        }
        if (b.y > L.H + 40) { b.y = L.yG; b.state = 'ground'; b.seg = 0; }
        return b;
    }

    // The arc of a running jump, for the planner: [dx, rise] every step,
    // simulated with the hero's own physics (so hover and flutter count).
    function jumpArc(M) {
        const L0 = { W: 1e6, H: 1e6, segs: [], climbs: [] };
        const b = newBody(1000, 1000, -1);
        b.state = 'air'; b.vy = -M.jumpV; b.hoverT = M.hover; b.peak = b.y;
        const arc = [];
        for (let i = 0; i < 600 && b.y < 1000 + 200; i++) {
            stepBody(b, { dir: 1 }, L0, M, STEP);
            arc.push([b.x - 1000, 1000 - b.y]);
        }
        return arc;
    }
    // Does a jump from A at ax, steered to bx, come down on some other shelf
    // before B? Follows the arc (stopping over bx once it gets there) and
    // returns { seg, x } where it lands instead, or null.
    function landsFirst(L, arc, A, B, ax, bx) {
        const y0 = segY(A, ax), yB = segY(B, bx), span = Math.abs(bx - ax), side = Math.sign(bx - ax);
        let py = y0;
        for (const [dx, h] of arc) {
            const x = ax + side * Math.min(dx, span), y = y0 - h;
            if (y > py) for (const s of L.segs) {
                if (s === B || !onSeg(s, x)) continue;
                const sy = segY(s, x);
                if (sy >= py && sy < y && sy < yB - 1) return { seg: s, x: clamp(x, s.x0 + 0.5, s.x1 - 0.5) };
            }
            if (y >= yB && onSeg(B, x)) return null;
            py = y;
        }
        return null;
    }
    // How far a running jump carries, landing `rise` px higher (negative: lower)
    function reachAt(arc, rise) {
        let best = -1, apex = 0;
        for (let i = 0; i < arc.length; i++) {
            const [dx, h] = arc[i];
            if (h > apex) apex = h;
            if (i > 0 && arc[i - 1][1] >= rise && h < rise) { best = dx; break; }
            if (h >= rise) best = dx;
        }
        return apex >= rise ? best : -1;
    }

    // ---- Hazards in motion -------------------------------------------------------------
    function newHazard(kind, x, y, dir, seed, extra = {}) {
        const d = HAZARDS[kind];
        return { k: kind, m: d.m, x, y, vx: 0, vy: 0, r: d.r, dir: dir || 1, seg: -1, air: true, climb: -1, t: 0, s: seed >>> 0, dead: false, life: d.life || (d.m === 'bounce' ? 14 : 28), rest: -1, big: !!d.split, baseY: y, ...extra };
    }
    // One step of one hazard. Returns things it made (splits) or an event.
    // `target` is the hero's x and segment, for anything that chases.
    function stepHazard(h, L, dt, target = null, speedK = 1) {
        const d = HAZARDS[h.k];
        h.t += dt;
        const v = (d.v || 0) * speedK;
        let out = null;
        if ((h.life -= dt) <= 0) { h.dead = true; return d.m === 'peel' || d.m === 'patrol' ? null : 'poof'; }
        switch (d.m) {
            case 'roll': case 'patrol': {
                // A snowball gathers snow as it goes
                if (d.grow) h.r = Math.min(d.grow, h.r + dt * 0.5);
                if (h.climb >= 0) {
                    const c = L.climbs[h.climb];
                    h.y += 30 * dt;
                    if (h.y >= c.bot - h.r) { h.climb = -1; h.seg = c.sBot; h.y = c.bot - h.r; h.dir = rnd(h) < 0.5 ? -1 : 1; }
                    break;
                }
                if (h.air) {
                    h.vy = Math.min(300, h.vy + G * dt);
                    const y0 = h.y;
                    h.x += h.vx * dt; h.y += h.vy * dt;
                    const s = landOn(L, h.x, y0 + h.r, h.y + h.r);
                    if (s) {
                        h.air = false; h.seg = s.id; h.y = segY(s, h.x) - h.r; h.vy = 0;
                        if (d.split && h.big) {
                            h.big = false; h.r = 3;
                            out = [newHazard(h.k, h.x, h.y + 1, -h.dir, (h.s ^ 0x55555555) >>> 0, { air: false, seg: s.id, big: false, r: 3 })];
                        }
                        if (d.shatter && s.ground) { h.dead = true; return 'shatter'; }
                        if (rnd(h) < 0.35) h.dir = -h.dir;
                    }
                    break;
                }
                const s = L.segs[h.seg];
                if (d.m === 'patrol' && target && target.seg === h.seg) h.dir = target.x > h.x ? 1 : -1;
                let sp = v;
                const slope = s.x1 > s.x0 ? (s.y1 - s.y0) / (s.x1 - s.x0) : 0;
                if (d.m === 'roll' && slope) { if (Math.sign(slope) === h.dir) sp *= 1.25; else if (Math.abs(slope) > 0.04) sp *= 0.8; }
                const x0 = h.x;
                h.x += h.dir * sp * dt;
                // Down a climbable, now and then
                if (d.climb && !s.ground) for (const c of L.climbs) {
                    if (c.sTop === h.seg && (x0 - c.x) * (h.x - c.x) <= 0 && rnd(h) < d.climb) { h.climb = c.id; h.x = c.x; break; }
                }
                if (h.climb >= 0) break;
                if (d.m === 'patrol') {
                    if (h.x < s.x0 + h.r || h.x > s.x1 - h.r) { h.x = clamp(h.x, s.x0 + h.r, s.x1 - h.r); h.dir = -h.dir; }
                } else if (h.x < h.r || h.x > L.W - h.r) {
                    if (s.ground) { h.dead = true; return 'out'; }
                    h.x = clamp(h.x, h.r, L.W - h.r); h.dir = -h.dir;
                } else if (!onSeg(s, h.x)) {
                    const next = L.segs.find(q => q !== s && onSeg(q, h.x) && Math.abs(segY(q, h.x) - segY(s, clamp(h.x, s.x0, s.x1))) <= 3);
                    if (next) h.seg = next.id;
                    else { h.air = true; h.vx = h.dir * sp; h.vy = 0; h.seg = -1; break; }
                }
                h.y = segY(L.segs[h.seg], h.x) - h.r;
                break;
            }
            case 'bounce': {
                h.vy = Math.min(300, h.vy + G * dt);
                const y0 = h.y;
                h.x += h.dir * v * dt; h.y += h.vy * dt;
                if (h.x < h.r || h.x > L.W - h.r) {
                    if (h.y > L.yG - 20) { h.dead = true; return 'out'; }
                    h.x = clamp(h.x, h.r, L.W - h.r); h.dir = -h.dir;
                }
                if (h.vy > 0) {
                    const s = landOn(L, h.x, y0 + h.r, h.y + h.r);
                    if (s) {
                        h.y = segY(s, h.x) - h.r; h.vy = -d.bounce * (h.bk || 1) * (0.85 + rnd(h) * 0.3); h.seg = s.id;
                        if (d.grow) h.bk = Math.min(1.7, (h.bk || 1) * d.grow);
                    }
                }
                break;
            }
            case 'drop': {
                if (h.rest >= 0) { if ((h.rest -= dt) <= 0) h.dead = true; break; }
                h.vy = Math.min(220, h.vy + G * 0.6 * dt);
                const y0 = h.y;
                h.y += h.vy * dt;
                const s = h.t > 0.15 ? landOn(L, h.x, y0 + h.r, h.y + h.r) : null;
                if (s) {
                    h.y = segY(s, h.x) - h.r; h.seg = s.id;
                    if (d.shatter) { h.dead = true; return 'shatter'; }
                    if (d.rest) { h.rest = d.rest; h.vy = 0; } else { h.dead = true; return 'poof'; }
                }
                if (h.y > L.H + 20) h.dead = true;
                break;
            }
            case 'fly': {
                if (d.boomerang) {
                    // Out and back: slows, turns, comes home
                    h.vx = h.dir * v * Math.cos(Math.min(Math.PI, h.t * 1.1));
                    h.x += h.vx * dt;
                    h.y = h.baseY + Math.sin(h.t * 2.2) * 4;
                    if (h.t > 2.9) h.dead = true;
                } else if (d.dive) {
                    h.x += h.dir * v * dt;
                    h.y = h.baseY + Math.sin(clamp((h.x - h.x0) / (h.span || 120), 0, 1) * Math.PI) * (h.depth || 30);
                } else if (d.loop) {
                    // Loop-the-loops along the way
                    if (h.lx === undefined) h.lx = h.x;
                    h.x = h.lx + h.dir * (v * h.t + Math.sin(h.t * 4) * 9);
                    h.y = h.baseY - 9 + Math.cos(h.t * 4) * 9;
                } else {
                    h.x += h.dir * v * dt;
                    h.y = h.baseY + Math.sin(h.t * 3 + h.s % 7) * (d.wobble || 4);
                }
                if (h.x < -20 || h.x > L.W + 20) h.dead = true;
                break;
            }
            case 'peel': {
                if (h.air) {
                    h.vy = Math.min(220, h.vy + G * 0.6 * dt);
                    const y0 = h.y;
                    h.y += h.vy * dt; h.x += h.vx * dt;
                    const s = landOn(L, h.x, y0 + h.r, h.y + h.r);
                    if (s) { h.air = false; h.seg = s.id; h.y = segY(s, h.x) - h.r; }
                }
                break;
            }
            case 'rise': {
                h.y -= v * dt; h.x += Math.sin(h.t * 2 + (h.s % 5)) * 8 * dt;
                if (h.y < 10 || h.t > 9) { h.dead = true; return 'pop'; }
                break;
            }
        }
        return out;
    }
    function landOn(L, x, yFrom, yTo) {
        let best = null, by = Infinity;
        for (const s of L.segs) {
            if (!onSeg(s, x)) continue;
            const sy = segY(s, x);
            if (sy >= yFrom - 0.5 && sy <= yTo + 0.5 && sy < by) { by = sy; best = s; }
        }
        return best;
    }

    // Does a hazard touch the hero (feet at x, y)?
    function touches(h, x, y, pad = 0) {
        const cx = clamp(h.x, x - HERO_W / 2, x + HERO_W / 2), cy = clamp(h.y, y - HERO_H, y);
        const dx = h.x - cx, dy = h.y - cy, rr = h.r + pad - 0.5;
        return dx * dx + dy * dy < rr * rr;
    }

    // ---- The planner -------------------------------------------------------------------
    // Ports are places on segments; edges are walks, climbs, jumps, drops,
    // falls and bounces between them. Dijkstra finds the cheapest route.
    function edgesFor(L, M) {
        const key = M.key + ':' + M.jump + ':' + M.run;
        L._edges = L._edges || {};
        if (L._edges[key]) return L._edges[key];
        const arc = jumpArc(M);
        const apex = arc.reduce((m, p) => Math.max(m, p[1]), 0);
        const E = [];
        const air = arc.length * STEP;
        for (const c of L.climbs) {
            const t = (c.bot - c.top) / M.climb + 0.15;
            E.push({ type: 'climb', a: { seg: c.sBot, x: c.x }, b: { seg: c.sTop, x: c.x }, cost: t, c: c.id, dir: -1 });
            E.push({ type: 'climb', a: { seg: c.sTop, x: c.x }, b: { seg: c.sBot, x: c.x }, cost: t, c: c.id, dir: 1 });
        }
        for (const A of L.segs) for (const B of L.segs) {
            if (A === B) continue;
            const gapR = B.x0 - A.x1, gapL = A.x0 - B.x1;
            const lo = Math.max(A.x0, B.x0), hi = Math.min(A.x1, B.x1);
            if (lo <= hi + 1) {
                // Touching or overlapping at the same height: walk across
                const m = gapR >= -1 && gapR <= 1 ? A.x1 : gapL >= -1 && gapL <= 1 ? A.x0 : (lo + hi) / 2;
                if (Math.abs(segY(A, m) - segY(B, m)) <= 3) {
                    // Off a springy spot you can't walk, only bounce and steer:
                    // a shelf overhead within the bounce catches you on the way down
                    if (A.bouncy) {
                        const bx = clamp(m + (B.x0 + B.x1 > A.x0 + A.x1 ? 4 : -4), B.x0, B.x1), y = segY(B, bx);
                        if (L.segs.some(q => q !== A && q !== B && !q.ledge && onSeg(q, bx) && segY(q, bx) < y - 2 && segY(q, bx) > y - 80)) continue;
                    }
                    E.push({ type: 'walk', a: { seg: A.id, x: clamp(m, A.x0, A.x1) }, b: { seg: B.id, x: clamp(m, B.x0 + 0.5, B.x1 - 0.5) }, cost: 0.02 });
                    continue;
                }
            }
            if (hi - lo >= 10) {
                const x = (lo + hi) / 2, rise = segY(A, x) - segY(B, x);
                if (rise > 0 && rise <= apex - 4 && !A.bouncy) {
                    // Straight up through it
                    const clear = !L.segs.some(s => s !== A && s !== B && onSeg(s, x) && segY(s, x) < segY(A, x) - 1 && segY(s, x) > segY(B, x) + 1);
                    if (clear) E.push({ type: 'jump', a: { seg: A.id, x }, b: { seg: B.id, x }, cost: 0.7, rise });
                } else if (rise < 0 && -rise <= M.safeFall && !A.ground) {
                    const between = L.segs.some(s => s !== A && s !== B && onSeg(s, x) && segY(s, x) > segY(A, x) + 1 && segY(s, x) < segY(B, x) - 1);
                    const nearClimb = L.climbs.some(c => Math.abs(c.x - x) < 7);
                    if (!between && !nearClimb) E.push({ type: 'drop', a: { seg: A.id, x }, b: { seg: B.id, x }, cost: 0.5 });
                }
            }
            // Across a gap, up or down
            for (const [gap, ax, bx, side] of [[gapR, A.x1 - 1, B.x0 + 3, 1], [gapL, A.x0 + 1, B.x1 - 3, -1]]) {
                if (gap <= 1 || gap > 90) continue;
                const rise = segY(A, ax) - segY(B, bx);
                if (rise < -M.safeFall || rise > apex) continue;
                const reach = reachAt(arc, rise + 2);
                if (reach > 0 && reach * 0.85 >= Math.abs(bx - ax)) {
                    const blocked = L.segs.some(s => s !== A && s !== B && s.x0 < Math.max(ax, bx) && s.x1 > Math.min(ax, bx) && segY(s, (ax + bx) / 2) < Math.max(segY(A, ax), segY(B, bx)) + 2 && segY(s, (ax + bx) / 2) > Math.min(segY(A, ax), segY(B, bx)) - apex);
                    if (!blocked || gap < 20) {
                        // A short hop may pass close to things; if it comes down
                        // on one of them first, that's where it goes
                        const c = landsFirst(L, arc, A, B, ax, bx);
                        if (!c) E.push({ type: 'jump', a: { seg: A.id, x: ax }, b: { seg: B.id, x: bx }, cost: 0.6 + air * 0.2, rise, side });
                        else if (c.seg !== A) E.push({ type: 'jump', a: { seg: A.id, x: ax }, b: { seg: c.seg.id, x: c.x }, cost: 0.6 + air * 0.2, rise: segY(A, ax) - segY(c.seg, c.x), side, aim: bx });
                    }
                }
            }
            // A springy spot launches you up to anything within reach above
            if (A.bouncy) {
                const x = (A.x0 + A.x1) / 2;
                const rise = segY(A, x) - segY(B, clamp(x, B.x0 + 4, B.x1 - 4));
                if (rise > 6 && rise < 70) {
                    const bx = clamp(x, B.x0 + 5, B.x1 - 5);
                    if (Math.abs(bx - x) < 30) E.push({ type: 'bounce', a: { seg: A.id, x }, b: { seg: B.id, x: bx }, cost: 1, rise });
                }
            }
        }
        // Walking off an end, landing wherever that is
        for (const A of L.segs) for (const [x, side] of [[A.x0 - 3, -1], [A.x1 + 3, 1]]) {
            if (x < 3 || x > L.W - 3) continue;
            const B = segBelow(L, x, segY(A, side < 0 ? A.x0 : A.x1) + 1, A.id);
            if (!B || L.segs.some(q => q !== A && onSeg(q, x, 0.5) && Math.abs(segY(q, x) - segY(A, side < 0 ? A.x0 : A.x1)) <= 3)) continue;
            const fall = segY(B, x) - segY(A, side < 0 ? A.x0 : A.x1);
            E.push({ type: 'fall', a: { seg: A.id, x: side < 0 ? A.x0 + 0.5 : A.x1 - 0.5 }, b: { seg: B.id, x }, cost: 0.4 + (fall > M.safeFall ? 4 : 0), side });
        }
        // Every hop across is tried in the physics, taken off and steered the
        // way the autoplay does, from either end of where it may stand when
        // it goes (it stops within a step or so of the spot): one that comes
        // down somewhere else goes there, one that comes back down where it
        // started (a float that falls short) or lands two ways goes nowhere
        const tryHop = (e, from, x0, aim) => {
            const A = L.segs[e.a.seg], bounce = e.type === 'bounce';
            const b = newBody(clamp(x0, A.x0, A.x1), segY(A, clamp(x0, A.x0, A.x1)), A.id);
            // A bounce starts from coming down on the springy spot
            if (bounce) { b.state = 'air'; b.y -= 4; b.peak = b.y; b.vy = 0; }
            let inp = bounce ? { dir: 0 } : { jump: true, dir: Math.abs(aim - from) > 4 ? Math.sign(aim - from) : 0 };
            let sprung = !bounce;
            for (let k = 0; k < 600; k++) {
                b.landed = null;
                stepBody(b, inp, L, M, STEP);
                if (!sprung) { if (b.landed && b.landed.seg === A.id) sprung = true; else if (b.landed) return { seg: b.landed.seg, x: b.x, y: b.y }; inp = { dir: 0 }; continue; }
                inp = { dir: Math.abs(aim - b.x) > 2 ? Math.sign(aim - b.x) : 0 };
                if (b.state === 'climb') return null;
                if (k > 2 && b.landed) return { seg: b.landed.seg, x: b.x, y: b.y };
            }
            return null;
        };
        for (let i = 0; i < E.length; i++) {
            const e = E[i];
            if (e.type !== 'bounce' && (e.type !== 'jump' || e.a.x === e.b.x)) continue;
            const B = L.segs[e.b.seg], m = Math.min(3, (B.x1 - B.x0) / 2), aim = e.aim ?? Math.min(Math.max(e.b.x, B.x0 + m), B.x1 - m);
            const A = L.segs[e.a.seg], slack = e.type === 'bounce' ? 1 : 1.5;
            // If where it lands hangs on just where it goes from, a take-off
            // a little way along where it doesn't
            let found = null;
            for (const d of [0, -3, 3, -6, 6]) {
                const x = e.a.x + d;
                if (d && (x < A.x0 + 1 || x > A.x1 - 1)) continue;
                const p = tryHop(e, x, x - slack, aim), q = tryHop(e, x, x + slack, aim);
                if (p && q && p.seg === q.seg && p.seg !== A.id) { found = { x, p, q }; break; }
            }
            if (!found) { E[i] = null; continue; }
            const { x, p, q } = found;
            if (p.seg === e.b.seg && x === e.a.x) continue;
            const C = L.segs[p.seg];
            E[i] = { ...e, a: { seg: A.id, x }, b: { seg: C.id, x: clamp((p.x + q.x) / 2, C.x0, C.x1) }, rise: segY(A, x) - p.y, aim };
        }
        // A springy spot never lets you stand, so nothing leaves it that needs
        // a run-up or a take-off: only its bounces, and stepping off level
        const out = E.filter(e => e && (!L.segs[e.a.seg].bouncy || e.type === 'bounce' || e.type === 'walk' || e.type === 'climb'));
        L._edges[key] = out;
        return out;
    }

    function plan(L, M, from, to) {
        const E = edgesFor(L, M);
        // Ports by segment
        const ports = [];
        const bySeg = L.segs.map(() => []);
        const port = (seg, x) => {
            const list = bySeg[seg];
            for (const p of list) if (Math.abs(ports[p].x - x) < 0.25) return p;
            ports.push({ seg, x, out: [] });
            list.push(ports.length - 1);
            return ports.length - 1;
        };
        const src = port(from.seg, from.x), dst = port(to.seg, to.x);
        for (const e of E) { const a = port(e.a.seg, e.a.x), b = port(e.b.seg, e.b.x); ports[a].out.push([b, e.cost, e]); }
        for (const list of bySeg) {
            const sorted = list.slice().sort((a, b) => ports[a].x - ports[b].x);
            for (let i = 0; i + 1 < sorted.length; i++) {
                const a = sorted[i], b = sorted[i + 1], c = Math.abs(ports[b].x - ports[a].x) / M.run;
                ports[a].out.push([b, c, null]); ports[b].out.push([a, c, null]);
            }
        }
        const dist = new Float64Array(ports.length).fill(Infinity), prev = new Int32Array(ports.length).fill(-1), via = new Array(ports.length);
        dist[src] = 0;
        const heap = [[0, src]];
        while (heap.length) {
            let bi = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[bi][0]) bi = i;
            const [d, p] = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop();
            if (d > dist[p]) continue;
            if (p === dst) break;
            for (const [q, c, e] of ports[p].out) {
                const nd = d + c;
                if (nd < dist[q]) { dist[q] = nd; prev[q] = p; via[q] = e; heap.push([nd, q]); }
            }
        }
        if (!isFinite(dist[dst])) return null;
        const steps = [];
        for (let p = dst; p !== src; p = prev[p]) {
            const e = via[p];
            if (e) steps.push({ type: e.type, from: { ...e.a }, to: { ...e.b }, c: e.c, dir: e.dir, side: e.side, aim: e.aim });
            else steps.push({ type: 'walk', to: { seg: ports[p].seg, x: ports[p].x } });
        }
        steps.reverse();
        // Merge consecutive walks
        const out = [];
        for (const s of steps) {
            const last = out[out.length - 1];
            if (s.type === 'walk' && last && last.type === 'walk' && last.to.seg === s.to.seg) last.to = s.to;
            else out.push(s);
        }
        out.cost = dist[dst];
        return out;
    }

    // Can this hero get from the start to the villain?
    function finishable(L, M) {
        return !!plan(L, M, L.start, { seg: L.goal.seg, x: L.goal.x });
    }

    return {
        TITLE, STEP, G, FLOOR_GAP, HERO_W, HERO_H, BASE, MOVES, CATS, TREATS, VILLAINS, VILLAIN_ORDER, villainsFor, HAZARDS, ROOMS, HOUSE, RECIPES,
        mulberry, rnd, pick, clamp, moves, heroPool, treatsFor, friendFor, stagesFor, season,
        segY, onSeg, segBelow, layout, stageLevel, weakReach,
        newBody, stepBody, jumpArc, reachAt, newHazard, stepHazard, touches, edgesFor, plan, finishable,
    };
})();

if (typeof module !== 'undefined') module.exports = TowerLogic;
