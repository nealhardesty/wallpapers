// Default settings for Aurora Cabin. Saved settings store only what differs
// from these (SPEC §4.1).
WP.defaults('aurora-cabin', {
    configVersion: 1,
    sky: 'live',            // live (the clock: a grey snowy day, the blue hour, night), blue-hour, night, day
    aurora: 1,              // × tonight's own strength (0: none)
    decorations: 'season',  // season (festive from December to Twelfth Night, else none), none, simple, festive, custom
    decoWreath: true,       // custom: a wreath on the door
    decoEaves: true,        // custom: string lights along the eaves and the gable
    decoPorch: true,        // custom: string lights along the porch rail
    decoTree: true,         // custom: a lit spruce by the cabin
    decoCandles: true,      // custom: a candle in each window
    decoLantern: true,      // custom: a lantern on the porch
    decoSled: true,         // custom: a sled by the steps
    lights: 'warm',         // the string lights: warm, classic, gold, ice
    pattern: 'twinkle',     // steady, twinkle, slow-fade, chase, sparkle
    snow: 0.35,             // how much is falling
    wind: 0.3,              // how hard it blows (the smoke and the snow)
    moon: true,             // the moon in its phase
    animals: 'often',       // often, rare, off: reindeer on the ridge, a fox, a raccoon, a red squirrel
    festive: true,          // Christmas Eve and Day: candles in every window, the star, presents, tracks on the roof
    touch: true,            // taps: the sky, the windows, the chimney, the tree
});
