// Settings for Im-paw-sible Tower, as the panel shows them (SPEC §4.4).
// The values and their defaults live in defaults.js. The hero list, looks
// and hats come from Pixel Quest's art (quest-art.js, the catalog's
// settingsScripts), so a new Quest hero shows up here by itself.
WP.schema('impawsible-tower', [
    { group: '🐾 Hero' },
    { key: 'hero', label: 'Hero', type: 'select', set: (config, hero) => ({ hero, heroVariant: 0 }),
      options: [['cats', '🐱 Cats (a cat, a chonker or a Maine Coon)'], ['everyone', '🎲 Everyone (any Pixel Quest hero)'],
          ...Object.entries(QuestArt.HEROES).map(([key, h]) => [key, `${h.icon} ${h.name}`])] },
    { key: 'heroVariant', label: 'Look', type: 'select',
      options: config => QuestArt.HEROES[config.hero] ? QuestArt.HEROES[config.hero].variants.map((v, i) => [i, v.name]) : [[0, 'Chosen at random']] },
    { key: 'hat', label: 'Hat', type: 'select', options: Object.entries(QuestArt.HATS).map(([key, h]) => [key, h.name]) },
    { group: '🦝 Villain & rooms' },
    { key: 'villain', label: 'Villain', type: 'select', options: [['rotate', '🔄 A different one each game'], ['trashpanda', '🦝 The Suspicious Trash Panda'], ['vacuumort', '🤖 Lord Vacuumort'], ['crumbsworth', '🧀 Count Crumbsworth'], ['sockgoblin', '🧦 The Sock Goblin'], ['squirrel', '🐿️ A Very Rude Squirrel'], ['magpie', '🐦 The Magpie Marauder'], ['bunnyking', '👑 The Dust Bunny King']] },
    { key: 'room', label: 'Rooms', type: 'select', options: [['tour', '🏠 Up through the house'], ['kitchen', '🍳 The Kitchen'], ['pantry', '🥫 The Pantry'], ['laundry', '🧺 The Laundry'], ['bathroom', '🛁 The Bathroom'], ['library', '📚 The Library'], ['livingroom', '🛋️ The Living Room'], ['toybox', '🏰 The Toy Box'], ['trainset', '🚂 The Train Layout'], ['greenhouse', '🪴 The Greenhouse'], ['attic', '🕸️ The Attic'], ['tree', '🎄 The Christmas Tree']] },
    { key: 'levels', label: 'Levels', type: 'select', options: [['mixed', 'Handmade and generated'], ['handcrafted', 'Handmade only'], ['generated', 'Generated only']] },
    { key: 'xmasTree', label: 'Climb the Christmas tree in December', type: 'toggle' },
    { key: 'seasonal', label: 'Dress the house for the season', type: 'toggle' },
    { group: '⚔️ Challenge' },
    { key: 'difficulty', label: 'Difficulty', type: 'select', options: [['peaceful', 'Peaceful (hazards are harmless)'], ['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    { key: 'gameSpeed', label: 'Game speed', type: 'range', min: 0.5, max: 2, step: 0.25, unit: '×', digits: 2 },
    { key: 'distractions', label: 'Distractions (yarn and string)', type: 'toggle' },
    { group: '🎨 Look' },
    { key: 'palette', label: 'Palette', type: 'select', options: [['none', 'NES (as drawn)'], ['gameboy', 'Game Boy'], ['pocket', 'Game Boy Pocket'], ['virtualboy', 'Virtual Boy'], ['cga', 'CGA'], ['pastel', 'Pastel Dream'], ['sepia', 'Old Photograph'], ['noir', 'Film Noir'], ['sunset', 'Golden Hour'], ['nightvision', 'Night Vision']] },
    { key: 'hud', label: 'Score and lives', type: 'select', options: [['off', 'Hidden'], ['subtle', 'Subtle'], ['full', 'Full']] },
    { key: 'bubbles', label: 'Speech bubbles', type: 'toggle' },
    { group: '🎮 Playing along', advanced: true },
    { key: 'keyboard', label: 'Arrows or WASD and Space take over', type: 'toggle' },
    { key: 'touch', label: 'Taps jump, drags steer', type: 'toggle' },
]);
