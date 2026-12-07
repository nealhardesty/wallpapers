// The catalog: every wallpaper the player can show, in menu order. Loaded by
// the player (for names and icons) and by the stage (to boot one). A
// wallpaper's code and defaults load only inside its stage, on first use.
//
//   scripts      files under wallpapers/, loaded in order after <id>/defaults.js
//   make(host)   construct the manager (runs in the stage, after the scripts)
//   prepare      optional (manager, host) hook after construction, before init()
//   background   stage page colour behind the wallpaper's canvas
//   accent       the panel's colour while this wallpaper shows
//   keys         declared shortcuts: { keys: [event.key…], label, run(manager, { shift, key }) };
//                run in the stage, and may return a toast
//   interactive  wants pointer and/or keys        motion  'slow' gets a lower fps cap
//   network      talks to these hosts (SPEC §1), or 'user': the one server the
//                user types (Jellyfin), never a fixed host      cost    hint for mobile defaults
//   offline      a network wallpaper that still draws its own scene without
//                the network: it gets a thumbnail, previews and the pixel checks
//   needs        host capabilities it asks for: 'location' (SPEC §10.1)
//   media        plays a <video>: its stage may autoplay with sound (SPEC §10.21)
//   secrets      host.storage keys never exported or imported (a sign-in token)
//   disabled     why it can't be shown yet        pseudo  not a real wallpaper

