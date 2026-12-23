// Made-up answers for the services the wallpapers use, served by harness.mjs.

// A 1x1 PNG standing in for Bing's photo.
export const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
export const BING_JSON = { images: [{ url: '/th?id=smoke-fixture.jpg', copyright: 'Smoke fixture (Test)', copyrightlink: 'https://www.bing.com/', startdate: '20261022' }] };
// Satellites: made-up but valid elements in CelesTrak's JSON shape, from two
// hours ago (so never stale), and a fictional place for the geocoder.
export const SATELLITE_JSON = () => {
    const epoch = new Date(Date.now() - 2 * 3600000).toISOString().replace('Z', '');
    const orbit = (name, id, n, e, i, node, argp, m) => ({ OBJECT_NAME: name, OBJECT_ID: 'FIXTURE', NORAD_CAT_ID: id, EPOCH: epoch, MEAN_MOTION: n,
        ECCENTRICITY: e, INCLINATION: i, RA_OF_ASC_NODE: node, ARG_OF_PERICENTER: argp, MEAN_ANOMALY: m, BSTAR: 0.0001, MEAN_MOTION_DOT: 0.00001, MEAN_MOTION_DDOT: 0 });
    return [orbit('FIXTURE STATION', 99001, 15.5, 0.0004, 51.6, 10, 80, 0),
        ...Array.from({ length: 11 }, (_, k) => orbit(`FIXTURE SAT ${k + 1}`, 99002 + k, 14 + k / 10, 0.001 * (k + 1), 50 + k * 4, k * 33, k * 20, k * 31))];
};
export const GEOCODE_JSON = { results: [{ name: 'Testville', latitude: 12.34, longitude: -56.78, admin1: 'Fixture County', country: 'Exampleland' }] };

// Lighthouse's marine forecast, made up: two days of hours around now, in
// Open-Meteo's shape. `calm` is a glassy sea, `swell` a big one.
export function marineJson(sea) {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const hours = Array.from({ length: 48 }, (_, i) => new Date(start.getTime() + i * 3600000).toISOString().slice(0, 16));
    const [height, period] = sea === 'swell' ? [7.5, 14] : [0.3, 6];
    return { latitude: 0, longitude: 0, timezone: 'GMT', hourly_units: { wave_height: 'm', wave_period: 's', wave_direction: '°' },
        hourly: { time: hours, wave_height: hours.map(() => height), wave_period: hours.map(() => period), wave_direction: hours.map(() => 290) } };
}

