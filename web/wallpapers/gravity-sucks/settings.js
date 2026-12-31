// Settings schema for Gravity Sucks (SPEC §4.4, §10.56).
WP.schema('gravity-sucks', [
    { group: '🪐 Your Planet' },
    { key: 'playerName', label: 'Planet name', type: 'text', placeholder: 'Voyager' },
    { key: 'surface', label: 'Surface', type: 'select', options: [
        ['ocean', '🌊 Ocean'],
        ['gas', '🌀 Gas giant'],
        ['lava', '🌋 Lava'],
        ['crater', '🌑 Cratered'],
        ['random', '🎲 Random each life'],
    ] },
    { key: 'palette', label: 'Color', type: 'select', options: [
        ['azure', '💙 Azure'],
        ['jade', '💚 Jade'],
        ['violet', '💜 Violet'],
        ['rose', '🩷 Rose'],
        ['amber', '🧡 Amber'],
        ['frost', '🤍 Frost'],
        ['random', '🎲 Random each life'],
    ] },

    { group: '🌌 Universe' },
    { key: 'worldSize', label: 'Universe size', type: 'select', options: [
        ['compact', '🔹 Compact (6,500 u — tight brawls)'],
        ['medium', '🪐 Standard (9,600 u)'],
        ['large', '🌌 Large (13,200 u — roomy deep space)'],
        ['colossal', '✨ Colossal (18,000 u — vast expanse)'],
    ] },
    { key: 'equalStart', label: 'Everyone starts equal (100 mass)', type: 'toggle',
      help: 'On: every planet begins a new universe at 100 mass for a fair race. Off: starts with a mixed ecosystem of sizes' },
    { key: 'difficulty', label: 'NPC difficulty', type: 'select', options: [
        ['chill', '😌 Chill (relaxed, mostly peaceful)'],
        ['normal', '⚖️ Normal (sharp hunters & tricksters)'],
        ['spicy', '🔥 Spicy (aggressive & fast)'],
        ['chaos', '💀 Cosmic Chaos (relentless brawls)'],
    ] },
    { key: 'aiTypes', label: 'NPC personalities', type: 'multi', options: [
        ['aggressive', '🦈 Aggressive'],
        ['slingshotter', '🌀 Slingshotter'],
        ['opportunist', '🦅 Opportunist'],
        ['learning', '🧠 Learning'],
        ['avoidant', '💨 Avoidant'],
        ['passive', '🌿 Passive'],
    ], help: 'Pick which AI archetypes roam the universe' },
    { key: 'pace', label: 'Game pace', type: 'range', min: 0.5, max: 2.5, step: 0.1, unit: '×', digits: 1 },
    { key: 'planets', label: 'Planets in universe', type: 'range', min: 30, max: 124, step: 2 },
    { key: 'events', label: 'Cosmic events', type: 'select', options: [
        ['normal', '✨ Normal'],
        ['frequent', '🌠 Frequent'],
        ['rare', '🔭 Rare'],
        ['off', '🚫 Off'],
    ], help: 'Meteor showers, golden comets, wormholes, supernovas and reverse-gravity anomalies (press E to trigger one)' },
    { key: 'camera', label: 'Autopilot camera', type: 'select', options: [
        ['player', '🪐 Follow your planet'],
        ['leader', '👑 Follow the leader'],
        ['director', '🎬 Director cam (jumps to big fights & events)'],
    ], help: 'Taking over always snaps back to your planet. Press V to cycle' },

    { group: '🎨 Look & HUD' },
    { key: 'theme', label: 'Universe theme', type: 'select', options: [
        ['classic', '🌌 Classic Indigo'],
        ['ember', '🔥 Ember Nebula'],
        ['emerald', '💚 Emerald Void'],
        ['crt', '📺 Retro CRT'],
    ] },
    { key: 'hud', label: 'HUD', type: 'select', options: [
        ['adaptive', '✨ Adaptive (minimal in autopilot, full when playing)'],
        ['minimal', '🔹 Minimal'],
        ['full', '📊 Full'],
        ['off', '🚫 Hidden'],
    ] },
    { key: 'names', label: 'Planet names', type: 'toggle' },
    { key: 'chevrons', label: 'Threat indicators (▲ / ▼)', type: 'toggle' },
    { key: 'gravityWells', label: 'Gravity well streams', type: 'toggle' },

    { group: '🏆 Records' },
    { type: 'status', name: 'records' },
    { type: 'action', name: 'resetRecords', label: '🗑️ Reset records' },

    { group: '🎮 Controls', advanced: true },
    { key: 'keyboard', label: 'WASD / Arrows, Shift (Boost), 1/Space (Shield)', type: 'toggle' },
    { key: 'touch', label: 'Pointer / touch takeover and finger-down steering', type: 'toggle' },
    { key: 'touchControls', label: 'On-screen Shield, Boost & Auto buttons (when playing)', type: 'select', options: [
        ['auto', '📱 Automatic (phones & tablets)'],
        ['on', '✅ Always show'],
        ['off', '🚫 Hidden'],
    ] },
    { key: 'idleReturn', label: 'Return to autopilot after idle', type: 'range', min: 5, max: 30, step: 5, unit: 's' },
]);
