// Default settings for Humbug Lane. Saved settings store only what
// differs from these (SPEC §4.1).
WP.defaults('humbug-lane', {
    configVersion: 1,
    style: 'painted',        // painted, bricks, storybook, picturebook
    framing: 'mid',          // close (shop windows), mid (the street at half the height), wide (the whole toy town)
    hour: 'dusk',            // dusk, night
    speed: 1,                // × a stroll (a metre a second); 0 stands still
    cheer: 1.2,              // how much everything is trimmed
    shops: 1,
    pubs: 1,
    works: 1,
    civic: 1,                // halls and stations: the music hall, the station, the fire station, the ice works, the children's home, the library
    books: 1,                // bookshops: rare books, children's, maps, second-hand, ghost stories, poetry, a stationer, a cat's
    setPieces: 1,            // how often a square, a church, a park or a tree lot comes by
    people: 1,
    carolers: true,
    traffic: 1,
    cats: 6,
    dogs: 2,
    squirrels: 3,
    bandits: 1,              // raccoons at the bins, rats along the wall
    robins: true,
    catSize: 1,
    snowfall: 1,
    flakeSize: 1,
    wind: 0.5,
    smoke: true,
    moon: true,
    stars: true,
    windowsChange: true,     // windows come on and go off as the street passes
    brush: 1,                // painted: fine to bold
    drag: true,              // drag sideways to push the street along
    touch: true,
});
