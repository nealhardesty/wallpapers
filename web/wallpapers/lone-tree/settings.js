// Settings for Lone Tree, as the panel shows them (SPEC §4.4). The values
// and their defaults live in defaults.js.
WP.schema('lone-tree', [
    { group: '🎄 The Tree' },
    { key: 'lights', label: 'Lights', type: 'select', options: [['warm', '✨ Warm white'], ['classic', '🎄 Classic'], ['vintage', '🏺 Vintage'], ['ice', '🧊 Ice']], help: 'Their light on the snow takes their colour. L for the next.' },
    { key: 'pattern', label: 'Twinkle', type: 'select', options: [['steady', '💡 Steady'], ['twinkle', '✨ Gentle twinkle'], ['slow-fade', '🌙 Slow fade'], ['chase', '🏃 Chasing'], ['sparkle', '⚡ Sparkle']], help: 'P for the next.' },
    { key: 'brightness', label: 'Brightness', type: 'range', min: 0.3, max: 1.6, step: 0.05, unit: '×', digits: 2 },
    { group: '📷 The Lens' },
    { key: 'focus', label: 'Focus', type: 'select', options: [['tree', '🎄 On the tree'], ['foreground', '🌲 On the foreground'], ['breathing', '🫧 Breathing between them']], help: 'R for the next. A tap focuses where you tap, for a while, as a phone camera does.' },
    { key: 'breathMinutes', label: 'Breathing: minutes on each', type: 'range', min: 1, max: 10, step: 1, unit: ' min', when: config => config.focus === 'breathing' },
    { key: 'aperture', label: 'Aperture', type: 'range', min: 0, max: 2, step: 0.05, unit: '×', digits: 2, help: 'How far out of focus the rest goes. 0 is everything sharp.' },
    { key: 'shape', label: 'Bokeh shape', type: 'select', options: [['round', '⚪ Round'], ['hexagon', '⬡ Six blades'], ['octagon', '🛑 Eight blades'], ['snowflake', '❄️ Snowflake'], ['star', '⭐ Star'], ['tree', '🎄 Little tree']], help: 'The shape every out-of-focus light takes. A for the next.' },
    { key: 'grain', label: 'Grain', type: 'range', min: 0, max: 1, step: 0.05, scale: 100, unit: '%', digits: 0 },
    { group: '🌨️ The Night' },
    { key: 'sky', label: 'Time', type: 'select', options: [['live', '🕰️ By the clock'], ['blue-hour', '🌆 Always the blue hour'], ['night', '🌙 Always night'], ['day', '🌥️ Always a snowy day']], help: 'By the clock: a grey snowy afternoon, the blue hour at dusk (when the lights come on, bulb by bulb, the first time you see it), then night.' },
    { key: 'snow', label: 'Snow', type: 'range', min: 0, max: 1, step: 0.05, scale: 100, unit: '%', digits: 0 },
    { key: 'wind', label: 'Wind', type: 'range', min: 0, max: 1, step: 0.05, scale: 100, unit: '%', digits: 0 },
    { key: 'moon', label: 'Moon', type: 'toggle', help: 'Faint, in its real phase.' },
    { key: 'animals', label: 'Animals', type: 'select', options: [['often', '🦌 Often'], ['rare', '🌙 Rarely'], ['off', '🚫 Off']], help: 'A deer, a fox or, now and then, a young black bear crosses the slope and leaves its prints in the snow. Often: every minute or two. Rarely: every few minutes.' },
    { key: 'festive', label: 'Christmas Eve', type: 'toggle', help: 'From five on Christmas Eve the star burns brighter and a sleigh’s tracks appear in the snow; presents on the day.' },
    { key: 'touch', label: 'Touch', type: 'toggle', help: 'Tap to focus. Off ignores touch.' },
]);
