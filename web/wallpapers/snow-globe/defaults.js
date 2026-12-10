// Default settings for Snow Globe. Saved settings store only what differs
// from these (SPEC §4.1).
WP.defaults('snow-globe', {
    configVersion: 2,
    scene: 'auto',           // auto (by the date), viaduct, dragon, observatory, onsen, ship, hollow, moon, market, catbakery, village, gingerbread, tree
    flakes: 'auto',          // auto (matches the scene), snow, mixed, glitter, rainbow, stardust, petals, embers, fireflies
    snow: 1,                 // × how much snow is in the water
    settle: 60,              // seconds the snow takes to come down
    base: 'wood',            // wood, brass, ceramic, silver
    size: 1,                 // × the globe
    lights: true,            // the scene's windows, lamps, lanterns, embers, beam and smoke
    uplight: true,           // warm collar uplight inside the dome and warm glow on nearby flakes
    airBubble: true,         // the trapped air bubble floating at the crown of the dome
    parallax: true,          // subtle 3D tilt from the pointer or device tilt
    touch: true,             // drag/swirl to shake, tap inside for scene reactions, tap base to wind, tap cat to stroke
    turning: 'music',        // music (turns while it plays), always (slowly), never
    musicSeconds: 45,        // how long one winding plays
    musicWindow: true,       // recessed brass movement window and engraved scene nameplate in the base
    tune: 'auto',            // auto (matches the scene), silent, jingle, deck, wish, waltz, lantern, voyager, minuet
    sound: false,            // play the music box and subtle tactile sounds out loud (after a first tap)
    volume: 0.5,             // how loud
    cat: 'random',           // random (one of them each day), none, or one of the nine cats by name
    catPose: 'auto',         // auto (changes naturally), sit, loaf, curl
    catSide: 'right',        // where the cat sits: left, right
    mischief: 0.5,           // how often it taps, swipes, or peeks behind the glass
    autoShake: 'cat',        // cat (it shakes the globe when the snow has settled a while), timer, off
    shakeMinutes: 3,         // how long it all stays still first
    background: 'room',      // room (the globe on a sill, a mantel or a desk), black (the globe alone)
    reflection: true,        // on black: the globe mirrored in the black it stands on
    room: 'sill',            // sill (a window behind), mantel, desk
    mood: 'night',           // night (candlelit), sunset (golden hour), twilight (blue hour), blizzard (storm outside)
    candle: true,            // a candle beside the globe
    props: true,             // steaming mug of cocoa and cozy tabletop details
    snowOutside: 0.6,        // snow falling past the window
    treeLights: true,        // the room's tree lights, out of focus in the window
    windowLights: 'off',     // a string of lights round the window (or along the mantel): off, warm, multi, cool, gold
    twinkle: 'twinkle',      // the room's lights: steady, twinkle, chase, fade
    deskTree: 'december',    // a little lit Christmas tree beside the globe: december, on, off
    deskTreeSize: 1,         // × its size
    deskTreeLights: 'multi', // its lights: warm, multi, cool, gold
    deskTreeTopper: 'star',  // star, bow, cat, none
});
