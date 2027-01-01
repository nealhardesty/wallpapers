// Settings schema for Fringe Patrol (SPEC §4.4, §10.61).
WP.schema('fringe-patrol', [
    { group: '👾 Arcade & Look' },
    { key: 'difficulty', label: 'Wave difficulty', type: 'select', options: [
        ['chill', '😌 Chill (lighter waves, generous pods)'],
        ['normal', '⚖️ Normal (classic 1991 arcade balance)'],
        ['intense', '🔥 Intense (relentless alien swarms)'],
    ] },
    { key: 'palette', label: 'Display look', type: 'select', options: [
        ['classic', '🌌 1991 Mac Color'],
        ['crt', '📺 Arcade CRT Scanlines'],
        ['phosphor', '💚 Green Phosphor'],
    ] },
    { key: 'hud', label: 'HUD & Radar', type: 'select', options: [
        ['adaptive', '✨ Adaptive (minimal in autopilot, 1991 sidebar when playing)'],
        ['minimal', '🔹 Minimal (radar & score)'],
        ['full', '📊 Classic 1991 Macintosh sidebar HUD'],
        ['off', '🚫 Hidden'],
    ] },

    { group: '🏆 Records' },
    { type: 'status', name: 'records' },
    { type: 'action', name: 'resetRecords', label: '🗑️ Reset high scores' },

    { group: '🎮 Controls', advanced: true },
    { key: 'steerMode', label: 'Steering style', type: 'select', options: [
        ['smart', '👆 Smart 360° follow (recommended for touch & WASD)'],
        ['classic', '🕹️ Classic 1991 Rotate + Thrust (Asteroids-style)'],
    ] },
    { key: 'autoFireTouch', label: 'Auto-fire while touch steering', type: 'toggle' },
    { key: 'keyboard', label: 'Keyboard controls (WASD/Arrows, Space, Shift, E, Esc)', type: 'toggle' },
    { key: 'touch', label: 'Mouse & touch takeover', type: 'toggle' },
    { key: 'touchControls', label: 'On-screen buttons (when playing)', type: 'select', options: [
        ['auto', '📱 Automatic (phones & tablets)'],
        ['on', '✅ Always show when playing'],
        ['off', '🚫 Hidden'],
    ] },
    { key: 'idleReturn', label: 'Return to autopilot after idle', type: 'range', min: 5, max: 30, step: 5, unit: 's' },
]);