(function () {
    'use strict';

    WP.catalog = [
        { id: 'seasonal', name: 'Seasonal', icon: '📅', accent: '#9fc7ff', pseudo: true },
        { id: 'blank', name: 'Blank', icon: '⬛', accent: '#9aa3b5', scripts: [], make: () => ({ start() {}, stop() {} }), cost: 'none' },
        { id: 'snow', name: 'Snow', icon: '❄️', accent: '#a9d8ff', scripts: ['snow/snow.js'],
          make: host => new SnowAnimationManager(host), cost: 'low' },
        { id: 'rain', name: 'Rain', icon: '🌧️', accent: '#7fa9cf', scripts: ['rain/rain.js'],
          make: host => new RainAnimationManager(host), cost: 'low' },
        { id: 'leaves', name: 'Falling Leaves', icon: '🍂', accent: '#e3893a', scripts: ['leaves/leaves.js'], background: '#0b0a08',
          make: host => new LeavesAnimationManager(host), cost: 'medium' },
        { id: 'fireflies', name: 'Fireflies', icon: '✨', accent: '#ead35c', scripts: ['fireflies/fireflies.js'],
          make: host => new FirefliesAnimationManager(host), cost: 'low' },
        { id: 'fireplace', name: 'Fireplace', icon: '🔥', accent: '#ff8a3d', scripts: ['fireplace/fireplace-wood.js', 'fireplace/fireplace.js'],
          make: host => new FireplaceAnimationManager(host), cost: 'high',
          effects: [['haze', 'high'], ['smoke', 'medium']],
          keys: [
              { keys: ['l'], label: 'A log burns through and a fresh one lands', run: fire => fire.freshLogNow() },
              { keys: ['w'], label: 'The wood laid again: a heap, a cabin, a teepee, top-down, a lean-to, a backlog, kindling', run: fire => fire.nextStack() },
          ] },
        { id: 'northern-lights', name: 'Northern Lights', icon: '🌌', accent: '#55eeb0', scripts: ['northern-lights/northern-lights.js'],
          make: host => new NorthernLightsAnimationManager(host), cost: 'high', motion: 'slow',
          effects: [['bloom', 'medium'], ['reflection', 'medium']] },
        { id: 'parallax-clouds', name: 'Parallax Clouds', icon: '☁️', accent: '#7cc4ff', scripts: ['parallax-clouds/parallax-clouds.js'],
          make: host => new ParallaxCloudsAnimationManager(host), cost: 'low', motion: 'slow' },
        { id: 'mountains', name: 'Mountains', icon: '🏔️', accent: '#8fa6ff', scripts: ['mountains/mountains.js'],
          make: host => new MountainsAnimationManager(host), cost: 'low', motion: 'slow' },
        { id: 'starfield', name: 'Starfield', icon: '🌠', accent: '#c3b4ff', scripts: ['starfield/starfield.js'],
          make: host => new StarfieldAnimationManager(host), cost: 'low', motion: 'slow' },
        { id: 'cherry-blossoms', name: 'Cherry Blossoms', icon: '🌸', accent: '#ffa9c6', background: '#dbe8f5',
          scripts: ['cherry-blossoms/cherry-logic.js', 'cherry-blossoms/cherry-art.js', 'cherry-blossoms/cherry-blossoms.js'],
          make: host => new CherryBlossomAnimationManager(host), cost: 'low', interactive: true,
          keys: [
              { keys: ['g'], label: 'A gust', run: m => m.gustNow() },
              { keys: ['b'], label: 'Shake the bough', run: m => m.flurryNow() },
              { keys: ['n'], label: 'A new tree', run: m => m.newTree() },
              { keys: ['s'], label: 'Next sky (day, dusk, night, by the clock)', run: m => m.nextSky() },
              { keys: ['w'], label: 'Next ground (grass, a path, water, none)', run: m => m.nextGround() },
          ] },
        { id: 'halloween', name: 'Halloween Night', icon: '🎃', accent: '#ff9a2e', scripts: ['halloween/halloween.js'],
          make: host => new HalloweenAnimationManager(host), cost: 'high', interactive: true,
          effects: [['bloom', 'medium'], ['grain', 'high'], ['fogMid', 'medium'], ['fogFar', 'high']] },
        { id: 'harvest', name: 'Harvest Valley', icon: '🌾', accent: '#e8a23a', scripts: ['harvest/harvest-sky.js', 'harvest/harvest-art.js', 'harvest/harvest-actors.js', 'harvest/harvest.js'],
          make: host => new HarvestAnimationManager(host), cost: 'medium', interactive: true, background: '#0b0a14',
          effects: [['mist', 'medium'], ['beams', 'medium']],
          keys: [
              { keys: ['g'], label: 'Wait for the Great Pumpkin', run: valley => valley.waitForGreatPumpkin() },
              { keys: ['h'], label: 'Call the geese', run: valley => valley.callGeese() },
              { keys: ['r'], label: 'A goose whiffles (rolls over to lose height)', run: valley => valley.whiffle() },
              { keys: ['w'], label: 'A gust of wind', run: valley => valley.blow() },
              { keys: ['s'], label: 'A cat goes after a squirrel', run: valley => valley.chaseSquirrel() },
              { keys: ['m'], label: 'What is the moon doing?', run: valley => valley.moonReport() },
          ] },
        { id: 'neko', name: 'Neko', icon: '🐈', accent: '#f2c38b', scripts: ['neko/sprites.js', 'neko/hats.js', 'neko/neko.js'],
          make: host => new NekoAnimationManager(host), cost: 'low', interactive: true, background: '#1b1f2e' },
        { id: 'matrix', name: 'Matrix', icon: '🟩', accent: '#4dff7c', background: '#000000', scripts: ['matrix/matrix-logic.js', 'matrix/matrix.js'],
          make: host => new MatrixAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['depth', 'medium'], ['glow', 'medium']],
          keys: [
              { keys: ['r'], label: 'The code comes down again', run: m => m.rainAgain() },
              { keys: ['l'], label: 'Next look (the 1999 film, the sequels, Resurrections)', run: m => m.nextLook() },
              { keys: ['h'], label: 'Next colour (hue)', run: m => m.nextColour() },
          ] },
        { id: 'fishtank', name: 'Fish Tank', icon: '🐠', accent: '#45d0c4', scripts: ['fishtank/fishtank.js'],
          make: host => new FishTankAnimationManager(host), cost: 'high', interactive: true,
          effects: [['depthBlur', 'medium'], ['caustics', 'medium']] },
        { id: 'advent', name: 'Advent Calendar', icon: '🎁', accent: '#e8505f', scripts: ['advent/advent-treats.js', 'advent/advent.js'],
          make: host => new AdventCalendarAnimationManager(host), cost: 'medium', interactive: true,
          prepare: (calendar, host) => calendar.applyParams(host.params),
          keys: [
              { keys: ['ArrowLeft', 'ArrowRight'], label: 'A day earlier or later (with Shift, a week)',
                run: (calendar, { key, shift }) => { calendar.shiftDays((key === 'ArrowRight' ? 1 : -1) * (shift ? 7 : 1)); return adventDate(calendar); } },
              { keys: ['ArrowUp', 'ArrowDown'], label: 'A month later or earlier',
                run: (calendar, { key }) => { const day = calendar.now(); day.setMonth(day.getMonth() + (key === 'ArrowUp' ? 1 : -1)); calendar.setDate(day); return adventDate(calendar); } },
              { keys: ['0'], label: 'Back to today', run: calendar => { calendar.dayOffset = 0; calendar.rebuild(false); return 'Back to today'; } },
              { keys: ['t'], label: 'Next theme (with Shift, previous)', run: (calendar, { shift }) => { const theme = calendar.cycleTheme(shift ? -1 : 1); return `${theme.emoji} ${theme.name}`; } },
              { keys: ['r'], label: 'Replay today’s door', run: calendar => { calendar.replayToday(); } },
          ] },
        { id: 'cat-ornament', name: 'The Cat vs. the Ornament', icon: '🐾', accent: '#e8574a', background: '#1c0c0c',
          scripts: ['cat-ornament/cat-ornament-logic.js', 'cat-ornament/cat-ornament-cats.js', 'cat-ornament/cat-ornament-room.js', 'cat-ornament/cat-ornament.js'],
          settingsScripts: ['cat-ornament/cat-ornament-logic.js'],
          make: host => new CatOrnamentAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['firelight', 'high']],
          keys: [
              { keys: ['n'], label: 'The next cat’s turn', run: room => room.keyNext() },
              { keys: ['b'], label: 'Bap the ornament', run: room => room.keyBat() },
              { keys: ['t'], label: 'Up the tree', run: room => room.keyTimber() },
              { keys: ['z'], label: 'The zoomies', run: room => room.keyZoom() },
          ] },
        { id: 'last-bulb', name: 'The Last Bulb on the Strand', icon: '💡', accent: '#f2a93b', background: '#120c08',
          scripts: ['last-bulb/last-bulb-logic.js', 'last-bulb/last-bulb-art.js', 'last-bulb/last-bulb.js'],
          make: host => new LastBulbAnimationManager(host), cost: 'low', interactive: true,
          keys: [
              { keys: ['l'], label: 'The last bulb tries (or gives up)', run: strand => strand.keyTry() },
              { keys: ['o'], label: 'The whole strand goes out (or back on)', run: strand => strand.keyOut() },
              { keys: ['d'], label: 'A draft', run: strand => strand.blow() },
              { keys: ['n'], label: 'Where it hangs: the rail, the border, a doorway', run: strand => strand.nextRoute() },
          ] },
        { id: 'frost', name: 'Frost on the Glass', icon: '🧊', accent: '#a9d4ff', background: '#120c0a',
          scripts: ['frost/frost-logic.js', 'frost/frost-art.js', 'frost/frost.js'],
          make: host => new FrostAnimationManager(host), cost: 'low', interactive: true,
          effects: [['glints', 'medium']],
          keys: [
              { keys: ['b'], label: 'Breathe on the glass', run: glass => glass.keyBreathe() },
              { keys: ['d'], label: 'Someone draws in the frost', run: glass => glass.doodle() },
              { keys: ['t'], label: 'Thaw (or frost over again)', run: glass => glass.keyThaw() },
          ] },
        // bokeh-optics.js is the shared lens: list it first in any wallpaper that wants lights out of focus.
        { id: 'bokeh-christmas', name: 'Bokeh Christmas', icon: '🔆', accent: '#ffb347', background: '#060914',
          scripts: ['bokeh-christmas/bokeh-optics.js', 'bokeh-christmas/bokeh-logic.js', 'bokeh-christmas/bokeh-christmas.js'],
          make: host => new BokehChristmasAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['foreground', 'medium']],
          keys: [
              { keys: ['n'], label: 'Somewhere else (a new hidden scene)', run: lens => lens.newScene() },
              { keys: ['p'], label: 'The controller’s next function', run: lens => lens.nextPattern() },
              { keys: ['l'], label: 'The next colours', run: lens => lens.nextPalette() },
              { keys: ['a'], label: 'The next aperture shape', run: lens => lens.nextAperture() },
              { keys: ['r'], label: 'Almost: the focus creeps in now', run: lens => lens.rackFocus() },
          ] },
        // One lit tree on a snowy hillside at night, photographed: painted plates in depth layers, the shared lens (SPEC §10.48).
        { id: 'lone-tree', name: 'Lone Tree', icon: '🌲', accent: '#ffc77a', background: '#070b1c',
          scripts: ['bokeh-christmas/bokeh-optics.js', 'lone-tree/lone-logic.js', 'lone-tree/lone-art.js', 'lone-tree/lone-animals.js', 'lone-tree/lone-tree.js'],
          make: host => new LoneTreeAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['glints', 'medium']],
          keys: [
              { keys: ['r'], label: 'Rack focus: the tree, the foreground, breathing', run: m => m.nextFocus() },
              { keys: ['a'], label: 'The next bokeh shape', run: m => m.nextShape() },
              { keys: ['l'], label: 'The next light colours', run: m => m.nextLights() },
              { keys: ['p'], label: 'The next twinkle', run: m => m.nextPattern() },
              { keys: ['n'], label: 'Another hillside (a new forest)', run: m => m.newForest() },
              { keys: ['u'], label: 'Light it up again, bulb by bulb', run: m => m.replayLightUp() },
          ] },
        { id: 'small-christmas', name: 'A Very Small Christmas', icon: '🎄', accent: '#7fd36b', background: '#0b1026',
          scripts: ['small-christmas/small-christmas-logic.js', 'small-christmas/small-christmas-art.js', 'small-christmas/small-christmas.js'],
          make: host => new SmallChristmasAnimationManager(host), cost: 'low', interactive: true,
          keys: [
              { keys: ['t'], label: 'The train goes round', run: set => set.keyTrain() },
              { keys: ['m'], label: 'Move house', run: set => set.keyMove() },
              { keys: ['l'], label: 'Jingle the tree', run: set => set.jingle() },
              { keys: ['s'], label: 'A sleigh', run: set => set.keySleigh() },
          ] },
        // A New England town in the snow from the hill above it, as a painting (or toy bricks, a storybook, a picture-book: village-looks.js).
        // harvest-sky.js gives it the real sun and moon; village-logic.js has the camera, the light, the calendar and the windows' hours.
        { id: 'christmas-village', name: 'Christmas Village', icon: '☃️', accent: '#ffb86a', background: '#1a2148',
          scripts: ['harvest/harvest-sky.js', 'christmas-village/village-logic.js', 'christmas-village/village-plates.js', 'christmas-village/village-art.js',
              'christmas-village/village-buildings.js', 'christmas-village/village-bake.js', 'christmas-village/village-looks.js', 'christmas-village/village-cast.js', 'christmas-village/christmas-village.js'],
          make: host => new ChristmasVillageAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['reflections', 'medium'], ['moving-lights', 'medium'], ['aurora', 'medium']],
          keys: [
              { keys: ['s'], label: 'A certain sleigh', run: village => village.callSleigh() },
              { keys: ['h'], label: 'Hark: send the carollers out', run: village => village.callCarollers() },
              { keys: ['b'], label: 'Sleigh bells: a horse and sleigh', run: village => village.callHorse() },
              { keys: ['l'], label: 'Send the lamplighter round', run: village => village.callLamplighter() },
              { keys: ['g'], label: 'Bears in the glade', run: village => village.callBears() },
              { keys: ['a'], label: 'Northern lights', run: village => village.callAurora() },
              { keys: ['w'], label: 'A flurry', run: village => village.flurry() },
              { keys: ['p'], label: 'Paint it again', run: village => village.repaint() },
              { keys: ['v'], label: 'The next look: painted, toy bricks, storybook, picture-book', run: village => village.nextLook() },
              { keys: ['m'], label: 'What time is it in the village?', run: village => village.report() },
          ] },
        // Christmas Village's method on a mountain: its plates and bake, with the real sun and moon (harvest-sky.js) and the windows' hours (village-logic.js).
        { id: 'torchlight', name: 'Torchlight Descent', icon: '🔥', accent: '#ff9a4a', background: '#1b2346',
          scripts: ['harvest/harvest-sky.js', 'christmas-village/village-logic.js', 'christmas-village/village-plates.js', 'christmas-village/village-art.js', 'christmas-village/village-bake.js',
              'torchlight/torch-logic.js', 'torchlight/torch-art.js', 'torchlight/torch-cast.js', 'torchlight/torchlight.js'],
          make: host => new TorchlightAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['moving-lights', 'medium']],
          keys: [
              { keys: ['d'], label: 'Light the torches: send them down', run: t => t.descend() },
              { keys: ['y'], label: 'Spell the new year on the mountain', run: t => t.spellYear() },
              { keys: ['r'], label: 'Rockets: fireworks over the valley', run: t => t.rockets() },
              { keys: ['g'], label: 'The snowcat: out to groom, or home', run: t => t.groom() },
              { keys: ['w'], label: 'A flurry', run: t => t.flurry() },
              { keys: ['p'], label: 'Paint it again', run: t => t.repaint() },
              { keys: ['m'], label: 'What is happening on the mountain?', run: t => t.report() },
            ] },
        // A Christmas street that never ends, drawn four ways: painted, toy bricks, storybook, picture-book (SPEC §10.45).
        { id: 'humbug-lane', name: 'Humbug Lane', icon: '🎩', accent: '#ffb24a', background: '#141d4a',
          scripts: ['humbug-lane/humbug-logic.js', 'humbug-lane/humbug-pens.js', 'humbug-lane/humbug-bricks.js', 'humbug-lane/humbug-art.js', 'humbug-lane/humbug-places.js', 'humbug-lane/humbug-cast.js', 'humbug-lane/humbug-lane.js'],
          make: host => new HumbugLaneAnimationManager(host), cost: 'medium', interactive: true,
          keys: [
              { keys: ['l'], label: 'The next look: painted, toy bricks, storybook, picture-book', run: lane => lane.nextLook() },
              { keys: ['m'], label: 'Make merry: the carollers sing, the tavern cheers', run: lane => lane.merry() },
              { keys: ['b'], label: 'Ring the church bells', run: lane => lane.bells() },
              { keys: ['w'], label: 'A flurry', run: lane => lane.flurry() },
              { keys: ['p'], label: 'Draw it all again', run: lane => lane.repaintKey() },
            ] },
        { id: 'snow-globe', name: 'Snow Globe', icon: '🔮', accent: '#ffcf8a', background: '#120e18',
          scripts: ['snow-globe/globe-logic.js', 'snow-globe/globe-art.js', 'snow-globe/globe-models.js', 'snow-globe/snow-globe.js'],
          make: host => new SnowGlobeAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['refraction', 'medium'], ['glints', 'medium']],
          keys: [
              { keys: ['s'], label: 'Shake it', run: globe => globe.keyShake() },
              { keys: ['w'], label: 'Wind the music box', run: globe => globe.keyWind() },
              { keys: ['b'], label: 'The cat takes a swipe at it', run: globe => globe.keyBat() },
              { keys: ['n'], label: 'The next scene inside', run: globe => globe.keyScene() },
          ] },
        // harvest-sky.js (the sun and the moon) loads first: Sky Island shares Harvest Valley's astronomy.
        { id: 'sky-island', name: 'Sky Island', icon: '🏝️', accent: '#7cc4ff', background: '#5a8fd0',
          scripts: ['harvest/harvest-sky.js', 'sky-island/sky-island-logic.js', 'sky-island/sky-island-art.js', 'sky-island/sky-island-land.js', 'sky-island/sky-island-actors.js', 'sky-island/sky-island.js'],
          settingsScripts: ['sky-island/sky-island-logic.js'],
          make: host => new SkyIslandAnimationManager(host), cost: 'medium', interactive: true,
          keys: [
              { keys: ['n'], label: 'A new island', run: island => island.newIsland() },
              { keys: ['p'], label: 'Pin this island to keep it (or let it go)', run: island => island.keepIsland() },
              { keys: ['v'], label: 'Another island passes', run: island => island.visitorNow() },
              { keys: ['b'], label: 'A balloon brings a visitor', run: island => island.balloonNow() },
              { keys: ['o'], label: 'A small island comes to go round', run: island => island.orbiterNow() },
              { keys: ['w'], label: 'Next weather', run: island => island.nextWeather() },
              { keys: ['s'], label: 'Next season', run: island => island.nextSeason() },
              { keys: ['h'], label: 'Next holiday', run: island => island.nextHoliday() },
          ] },
        { id: 'quest', name: 'Pixel Quest', icon: '⚔️', accent: '#ffd166', scripts: ['quest/quest-art.js', 'quest/quest-world.js', 'quest/quest-touch.js', 'quest/quest.js'],
          make: host => new QuestAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['crt', 'high']],
          keys: [
              { keys: ['n'], label: 'New quest', run: quest => { quest.applyConfig({}, true); return 'A new quest begins'; } },
              { keys: ['h'], label: 'Next hero', run: quest => questCycle(quest, 'hero', Object.keys(QuestArt.HEROES), QuestArt.HEROES) },
              { keys: ['v'], label: 'Next look', run: quest => {
                  questPin(quest);
                  const looks = QuestArt.HEROES[quest.config.hero].variants;
                  quest.applyConfig({ heroVariant: ((quest.config.heroVariant || 0) + 1) % looks.length });
                  return looks[quest.config.heroVariant].name;
              } },
              { keys: ['t'], label: 'Next hat', run: quest => { questPin(quest); return questCycle(quest, 'hat', Object.keys(QuestArt.HATS), QuestArt.HATS); } },
              { keys: ['m'], label: 'Next companion', run: quest => questCycle(quest, 'companion', Object.keys(QuestArt.COMPANIONS), QuestArt.COMPANIONS) },
              { keys: ['p'], label: 'Next palette', run: quest => questCycle(quest, 'palette', Object.keys(QuestEngineData.FILTERS)) },
          ] },
        // Im-paw-sible Tower (SPEC §10.49): its id is also its folder and its defaults' and schema's key.
        { id: 'impawsible-tower', name: 'Im-paw-sible Tower', icon: '🐾', accent: '#ffb347', background: '#140c1c',
          scripts: ['quest/quest-art.js', 'quest/quest-touch.js', 'impawsible-tower/tower-logic.js', 'impawsible-tower/tower-game.js', 'impawsible-tower/tower-art.js', 'impawsible-tower/impawsible-tower.js'],
          settingsScripts: ['quest/quest-art.js'],
          make: host => new ImpawsibleTowerAnimationManager(host), cost: 'low', interactive: true,
          keys: [
              { keys: ['n'], label: 'New game (the next villain takes the treats)', run: m => m.newGameKey() },
              { keys: ['v'], label: 'Next villain', run: m => m.nextVillain() },
              { keys: ['h'], label: 'Next hero', run: m => m.nextHero() },
              { keys: ['t'], label: 'Next hat', run: m => m.nextHat() },
              { keys: ['r'], label: 'Next room (or up through the house)', run: m => m.nextRoom() },
              { keys: ['p'], label: 'Next palette', run: m => m.nextPalette() },
              { keys: ['l'], label: 'A laser pointer, right now', run: m => m.laser() },
          ] },
        { id: 'synthwave', name: 'Synthwave', icon: '🌇', accent: '#ff4fd8', scripts: ['synthwave/synthwave.js'], background: '#07011a',
          make: host => new SynthwaveAnimationManager(host), cost: 'low',
          effects: [['haze', 'medium']] },
        { id: 'night-train', name: 'Night Train', icon: '🚆', accent: '#ffc77a', scripts: ['night-train/route.js', 'night-train/night-train.js'], background: '#03060f',
          make: host => new NightTrainAnimationManager(host), cost: 'medium',
          effects: [['reflection', 'medium'], ['softRain', 'medium']] },
        { id: 'satellites', name: 'Satellites', icon: '🛰️', accent: '#7fd4ff', background: '#05070f',
          scripts: ['satellites/sgp4.js', 'satellites/data.js', 'satellites/satellites.js'],
          make: host => new SatellitesAnimationManager(host), cost: 'low', motion: 'slow', interactive: true,
          network: ['celestrak.org', 'geocoding-api.open-meteo.com'], offline: true, needs: ['location'],
          keys: [{ keys: ['n'], label: 'When the space station passes next', run: sky => sky.passText() || 'No space station in this group' }] },
        { id: 'weather', name: 'Weather', icon: '🌦️', accent: '#8fc8ff', background: '#0b1a2e',
          scripts: ['weather/weather-data.js', 'weather/weather-scenes.js', 'weather/weather.js'],
          make: host => new WeatherAnimationManager(host), cost: 'medium', motion: 'slow', interactive: true,
          network: ['api.open-meteo.com', 'geocoding-api.open-meteo.com'], offline: true, needs: ['location'],
          keys: [
              { keys: ['v'], label: 'Next view: days, hours, now', run: weather => weather.nextView() },
              { keys: ['u'], label: 'Switch units (°C or °F)', run: weather => weather.switchUnits() },
              { keys: ['r'], label: 'Refresh the forecast now', run: weather => weather.refreshNow() },
          ] },
        // clockface.js (the clock overlay's zone helpers) loads first: the
        // maths reads WP.clockface when it's called.
        { id: 'world-clock', name: 'World Clock', icon: '🌍', accent: '#ffd479', background: '#06101c',
          scripts: ['../core/clockface.js', 'world-clock/world-land.js', 'world-clock/world-atlas.js', 'world-clock/world-cities.js', 'world-clock/world-clock-math.js', 'world-clock/world-clock-art.js',
              'world-clock/world-clock-map.js', 'world-clock/world-clock-faces.js', 'world-clock/world-clock-board.js', 'world-clock/world-clock.js'],
          settingsScripts: ['world-clock/world-cities.js'],
          make: host => new WorldClockAnimationManager(host), cost: 'low', motion: 'slow', interactive: true,
          effects: [['cityLights', 'medium'], ['twilight', 'medium']],
          keys: [
              { keys: ['v'], label: 'Next view: map, faces, board', run: clock => clock.nextView() },
              { keys: ['m'], label: 'Centre the map on the next place', run: clock => clock.nextCenter() },
              { keys: ['l'], label: 'Next map look', run: clock => clock.nextStyle() },
          ] },
        // The real midnight round the world, on a night-side globe: World Clock's land, atlas, cities and sun (SPEC §10.51).
        { id: 'first-light', name: 'First Light', icon: '🥂', accent: '#ffc56b', background: '#03050c',
          scripts: ['../core/clockface.js', 'world-clock/world-land.js', 'world-clock/world-atlas.js', 'world-clock/world-cities.js', 'world-clock/world-clock-math.js',
              'first-light/first-light-data.js', 'first-light/first-light-logic.js', 'first-light/first-light-globe.js', 'first-light/first-light-art.js', 'first-light/first-light.js'],
          make: host => new FirstLightAnimationManager(host), cost: 'low', motion: 'slow', interactive: true,
          effects: [['bloom', 'medium']],
          keys: [
              { keys: ['n'], label: 'The next zone to reach midnight', run: fl => fl.nextZone() },
              { keys: ['d'], label: 'Preview the New Year sped up, or back to live', run: fl => fl.toggleDemo() },
              { keys: ['p'], label: 'How much of the world is in the new year?', run: fl => fl.report() },
              { keys: ['l'], label: 'City names on or off', run: fl => fl.toggleLabels() },
              { keys: ['v'], label: 'Next look: painted night, lapis and gold', run: fl => fl.nextLook() },
          ] },
        { id: 'orrery', name: 'Orrery', icon: '🪐', accent: '#e8c17a', background: '#04060c',
          scripts: ['orrery/orrery-math.js', 'orrery/orrery-art.js', 'orrery/orrery-looks.js', 'orrery/orrery.js'],
          make: host => new OrreryAnimationManager(host), cost: 'low', motion: 'slow', interactive: true,
          effects: [['glow', 'medium'], ['belt', 'medium']],
          keys: [
              { keys: ['=', '+'], label: 'Faster: time-lapse up to a year a second', run: orrery => orrery.faster() },
              { keys: ['-', '_'], label: 'Slower, down to live', run: orrery => orrery.slower() },
              { keys: ['0'], label: 'Back to now', run: orrery => orrery.backToNow() },
              { keys: ['l'], label: 'Next look: deep space, brass, ink chart', run: orrery => orrery.nextLook() },
              { keys: ['s'], label: 'Next scale: compressed, true, inner', run: orrery => orrery.nextScale() },
              { keys: ['v'], label: 'From above, or tilted', run: orrery => orrery.nextView() },
          ] },
        { id: 'lighthouse', name: 'Lighthouse', icon: '🌊', accent: '#ffd27a', background: '#03050b',
          scripts: ['lighthouse/lighthouse-light.js', 'lighthouse/lighthouse-sea.js', 'lighthouse/lighthouse.js'],
          make: host => new LighthouseAnimationManager(host), cost: 'medium', network: ['marine-api.open-meteo.com'], offline: true,
          effects: [['spray', 'medium'], ['glints', 'medium']],
          keys: [
              { keys: ['l'], label: 'Next light (Fl, Oc, Iso…)', run: lighthouse => lighthouse.cycle('characteristic') },
              { keys: ['s'], label: 'Next sea state', run: lighthouse => lighthouse.cycle('sea') },
          ] },
        { id: 'wiki-pond', name: 'Wiki Pond', icon: '🪷', accent: '#8fd6c8', background: '#02080a',
          scripts: ['wiki-pond/wiki-pond-events.js', 'wiki-pond/wiki-pond.js'],
          make: host => new WikiPondAnimationManager(host), cost: 'medium', network: ['stream.wikimedia.org'], offline: true },
        { id: 'harmonograph', name: 'Harmonograph', icon: '🖋️', accent: '#e0c79a', background: '#1c1511',
          scripts: ['harmonograph/harmonograph-math.js', 'harmonograph/harmonograph.js'],
          make: host => new HarmonographAnimationManager(host), cost: 'low', motion: 'slow',
          keys: [{ keys: ['n'], label: 'New drawing', run: harmonograph => { harmonograph.newDrawing(); return 'A fresh sheet'; } }] },
        { id: 'pixel-room', name: 'Pixel Room', icon: '🛋️', accent: '#f0a04b', background: '#1d1828',
          scripts: ['pixel-room/pixel-room-art.js', 'pixel-room/pixel-room.js'],
          make: host => new PixelRoomAnimationManager(host), cost: 'low', interactive: true,
          keys: [
              { keys: ['l'], label: 'Switch the lamp', run: room => room.toggleLamp() },
              { keys: ['p'], label: 'Pet the cat', run: room => room.pet() },
          ] },
        { id: 'zen-garden', name: 'Zen Garden', icon: '🪨', accent: '#c9b98f', scripts: ['zen-garden/zen-geometry.js', 'zen-garden/zen-garden.js'],
          make: host => new ZenGardenAnimationManager(host), cost: 'low', interactive: true, background: '#d8d4ca',
          keys: [
              { keys: ['n'], label: 'A new arrangement of stones', run: garden => { garden.newGarden(); return 'A new garden'; } },
              { keys: ['r'], label: 'Rake the whole garden now', run: garden => { garden.rakeAll(); return 'Freshly raked'; } },
              { keys: ['e'], label: 'Smooth the sand flat', run: garden => { garden.smooth(); return 'Smooth sand'; } },
          ] },
        { id: 'koi-pond', name: 'Koi Pond', icon: '🎏', accent: '#f08a4b', scripts: ['koi-pond/koi-art.js', 'koi-pond/koi-pond.js'],
          make: host => new KoiPondAnimationManager(host), cost: 'medium', interactive: true, background: '#173a36',
          effects: [['shadows', 'medium'], ['sparkles', 'medium']] },
        { id: 'rainy-window', name: 'Rainy Window', icon: '🪟', accent: '#e9a25c', background: '#07060b',
          scripts: ['rainy-window/rainy-window-city.js', 'rainy-window/rainy-window.js'],
          make: host => new RainyWindowAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['fog', 'medium']],
          keys: [{ keys: ['w'], label: 'Wipe the glass', run: pane => { pane.wipe(); return 'Wiped'; } }] },
        { id: 'fireworks', name: 'Fireworks', icon: '🎆', accent: '#ffb347', background: '#03040c',
          scripts: ['fireworks/fireworks-show.js', 'fireworks/fireworks.js'],
          make: host => new FireworksAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['smoke', 'medium']],
          keys: [
              { keys: [' ', 'l'], label: 'Launch a shell', run: show => { show.launchRandom(); } },
              { keys: ['g'], label: 'Grand finale', run: show => { show.grandFinale(); return '🎆 Grand finale'; } },
          ] },
        { id: 'girih', name: 'Girih', icon: '✴️', accent: '#d9a94a', scripts: ['girih/girih-geometry.js', 'girih/girih.js'],
          make: host => new GirihAnimationManager(host), cost: 'low', motion: 'slow', background: '#1d2327',
          effects: [['sheen', 'medium']],
          keys: [
              { keys: ['n'], label: 'Next pattern now', run: girih => { girih.nextPattern(); return 'The pattern moves on'; } },
              { keys: ['t'], label: 'Next base tiling', run: girih => girih.nextTiling() },
          ] },
        { id: 'stained-glass', name: 'Stained Glass', icon: '⛪', accent: '#e0a040', scripts: ['girih/girih-geometry.js', 'stained-glass/stained-glass.js'],
          make: host => new StainedGlassAnimationManager(host), cost: 'low', motion: 'slow', background: '#141210',
          keys: [
              { keys: ['n'], label: 'A new window', run: glass => { glass.newWindow(); return 'A new window'; } },
          ] },
        { id: 'murmuration', name: 'Murmuration', icon: '🐦', accent: '#f0a868', scripts: ['murmuration/flock.js', 'murmuration/murmuration.js'],
          make: host => new MurmurationAnimationManager(host), cost: 'medium', interactive: true, background: '#1c2442',
          keys: [
              { keys: ['d'], label: 'A falcon dives through the flock', run: flock => flock.dive() },
              { keys: ['r'], label: 'Roost now', run: flock => flock.roostNow() },
              { keys: ['n'], label: 'A new evening', run: flock => flock.newEvening() },
          ] },
        { id: 'lanterns', name: 'Lantern Festival', icon: '🏮', accent: '#ffb35c', scripts: ['lanterns/lanterns.js'],
          make: host => new LanternsAnimationManager(host), cost: 'low', motion: 'slow', interactive: true, background: '#070918',
          effects: [['ripples', 'medium']],
          keys: [
              { keys: ['l', ' '], label: 'Release a lantern', run: sky => { sky.releaseAt(sky.width * (0.2 + 0.6 * Math.random()), sky.shore + 4); } },
          ] },
        { id: 'jellyfin', name: 'Jellyfin', icon: '📺', accent: '#b07cf0', background: '#000',
          scripts: ['jellyfin/jellyfin-logic.js', 'jellyfin/jellyfin-api.js', 'jellyfin/jellyfin-frames.js',
              'jellyfin/frames/none.js', 'jellyfin/frames/old-tv.js', 'jellyfin/frames/big-tv.js', 'jellyfin/frames/mantel.js', 'jellyfin/frames/cinema.js',
              'jellyfin/frames/drive-in.js', 'jellyfin/frames/porthole.js', 'jellyfin/frames/gallery.js', 'jellyfin/frames/arcade.js',
              'jellyfin/frames/ambilight.js', 'jellyfin/frames/camcorder.js',
              'jellyfin/frames/christmas-kit.js', 'jellyfin/frames/christmas-lights.js', 'jellyfin/frames/snowed-in.js', 'jellyfin/frames/christmas-tree.js',
              'jellyfin/jellyfin.js'],
          make: host => new JellyfinAnimationManager(host), cost: 'high', motion: 'slow', interactive: true,
          network: 'user', offline: true, media: true, secrets: ['auth'],
          effects: [['ambilight', 'medium'], ['videoFilter', 'medium'], ['frameMotion', 'medium']],
          keys: [
              { keys: [' '], label: 'Pause or play', run: tv => tv.togglePause() },
              { keys: ['m'], label: 'Sound on or off', run: tv => tv.toggleMute() },
              { keys: ['n', 'p'], label: 'Next or previous', run: (tv, { key }) => tv.skip(key === 'n' ? 1 : -1) },
              { keys: ['ArrowLeft', 'ArrowRight'], label: 'Back or forward 30 seconds', run: (tv, { key }) => tv.seek(key === 'ArrowRight' ? 30 : -30) },
              { keys: ['s'], label: 'Next subtitle track', run: tv => tv.cycleSubtitles() },
              { keys: ['i'], label: 'What’s playing', run: tv => tv.showInfo() },
              { keys: ['v'], label: 'Next frame', run: tv => tv.cycleFrame() },
          ] },
        { id: 'ice-patrol', name: 'Ice Patrol', icon: '🛩️', accent: '#8fd8ff', background: '#0a1420',
          scripts: ['ice-patrol/ice-logic.js', 'ice-patrol/ice-gl.js', 'ice-patrol/ice-cockpit.js', 'ice-patrol/ice-patrol.js'],
          make: host => new IcePatrolAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['shadows', 'medium'], ['sparkle', 'medium']],
          keys: [
              { keys: ['a', 'd', 'w', 's', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], label: 'Fly it yourself: turn, climb and dive. The autopilot takes it back after 5 seconds', run: (patrol, { key }) => patrol.nudge(key) },
              { keys: ['q', 'e'], label: 'Throttle: slower, faster', run: (patrol, { key }) => patrol.nudge(key) },
              { keys: ['x'], label: 'Next weather (comes and goes, clear, flurries, snow, blizzard)', run: patrol => patrol.nextWeather() },
              { keys: ['t'], label: 'Next time of day (goes round, your clock, dawn, midday, dusk, night)', run: patrol => patrol.nextTime() },
              { keys: ['v'], label: 'Next view (canopy and panel, panel only, no cockpit)', run: patrol => patrol.nextView() },
              { keys: ['r'], label: 'Radar range (2, 4, 8 km)', run: patrol => patrol.nextRange() },
          ] },
        { id: 'sumo', name: 'Sumo Championship', icon: '🤼', accent: '#c2892a', background: '#eadcbd',
          scripts: ['sumo/sumo-logic.js', 'sumo/sumo-art.js', 'sumo/sumo.js'],
          make: host => new SumoAnimationManager(host), cost: 'low', interactive: true,
          keys: [
              { keys: ['n'], label: 'On to the finish, or the next bout', run: sumo => sumo.skip() },
              { keys: ['b'], label: 'Hold up the ranking sheet', run: sumo => { sumo.showSheet(); } },
          ] },
        { id: 'pocket-hockey', name: 'Pocket Hockey', icon: '🏒', accent: '#6cb6ee', background: '#1a1f2b',
          scripts: ['pocket-hockey/hockey-logic.js', 'pocket-hockey/hockey-art.js', 'pocket-hockey/pocket-hockey.js'],
          make: host => new PocketHockeyAnimationManager(host), cost: 'low', interactive: true,
          keys: [
              { keys: ['n'], label: 'Skip ahead: to the end of the period, or past whatever is showing', run: hockey => hockey.skip() },
              { keys: ['g'], label: 'Straight to the final horn', run: hockey => hockey.toFinal() },
              { keys: ['b'], label: 'The table, then the scorers', run: hockey => { hockey.showBoard(); } },
              { keys: ['x'], label: 'Throw something on the ice', run: hockey => hockey.throwSomething() },
              { keys: ['w'], label: 'Start a wave', run: hockey => hockey.startWave() },
          ] },
        { id: 'baseball', name: 'The Never-Ending Baseball Season', icon: '⚾', accent: '#3f9b4b', background: '#2c6e3a',
          scripts: ['baseball/baseball-logic.js', 'baseball/baseball-league.js', 'baseball/baseball-talk.js', 'baseball/baseball-art.js', 'baseball/baseball.js'],
          make: host => new BaseballAnimationManager(host), cost: 'low', interactive: true,
          keys: [
              { keys: ['n'], label: 'On to the next half-inning (with Shift, to the end of the game)', run: (baseball, { shift }) => baseball.skip(shift) },
              { keys: ['s'], label: 'Hold up the standings, the leading bats, the leading arms', run: baseball => baseball.sheet() },
          ] },
        { id: 'wayfarer', name: 'Wayfarer', icon: '🥾', accent: '#f0b860', background: '#1a2233',
          scripts: ['wayfarer/way-logic.js', 'wayfarer/way-models.js', 'wayfarer/way-detail.js', 'wayfarer/way-actors.js', 'wayfarer/way-people.js', 'wayfarer/way-companions.js', 'wayfarer/way-gl.js', 'wayfarer/wayfarer.js'],
          make: host => new WayfarerAnimationManager(host), cost: 'high', interactive: true,
          effects: [['shadows', 'medium'], ['mirror', 'medium']],
          keys: [
              { keys: ['v'], label: 'Next camera (behind the traveller, orbit, through their eyes, cinematic)', run: walk => walk.nextCamera() },
              { keys: ['t'], label: 'Next time of day (goes round, your clock, dawn, day, dusk, night)', run: walk => walk.nextTime() },
              { keys: ['x'], label: 'Next weather (comes and goes, clear, fair, overcast, rain)', run: walk => walk.nextWeather() },
              { keys: ['n'], label: 'On to the next place down the road', run: walk => walk.skipAhead() },
              { keys: ['g'], label: 'The druid changes shape, or the rogue slips into the shadows (and back)', run: walk => walk.craftNow() },
          ] },
        { id: 'ski-run', name: 'Fresh Tracks', icon: '⛷️', accent: '#9fd6ff', background: '#b9cbe0',
          scripts: ['ski-run/ski-logic.js', 'ski-run/ski-models.js', 'ski-run/ski-gl.js', 'ski-run/ski-run.js'],
          make: host => new SkiRunAnimationManager(host), cost: 'high', interactive: true,
          effects: [['shadows', 'medium'], ['sparkle', 'medium']],
          keys: [
              { keys: ['a', 'd', 'ArrowLeft', 'ArrowRight'], label: 'Carve it yourself: move the lead rider across the piste; in the air, spin. They take their own line again 4 seconds after you let go', run: (run, { key }) => run.nudge(key) },
              { keys: ['w', 's', 'ArrowUp', 'ArrowDown'], label: 'Tuck and run (up), or check your speed, held to a stop (down); in the air, a front flip or a backflip. Land it round, or go down', run: (run, { key }) => run.nudge(key) },
              { keys: ['j', ' '], label: 'Send it: the lead jumps, higher the longer you hold it; in the air, grab (with Shift, and lands in a heap)', run: (run, { shift }) => run.jumpKey(shift) },
              { keys: ['v'], label: 'Next camera (behind, in front, from on high, the director)', run: run => run.nextCamera() },
              { keys: ['t'], label: 'Next time of day (goes round, your clock, dawn, midday, dusk, night)', run: run => run.nextTime() },
              { keys: ['x'], label: 'Next weather (comes and goes, clear, flurries, snow, fog)', run: run => run.nextWeather() },
              { keys: ['g'], label: 'The lead rider swaps skis for a board, or back', run: run => run.swapGear() },
          ] },
        // A great library, painted as Christmas Village is (its plates, bake and light), with the real sun's shafts
        // across the floor; harvest-sky.js for the sun and moon.
        { id: 'reading-room', name: 'The Reading Room', icon: '📚', accent: '#e8b45a', background: '#2a1c14',
          scripts: ['harvest/harvest-sky.js', 'christmas-village/village-logic.js', 'christmas-village/village-plates.js', 'christmas-village/village-bake.js',
              'reading-room/reading-logic.js', 'reading-room/reading-art.js', 'reading-room/reading-cast.js', 'reading-room/reading-room.js'],
          make: host => new ReadingRoomAnimationManager(host), cost: 'medium', interactive: true,
          effects: [['shafts', 'medium'], ['dust', 'medium']],
          keys: [
              { keys: ['a'], label: 'A cat: whoever is about stretches and goes somewhere else', run: room => room.callCat() },
              { keys: ['p'], label: 'A paper plane from the top gallery', run: room => room.callPlane() },
              { keys: ['o'], label: 'The owl goes round under the vault', run: room => room.callOwl() },
              { keys: ['l'], label: 'The librarian goes down the hall (lighting the lamps at dusk)', run: room => room.callLibrarian() },
              { keys: ['b'], label: 'A book flies home to its shelf', run: room => room.callBook() },
              { keys: ['m'], label: 'What time is it in the Reading Room?', run: room => room.report() },
              { keys: ['r'], label: 'Paint it again', run: room => room.repaint() },
          ] },
        { id: 'kotoba', name: 'Kotoba', icon: '🎴', accent: '#c2402a', background: '#e9dfc8',
          scripts: ['kotoba/kotoba-logic.js', 'kotoba/kotoba-data.js', 'kotoba/kotoba-art.js', 'kotoba/kotoba.js'],
          settingsScripts: ['kotoba/kotoba-logic.js'],
          make: host => new KotobaAnimationManager(host), cost: 'low', interactive: true,
          keys: [
              { keys: ['n', ' '], label: 'Turn the card over now, or deal the next', run: cards => { cards.next(); } },
              { keys: ['b'], label: 'Back to the card before', run: cards => cards.back() },
              { keys: ['h'], label: 'Hold this card until H or N', run: cards => cards.toggleHold() },
              { keys: ['r'], label: 'Romaji: with the answer, with the question too, never', run: cards => cards.cycleRomaji() },
          ] },
        { id: 'bing', name: 'Bing Image of the Day', icon: '🖼️', accent: '#8ab4ff', scripts: ['bing/bing.js'],
          make: host => new BingWallpaperManager(host), cost: 'none', network: ['www.bing.com'] },
        // Nine Lives Run (SPEC §10.50): an endless side-scrolling stroll, Pixel Quest's cast, the tower's moves.
        { id: 'nine-lives-run', name: 'Nine Lives Run', icon: '🐈', accent: '#7fd36b', background: '#3cbcfc',
          scripts: ['quest/quest-art.js', 'impawsible-tower/tower-logic.js', 'impawsible-tower/tower-art.js',
              'quest/quest-touch.js', 'nine-lives-run/run-logic.js', 'nine-lives-run/run-game.js', 'nine-lives-run/run-art.js', 'nine-lives-run/nine-touch.js', 'nine-lives-run/nine-lives-run.js'],
          settingsScripts: ['quest/quest-art.js'],
          make: host => new NineLivesRunAnimationManager(host), cost: 'low', interactive: true,
          keys: [
              { keys: ['n'], label: 'A new journey (from the garden)', run: m => m.newJourney() },
              { keys: ['b'], label: 'On to the next biome', run: m => m.nextBiome() },
              { keys: ['h'], label: 'Next hero', run: m => m.nextHero() },
              { keys: ['v'], label: 'Next look', run: m => m.nextLook() },
              { keys: ['t'], label: 'Next hat', run: m => m.nextHat() },
              { keys: ['p'], label: 'Next palette', run: m => m.nextPalette() },
          ] },
    ];

    // Helpers for the declared keys above; they run in the stage.
    function adventDate(calendar) {
        return calendar.now().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    }
    // A random hero becomes the one on screen before its look or hat changes.
    function questPin(quest) {
        if (quest.config.hero === 'random') quest.applyConfig({ hero: quest.hero.key, heroVariant: quest.hero.variant });
    }
    function questCycle(quest, key, list, names) {
        const current = key === 'hero' && quest.config.hero === 'random' ? quest.hero.key : quest.config[key];
        const next = list[(list.indexOf(current) + 1) % list.length];
        quest.applyConfig(key === 'hero' ? { hero: next, heroVariant: 0 } : { [key]: next });
        const named = names?.[next];
        return named ? `${named.icon ? `${named.icon} ` : ''}${named.name}` : next;
    }

    // Real wallpapers that can be shown: what the switch keys cycle through.
    WP.showable = () => WP.catalog.filter(entry => !entry.pseudo && !entry.disabled);
    WP.entry = id => WP.catalog.find(entry => entry.id === id);
})();
