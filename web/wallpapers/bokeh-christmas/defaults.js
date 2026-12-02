// Default settings for Bokeh Christmas. Saved settings store only what
// differs from these (SPEC §4.1).
WP.defaults('bokeh-christmas', {
    configVersion: 1,
    palette: 'classic',     // the bulbs: a preset, or custom
    myColors: ['#ff3c1e', '#26d65a', '#3a78ff', '#ffa020', '#ffe2b0'],   // one to five, for custom
    pattern: 'twinkle',     // the controller's function (BokehLogic.PATTERNS)
    speed: 1,               // × the controller's pace
    scene: 'any',           // the hidden picture: any, porch, tree, street, window, houses, mantel
    sceneMinutes: 20,       // somewhere else this often (0: never)
    lights: 1,              // × how many bulbs
    brightness: 1,          // × how bright they are
    blur: 1,                // × how far out of focus (the aperture, wide open at 1)
    aperture: 'round',      // round, hexagon, octagon, snowflake, star, tree
    bladeRotation: 15,      // degrees the blades are turned
    fringe: 0.5,            // warm and cool rims (chromatic aberration)
    onion: 0.3,             // onion rings in the big discs
    bubble: 0.4,            // a brighter rim ("soap bubble")
    catsEye: 0.6,           // discs toward the edges cut into cat's eyes
    warmth: 0.5,            // the night behind: blue (0) to warm (1)
    drift: 1,               // × the hand-held sway (0: on a tripod)
    almost: true,           // the focus creeps toward sharp now and then, and never gets there
    almostMinutes: 3,       // about how often
    foreground: 'snow',     // in front of the lens: snow, drops (rain on the glass), none
    foregroundAmount: 0.5,  // how much
    festive: true,          // Christmas Eve, Christmas Day and New Year's Eve take a turn
    touch: true,            // drag to sway, tap to pull the focus
});
