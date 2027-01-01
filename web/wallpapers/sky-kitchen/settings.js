// Settings schema for Sky Kitchen / Flying Toasters (SPEC §4.4, §10.58).
WP.schema('sky-kitchen', [
    { group: '🍞 Flock & Breakfast' },
    { key: 'cast', label: 'Flock cast', type: 'select', options: [
        ['toasters', '🍞 Classic 1990 (flying toasters & toast)'],
        ['toasters-only', '🪽 Toasters only (no toast)'],
        ['kitchen', '🍳 Sky Kitchen (toasters, winged mugs, croissants & waffles)'],
        ['babies', '🐣 Baby toasterettes'],
        ['mixed', '✨ Full brunch (adults, babies & pastries)'],
    ] },
    { key: 'toastDarkness', label: 'Toast darkness', type: 'range', min: 0, max: 1, step: 0.05, digits: 2,
      help: '0.00 pale bread · 0.55 classic golden · 1.00 charred & smoking' },
    { key: 'toppings', label: 'Toast toppings', type: 'select', options: [
        ['plain', '🍞 Classic plain toast'],
        ['mix', '🧈 Mixed (plain, butter & jam)'],
        ['butter', '🧈 Melting butter'],
        ['jam', '🍓 Berry jam'],
    ] },
    { key: 'count', label: 'Flock size', type: 'range', min: 6, max: 36, step: 2 },

    { group: '🌌 Flight & Look' },
    { key: 'backdrop', label: 'Sky', type: 'select', options: [
        ['pitch', '⬛ Pure CRT black (1990 classic)'],
        ['starry', '✨ Starry night'],
        ['midnight', '🌌 Midnight indigo'],
    ] },
    { key: 'direction', label: 'Flight path', type: 'select', options: [
        ['classic', '↙ Classic diagonal'],
        ['reverse', '↘ Reverse diagonal'],
        ['cross', '✕ Crossing flocks'],
    ] },
    { key: 'parallax', label: 'Multi-depth parallax sizing', type: 'toggle',
      help: 'Off: authentic uniform 1990 scale. On: near/mid/far depth layers' },
    { key: 'speed', label: 'Flight speed', type: 'range', min: 0.4, max: 2.2, step: 0.1, unit: '×', digits: 1 },
    { key: 'pixelScale', label: 'Sprite size', type: 'range', min: 1.0, max: 2.5, step: 0.5, unit: '×', digits: 1 },
    { key: 'touch', label: 'Tap to pop toast & launch baby toasters', type: 'toggle', advanced: true },
]);