// Weather's forecast, made up, in Open-Meteo's shape: ten days from today
// (UTC) at a made-up place, every kind of weather across the days and
// hours, rain right now. `bad` is an answer that isn't a forecast.
export const WEATHER_PLACE = { lat: 1.5, lon: 2.5, label: 'Fixtureville', source: 'typed' };
export function weatherJson(bad) {
    if (bad) return { error: true, reason: 'Fixture: not a forecast' };
    const DAY = 86400000, HOUR = 3600000, at = Date.now(), start = Math.floor(at / DAY) * DAY;
    const iso = ms => new Date(ms).toISOString().slice(0, 16);
    const DAYS = [61, 95, 71, 0, 45, 2, 3, 51, 66, 96];
    const HOURS = [0, 1, 2, 3, 45, 51, 56, 61, 65, 71, 75, 80, 85, 95, 96];
    const hourly = { time: [], temperature_2m: [], apparent_temperature: [], precipitation_probability: [], precipitation: [], weather_code: [], is_day: [], wind_speed_10m: [] };
    const daily = { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_probability_max: [], precipitation_sum: [], snowfall_sum: [], sunrise: [], sunset: [], uv_index_max: [], wind_speed_10m_max: [] };
    for (let d = 0; d < 10; d++) {
        const t0 = start + d * DAY, hi = 12 + (d * 5) % 9, lo = hi - 7, wet = DAYS[d] >= 51;
        daily.time.push(iso(t0).slice(0, 10)); daily.weather_code.push(DAYS[d]);
        daily.temperature_2m_max.push(hi); daily.temperature_2m_min.push(lo);
        daily.precipitation_probability_max.push(wet ? 55 + d * 4 : 10); daily.precipitation_sum.push(wet ? 4.2 : 0);
        daily.snowfall_sum.push(DAYS[d] === 71 ? 3.1 : 0);
        daily.sunrise.push(iso(t0 + 6.75 * HOUR)); daily.sunset.push(iso(t0 + 17.5 * HOUR));
        daily.uv_index_max.push(3 + d % 5); daily.wind_speed_10m_max.push(14 + d * 2);
        for (let h = 0; h < 24; h++) {
            const temp = lo + (hi - lo) * Math.max(0, Math.sin((h - 6) / 24 * 2 * Math.PI));
            hourly.time.push(iso(t0 + h * HOUR)); hourly.temperature_2m.push(Math.round(temp * 10) / 10);
            hourly.apparent_temperature.push(Math.round((temp - 2) * 10) / 10);
            hourly.precipitation_probability.push(wet ? (h * 13) % 90 : (h * 7) % 20); hourly.precipitation.push(wet ? 0.3 : 0);
            hourly.weather_code.push(HOURS[(d + Math.floor(h / 3)) % HOURS.length]);
            hourly.is_day.push(h >= 7 && h < 18 ? 1 : 0); hourly.wind_speed_10m.push(10 + h % 7);
        }
    }
    const hour = new Date(at).getUTCHours();
    return {
        latitude: 1.5, longitude: 2.5, timezone: 'GMT', utc_offset_seconds: 0,
        current: { time: iso(Math.floor(at / HOUR) * HOUR), temperature_2m: 9.4, apparent_temperature: 6.8, relative_humidity_2m: 82, weather_code: 63,
            is_day: hour >= 7 && hour < 18 ? 1 : 0, wind_speed_10m: 18, wind_direction_10m: 225, precipitation: 0.6 },
        hourly, daily,
    };
}

// Wiki Pond's recent-changes stream, made up: invented titles and users,
// never a recording of the live stream. Some events are for other wikis, a
// bot, a canary, a new page and a new account, so the filters get a workout.
export function wikiStream() {
    const words = ['Velvet', 'Harbour', 'Lantern', 'Orchard', 'Quartz', 'Meadow', 'Cobalt', 'Thistle', 'Ember', 'Willow'];
    const events = [];
    for (let i = 0; i < 40; i++) {
        const type = i % 13 === 5 ? 'new' : i % 17 === 9 ? 'log' : 'edit';
        const before = 1000 + i * 37, change = (i % 3 === 0 ? -1 : 1) * Math.round(Math.exp((i % 9) + 1));
        events.push({
            $schema: '/mediawiki/recentchange/1.0.0', meta: { domain: i === 7 ? 'canary' : 'fixture.example', id: `fixture-${i}` },
            type, ...(type === 'log' ? { log_type: 'newusers' } : {}), namespace: 0,
            title: `Fixture ${words[i % words.length]} ${words[(i * 3) % words.length]}`,
            user: i % 5 === 0 ? `FixtureBot${i}` : i % 4 === 0 ? `~fixture-${i}` : `Fixture User ${i}`,
            bot: i % 5 === 0, wiki: i % 6 === 3 ? 'xxwiki' : 'enwiki',
            length: { old: type === 'new' ? null : before, new: before + change },
        });
    }
    return events.map((event, i) => `event: message\nid: fixture-${i}\ndata: ${JSON.stringify(event)}\n\n`).join('');
}

// A featured feed's news: one grim story for the filter to skip.
export const WIKI_NEWS_JSON = { news: [
    { story: '<!--Dec 16--> Astronomers name a <a href="./Comet">comet</a> (pictured) after a fixture.' },
    { story: 'Explosions at a fixture plant kill 14 people.' },
    { story: 'A fixture bridge opens to walkers.' },
] };
