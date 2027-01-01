// Settings schema for Sky Kitchen (SPEC §4.4, §10.58).
WP.schema('sky-kitchen', [
    { group: '🍞 Flock & Breakfast' },
    { key: 'cast', label: 'Flock cast', type: 'select', options: [
        ['kitchen', '🍳 Sky Kitchen (toasters, mugs, croissants & waffles)'],
        ['toasters', '🍞 Purist (winged toasters & toast only)'],
        ['babies', '🐣 Baby toasterettes'],
        ['mixed', '✨ Full brunch (adults, babies & pastries)'],
    ] },
    { key: 'toastDarkness', label: 'Toast darkness', type: 'range', min: 0, max: 1, step: 0.05, digits: 2,
      help: '0.00 pale bread · 0.55 classic golden · 1.00 charred & smoking' },
    { key: 'toppings', label: 'Toast toppings', type: 'select', options: [
        ['mix', '🧈 Mixed (plain, butter & jam)'],
        ['plain', '🍞 Plain toast'],
        ['butter', '🧈 Buttered'],
        ['jam', '🍓 Berry jam'],
    ] },
    { key: 'count', label: 'Flock size', type: 'range', min: 8, max: 42, step: 2 },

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
    { key: 'speed', label: 'Flight speed', type: 'range', min: 0.4, max: 2.2, step: 0.1, unit: '×', digits: 1 },
    { key: 'pixelScale', label: 'Sprite size', type: 'range', min: 1.5, max: 3.5, step: 0.5, unit: '×', digits: 1 },
    { key: 'touch', label: 'Tap to pop toast & launch baby toasters', type: 'toggle', advanced: true },
]);
