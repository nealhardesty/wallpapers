// Default settings for Lone Tree. Saved settings store only what differs
// from these (SPEC §4.1).
WP.defaults('lone-tree', {
    configVersion: 1,
    sky: 'live',            // live (the clock: a grey snowy day, the blue hour, night), blue-hour, night, day
    lights: 'warm',         // warm, classic, vintage, ice
    pattern: 'twinkle',     // steady, twinkle, slow-fade, chase, sparkle
    brightness: 1,          // × the tree's lights, and their light on the snow
    focus: 'tree',          // tree, foreground, breathing
    breathMinutes: 3,       // breathing: minutes on each
    aperture: 1,            // × how far out of focus (0: everything sharp)
    shape: 'round',         // the out-of-focus discs: round, hexagon, octagon, snowflake, star, tree
    snow: 0.6,              // how much is falling
    wind: 0.25,             // how hard it blows
    moon: true,             // a faint moon in its phase
    animals: 'often',       // often, rare, off: now and then a deer, a fox or a young black bear crosses the slope
    festive: true,          // Christmas Eve and Day: the star, a sleigh's tracks, presents
    grain: 0.2,             // film grain
    touch: true,            // tap to focus
});
