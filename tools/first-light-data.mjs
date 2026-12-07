#!/usr/bin/env node
// Make First Light's data, web/wallpapers/first-light/first-light-data.js,
// from Natural Earth (public domain):
//
//   - the time zones as a grid, a quarter of a degree a cell: which zone each
//     cell keeps. Natural Earth's time zone polygons (ne_10m_time_zones) give
//     the shapes, jagged borders and all, but their offsets are a decade old
//     (Russia's, Turkey's, Kazakhstan's, Venezuela's have moved since). So a
//     polygon only says which cells belong together; each cell of a polygon
//     takes the IANA zone of the nearest anchor city inside that polygon
//     (World Clock's cities and the ANCHORS below), and the wallpaper asks
//     Intl for that zone's offset on the night it needs, daylight saving and
//     all. A polygon with no anchor in it (the open sea, Antarctica, a few
//     islands) keeps Natural Earth's own fixed offset;
//   - the lights: every populated place (ne_10m_populated_places_simple),
//     where it is and roughly how big, for the night side's city lights.
//
//   node tools/first-light-data.mjs            download the GeoJSON
//   node tools/first-light-data.mjs <folder>   or read copies of it from a folder
//
// The same input always gives the same file, byte for byte.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const ROOT = resolve(import.meta.dirname, '..');
const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson';
const FILES = { zones: 'ne_10m_time_zones.geojson', places: 'ne_10m_populated_places_simple.geojson' };
const OUT = join(ROOT, 'web/wallpapers/first-light/first-light-data.js');
const STEP = 0.25;                  // degrees a cell
const W = 360 / STEP, H = 180 / STEP;

// More anchors than World Clock lists, where a polygon holds more than one
// zone today: [name, lat, lon, IANA zone]. Public geography, to a hundredth
// of a degree. Pairs straddle the lines that matter (Queensland and New South
// Wales, the Northern Territory and South Australia, Russia's oblasts, Acre,
// Turkey and Greece).
const ANCHORS = [
    // North America
    ['Adak', 51.88, -176.66, 'America/Adak'], ['Fairbanks', 64.84, -147.72, 'America/Anchorage'], ['Juneau', 58.3, -134.42, 'America/Juneau'],
    ['Nome', 64.5, -165.41, 'America/Nome'], ['Portland', 45.52, -122.68, 'America/Los_Angeles'], ['Whitehorse', 60.72, -135.06, 'America/Whitehorse'],
    ['Salt Lake City', 40.76, -111.89, 'America/Denver'], ['Albuquerque', 35.08, -106.65, 'America/Denver'], ['Boise', 43.62, -116.2, 'America/Boise'],
    ['Edmonton', 53.55, -113.49, 'America/Edmonton'], ['Yellowknife', 62.45, -114.37, 'America/Edmonton'], ['Hermosillo', 29.07, -110.96, 'America/Hermosillo'],
    ['Ciudad Juárez', 31.69, -106.42, 'America/Ciudad_Juarez'], ['Chihuahua', 28.63, -106.07, 'America/Chihuahua'], ['Mazatlán', 23.25, -106.41, 'America/Mazatlan'],
    ['La Paz (BCS)', 24.14, -110.31, 'America/Mazatlan'], ['Dallas', 32.78, -96.8, 'America/Chicago'], ['Minneapolis', 44.98, -93.27, 'America/Chicago'],
    ['New Orleans', 29.95, -90.07, 'America/Chicago'], ['Kansas City', 39.1, -94.58, 'America/Chicago'], ['Regina', 50.45, -104.61, 'America/Regina'],
    ['Monterrey', 25.69, -100.32, 'America/Monterrey'], ['Managua', 12.11, -86.24, 'America/Managua'], ['Tegucigalpa', 14.07, -87.19, 'America/Tegucigalpa'],
    ['San Salvador', 13.69, -89.22, 'America/El_Salvador'], ['Atlanta', 33.75, -84.39, 'America/New_York'], ['Detroit', 42.33, -83.05, 'America/Detroit'],
    ['Indianapolis', 39.77, -86.16, 'America/Indiana/Indianapolis'], ['Cancún', 21.16, -86.85, 'America/Cancun'], ['Port-au-Prince', 18.59, -72.31, 'America/Port-au-Prince'],
    ['Nassau', 25.05, -77.35, 'America/Nassau'], ['Iqaluit', 63.75, -68.52, 'America/Iqaluit'], ['Moncton', 46.09, -64.78, 'America/Moncton'],
    ['Goose Bay', 53.3, -60.33, 'America/Goose_Bay'], ['Rankin Inlet', 62.81, -92.09, 'America/Rankin_Inlet'], ['Thunder Bay', 48.38, -89.25, 'America/Toronto'],
    // South America and the Caribbean
    ['Port of Spain', 10.65, -61.52, 'America/Port_of_Spain'], ['Georgetown', 6.8, -58.16, 'America/Guyana'], ['Paramaribo', 5.85, -55.2, 'America/Paramaribo'],
    ['Cayenne', 4.94, -52.33, 'America/Cayenne'], ['Asunción', -25.26, -57.58, 'America/Asuncion'], ['Ciudad del Este', -25.51, -54.61, 'America/Asuncion'],
    ['Cuiabá', -15.6, -56.1, 'America/Cuiaba'], ['Campo Grande', -20.44, -54.65, 'America/Campo_Grande'], ['Porto Velho', -8.76, -63.9, 'America/Porto_Velho'],
    ['Boa Vista', 2.82, -60.67, 'America/Boa_Vista'], ['Rio Branco', -9.97, -67.81, 'America/Rio_Branco'], ['Cruzeiro do Sul', -7.63, -72.67, 'America/Rio_Branco'],
    ['Antofagasta', -23.65, -70.4, 'America/Santiago'], ['Puerto Montt', -41.47, -72.94, 'America/Santiago'], ['Punta Arenas', -53.16, -70.91, 'America/Punta_Arenas'],
    ['Stanley', -51.7, -57.85, 'Atlantic/Stanley'], ['Santa Cruz de la Sierra', -17.78, -63.18, 'America/La_Paz'], ['Brasília', -15.79, -47.88, 'America/Sao_Paulo'],
    ['Salvador', -12.97, -38.5, 'America/Bahia'], ['Recife', -8.05, -34.88, 'America/Recife'], ['Fortaleza', -3.73, -38.52, 'America/Fortaleza'],
    ['Belém', -1.46, -48.5, 'America/Belem'], ['Córdoba', -31.42, -64.18, 'America/Argentina/Cordoba'], ['Ushuaia', -54.8, -68.3, 'America/Argentina/Ushuaia'],
    ['Guayaquil', -2.17, -79.92, 'America/Guayaquil'], ['Medellín', 6.24, -75.58, 'America/Bogota'], ['Maracaibo', 10.65, -71.65, 'America/Caracas'],
    ['Scoresbysund', 70.49, -21.97, 'America/Scoresbysund'], ['Danmarkshavn', 76.77, -18.67, 'America/Danmarkshavn'], ['Thule', 76.53, -68.7, 'America/Thule'],
    // Europe
    ['Edinburgh', 55.95, -3.19, 'Europe/London'], ['Porto', 41.15, -8.61, 'Europe/Lisbon'], ['Las Palmas', 28.12, -15.43, 'Atlantic/Canary'],
    ['Funchal', 32.65, -16.91, 'Atlantic/Madeira'], ['Seville', 37.39, -5.98, 'Europe/Madrid'], ['Marseille', 43.3, 5.37, 'Europe/Paris'],
    ['Munich', 48.14, 11.58, 'Europe/Berlin'], ['Budapest', 47.5, 19.04, 'Europe/Budapest'], ['Belgrade', 44.79, 20.45, 'Europe/Belgrade'],
    ['Tirana', 41.33, 19.82, 'Europe/Tirane'], ['Tallinn', 59.44, 24.75, 'Europe/Tallinn'], ['Riga', 56.95, 24.11, 'Europe/Riga'],
    ['Vilnius', 54.69, 25.28, 'Europe/Vilnius'], ['Kaliningrad', 54.71, 20.51, 'Europe/Kaliningrad'], ['Minsk', 53.9, 27.56, 'Europe/Minsk'],
    ['Chișinău', 47.01, 28.86, 'Europe/Chisinau'], ['Sofia', 42.7, 23.32, 'Europe/Sofia'], ['Plovdiv', 42.14, 24.75, 'Europe/Sofia'],
    ['Burgas', 42.5, 27.47, 'Europe/Sofia'], ['Thessaloniki', 40.64, 22.94, 'Europe/Athens'], ['Alexandroupoli', 40.85, 25.87, 'Europe/Athens'],
    ['Nicosia', 35.19, 33.38, 'Asia/Nicosia'], ['Lviv', 49.84, 24.03, 'Europe/Kyiv'], ['Odesa', 46.48, 30.72, 'Europe/Kyiv'], ['Kharkiv', 49.99, 36.23, 'Europe/Kyiv'],
    ['Simferopol', 44.95, 34.1, 'Europe/Simferopol'], ['Edirne', 41.68, 26.56, 'Europe/Istanbul'], ['Izmir', 38.42, 27.14, 'Europe/Istanbul'],
    ['Ankara', 39.93, 32.86, 'Europe/Istanbul'], ['Antalya', 36.9, 30.7, 'Europe/Istanbul'], ['Trabzon', 41.0, 39.72, 'Europe/Istanbul'],
    ['Van', 38.5, 43.38, 'Europe/Istanbul'], ['Gaziantep', 37.07, 37.38, 'Europe/Istanbul'], ['St Petersburg', 59.94, 30.31, 'Europe/Moscow'],
    ['Murmansk', 68.97, 33.08, 'Europe/Moscow'], ['Arkhangelsk', 64.54, 40.54, 'Europe/Moscow'], ['Nizhny Novgorod', 56.33, 44.0, 'Europe/Moscow'],
    ['Kazan', 55.79, 49.12, 'Europe/Moscow'], ['Kirov', 58.6, 49.66, 'Europe/Kirov'], ['Rostov-on-Don', 47.24, 39.71, 'Europe/Moscow'],
    ['Krasnodar', 45.04, 38.98, 'Europe/Moscow'], ['Volgograd', 48.71, 44.51, 'Europe/Volgograd'], ['Vorkuta', 67.5, 64.05, 'Europe/Moscow'],
    ['Samara', 53.2, 50.15, 'Europe/Samara'], ['Izhevsk', 56.85, 53.2, 'Europe/Samara'], ['Saratov', 51.53, 46.03, 'Europe/Saratov'],
    ['Ulyanovsk', 54.32, 48.4, 'Europe/Ulyanovsk'], ['Astrakhan', 46.35, 48.04, 'Europe/Astrakhan'], ['Tbilisi', 41.72, 44.79, 'Asia/Tbilisi'],
    ['Yerevan', 40.18, 44.51, 'Asia/Yerevan'], ['Reykjavík north', 65.68, -18.1, 'Atlantic/Reykjavik'],
    // Africa
    ['Rabat', 34.02, -6.84, 'Africa/Casablanca'], ['Marrakesh', 31.63, -8.01, 'Africa/Casablanca'], ['Laayoune', 27.15, -13.2, 'Africa/El_Aaiun'],
    ['Nouakchott', 18.08, -15.98, 'Africa/Nouakchott'], ['Bamako', 12.64, -8.0, 'Africa/Bamako'], ['Ouagadougou', 12.37, -1.52, 'Africa/Ouagadougou'],
    ['Abidjan', 5.36, -4.01, 'Africa/Abidjan'], ['Conakry', 9.64, -13.58, 'Africa/Conakry'], ['Freetown', 8.48, -13.23, 'Africa/Freetown'],
    ['Monrovia', 6.29, -10.76, 'Africa/Monrovia'], ['Tunis', 36.81, 10.18, 'Africa/Tunis'], ['Tripoli', 32.89, 13.19, 'Africa/Tripoli'],
    ['Niamey', 13.51, 2.11, 'Africa/Niamey'], ['N’Djamena', 12.13, 15.06, 'Africa/Ndjamena'], ['Douala', 4.05, 9.77, 'Africa/Douala'],
    ['Luanda', -8.84, 13.23, 'Africa/Luanda'], ['Kano', 12.0, 8.52, 'Africa/Lagos'], ['Lubumbashi', -11.66, 27.48, 'Africa/Lubumbashi'],
    ['Kisangani', 0.52, 25.19, 'Africa/Lubumbashi'], ['Goma', -1.68, 29.22, 'Africa/Lubumbashi'], ['Mbandaka', 0.05, 18.26, 'Africa/Kinshasa'],
    ['Kigali', -1.94, 30.06, 'Africa/Kigali'], ['Bujumbura', -3.36, 29.36, 'Africa/Bujumbura'], ['Lusaka', -15.39, 28.32, 'Africa/Lusaka'],
    ['Lilongwe', -13.96, 33.79, 'Africa/Blantyre'], ['Maputo', -25.97, 32.57, 'Africa/Maputo'], ['Gaborone', -24.65, 25.91, 'Africa/Gaborone'],
    ['Windhoek', -22.56, 17.08, 'Africa/Windhoek'], ['Khartoum', 15.5, 32.56, 'Africa/Khartoum'], ['Port Sudan', 19.62, 37.22, 'Africa/Khartoum'],
    ['Nyala', 12.05, 24.88, 'Africa/Khartoum'], ['Juba', 4.85, 31.58, 'Africa/Juba'], ['Kampala', 0.35, 32.58, 'Africa/Kampala'],
    ['Dar es Salaam', -6.79, 39.21, 'Africa/Dar_es_Salaam'], ['Mogadishu', 2.05, 45.32, 'Africa/Mogadishu'], ['Antananarivo', -18.88, 47.51, 'Indian/Antananarivo'],
    ['Asmara', 15.32, 38.93, 'Africa/Asmara'], ['Djibouti', 11.59, 43.15, 'Africa/Djibouti'], ['Saint-Denis', -20.88, 55.45, 'Indian/Reunion'],
    ['Victoria (Seychelles)', -4.62, 55.45, 'Indian/Mahe'],
    // Asia
    ['Damascus', 33.51, 36.28, 'Asia/Damascus'], ['Aleppo', 36.2, 37.16, 'Asia/Damascus'], ['Amman', 31.95, 35.93, 'Asia/Amman'],
    ['Aqaba', 29.53, 35.01, 'Asia/Amman'], ['Tel Aviv', 32.09, 34.78, 'Asia/Jerusalem'], ['Gaza', 31.5, 34.47, 'Asia/Gaza'],
    ['Jeddah', 21.49, 39.19, 'Asia/Riyadh'], ['Basra', 30.51, 47.81, 'Asia/Baghdad'], ['Kuwait City', 29.38, 47.99, 'Asia/Kuwait'],
    ['Manama', 26.23, 50.59, 'Asia/Bahrain'], ['Sanaa', 15.37, 44.19, 'Asia/Aden'], ['Aden', 12.79, 45.02, 'Asia/Aden'],
    ['Muscat', 23.59, 58.41, 'Asia/Muscat'], ['Abu Dhabi', 24.45, 54.38, 'Asia/Dubai'], ['Mashhad', 36.3, 59.6, 'Asia/Tehran'],
    ['Lahore', 31.55, 74.34, 'Asia/Karachi'], ['Islamabad', 33.68, 73.05, 'Asia/Karachi'], ['Samarkand', 39.65, 66.96, 'Asia/Samarkand'],
    ['Dushanbe', 38.56, 68.79, 'Asia/Dushanbe'], ['Ashgabat', 37.96, 58.33, 'Asia/Ashgabat'], ['Aktobe', 50.28, 57.21, 'Asia/Aqtobe'],
    ['Atyrau', 47.11, 51.92, 'Asia/Atyrau'], ['Oral', 51.23, 51.37, 'Asia/Oral'], ['Astana', 51.17, 71.45, 'Asia/Almaty'],
    ['Oskemen', 49.95, 82.61, 'Asia/Almaty'], ['Qostanay', 53.21, 63.63, 'Asia/Qostanay'], ['Bishkek', 42.87, 74.59, 'Asia/Bishkek'],
    ['Yekaterinburg', 56.84, 60.61, 'Asia/Yekaterinburg'], ['Chelyabinsk', 55.16, 61.4, 'Asia/Yekaterinburg'], ['Perm', 58.01, 56.25, 'Asia/Yekaterinburg'],
    ['Ufa', 54.74, 55.97, 'Asia/Yekaterinburg'], ['Orenburg', 51.77, 55.1, 'Asia/Yekaterinburg'], ['Tyumen', 57.15, 65.53, 'Asia/Yekaterinburg'],
    ['Surgut', 61.25, 73.4, 'Asia/Yekaterinburg'], ['Salekhard', 66.53, 66.6, 'Asia/Yekaterinburg'], ['Omsk', 54.99, 73.37, 'Asia/Omsk'],
    ['Novosibirsk', 55.03, 82.92, 'Asia/Novosibirsk'], ['Tomsk', 56.5, 84.97, 'Asia/Tomsk'], ['Barnaul', 53.35, 83.78, 'Asia/Barnaul'],
    ['Novokuznetsk', 53.76, 87.11, 'Asia/Novokuznetsk'], ['Khovd', 48.01, 91.64, 'Asia/Hovd'], ['Krasnoyarsk', 56.01, 92.85, 'Asia/Krasnoyarsk'],
    ['Kyzyl', 51.72, 94.45, 'Asia/Krasnoyarsk'], ['Norilsk', 69.35, 88.2, 'Asia/Krasnoyarsk'], ['Dikson', 73.51, 80.55, 'Asia/Krasnoyarsk'],
    ['Irkutsk', 52.29, 104.3, 'Asia/Irkutsk'], ['Bratsk', 56.15, 101.63, 'Asia/Irkutsk'], ['Ulan-Ude', 51.83, 107.58, 'Asia/Irkutsk'],
    ['Chita', 52.03, 113.5, 'Asia/Chita'], ['Yakutsk', 62.03, 129.73, 'Asia/Yakutsk'], ['Mirny', 62.54, 113.96, 'Asia/Yakutsk'],
    ['Tiksi', 71.64, 128.87, 'Asia/Yakutsk'], ['Khandyga', 62.65, 135.55, 'Asia/Khandyga'], ['Ust-Nera', 64.57, 143.2, 'Asia/Ust-Nera'],
    ['Khabarovsk', 48.48, 135.08, 'Asia/Vladivostok'], ['Magadan', 59.56, 150.8, 'Asia/Magadan'], ['Yuzhno-Sakhalinsk', 46.96, 142.74, 'Asia/Sakhalin'],
    ['Srednekolymsk', 67.45, 153.71, 'Asia/Srednekolymsk'], ['Petropavlovsk-Kamchatsky', 53.02, 158.65, 'Asia/Kamchatka'], ['Anadyr', 64.73, 177.51, 'Asia/Anadyr'],
    ['Ulaanbaatar', 47.89, 106.91, 'Asia/Ulaanbaatar'], ['Choibalsan', 48.07, 114.53, 'Asia/Ulaanbaatar'], ['Urumqi', 43.83, 87.62, 'Asia/Shanghai'],
    ['Kashgar', 39.47, 75.99, 'Asia/Shanghai'], ['Lhasa', 29.65, 91.11, 'Asia/Shanghai'], ['Chengdu', 30.57, 104.07, 'Asia/Shanghai'],
    ['Harbin', 45.8, 126.53, 'Asia/Shanghai'], ['Hohhot', 40.84, 111.75, 'Asia/Shanghai'], ['Kunming', 25.04, 102.71, 'Asia/Shanghai'],
    ['Guangzhou', 23.13, 113.26, 'Asia/Shanghai'], ['Macau', 22.2, 113.54, 'Asia/Macau'], ['Pyongyang', 39.04, 125.76, 'Asia/Pyongyang'],
    ['Sapporo', 43.06, 141.35, 'Asia/Tokyo'], ['Fukuoka', 33.59, 130.4, 'Asia/Tokyo'], ['Thimphu', 27.47, 89.64, 'Asia/Thimphu'],
    ['Chennai', 13.08, 80.27, 'Asia/Kolkata'], ['Bengaluru', 12.97, 77.59, 'Asia/Kolkata'], ['Guwahati', 26.14, 91.74, 'Asia/Kolkata'],
    ['Port Blair', 11.62, 92.73, 'Asia/Kolkata'], ['Mandalay', 21.98, 96.08, 'Asia/Yangon'], ['Hanoi', 21.03, 105.85, 'Asia/Ho_Chi_Minh'],
    ['Phnom Penh', 11.56, 104.93, 'Asia/Phnom_Penh'], ['Vientiane', 17.98, 102.63, 'Asia/Vientiane'], ['Chiang Mai', 18.79, 98.98, 'Asia/Bangkok'],
    ['Medan', 3.6, 98.67, 'Asia/Jakarta'], ['Palembang', -2.99, 104.76, 'Asia/Jakarta'], ['Pontianak', -0.03, 109.33, 'Asia/Pontianak'],
    ['Palangka Raya', -2.21, 113.92, 'Asia/Pontianak'], ['Banjarmasin', -3.32, 114.59, 'Asia/Makassar'], ['Balikpapan', -1.27, 116.83, 'Asia/Makassar'],
    ['Makassar', -5.15, 119.43, 'Asia/Makassar'], ['Denpasar', -8.65, 115.22, 'Asia/Makassar'], ['Kupang', -10.18, 123.6, 'Asia/Makassar'],
    ['Manado', 1.47, 124.84, 'Asia/Makassar'], ['Ambon', -3.7, 128.18, 'Asia/Jayapura'], ['Jayapura', -2.53, 140.72, 'Asia/Jayapura'],
    ['Sorong', -0.88, 131.26, 'Asia/Jayapura'], ['Dili', -8.56, 125.57, 'Asia/Dili'], ['Kuching', 1.55, 110.36, 'Asia/Kuching'],
    ['Kota Kinabalu', 5.98, 116.07, 'Asia/Kuching'], ['Bandar Seri Begawan', 4.9, 114.94, 'Asia/Brunei'], ['Davao', 7.19, 125.46, 'Asia/Manila'],
    // Oceania
    ['Cairns', -16.92, 145.77, 'Australia/Brisbane'], ['Townsville', -19.26, 146.82, 'Australia/Brisbane'], ['Mount Isa', -20.73, 139.49, 'Australia/Brisbane'],
    ['Longreach', -23.44, 144.25, 'Australia/Brisbane'], ['Charleville', -26.4, 146.24, 'Australia/Brisbane'], ['Cunnamulla', -28.07, 145.68, 'Australia/Brisbane'],
    ['Goondiwindi', -28.55, 150.31, 'Australia/Brisbane'], ['Toowoomba', -27.56, 151.95, 'Australia/Brisbane'], ['Gold Coast', -28.02, 153.4, 'Australia/Brisbane'],
    ['Birdsville', -25.9, 139.35, 'Australia/Brisbane'], ['Tibooburra', -29.43, 142.01, 'Australia/Sydney'], ['Bourke', -30.09, 145.94, 'Australia/Sydney'],
    ['Moree', -29.47, 149.85, 'Australia/Sydney'], ['Lismore', -28.81, 153.28, 'Australia/Sydney'], ['Tamworth', -31.09, 150.93, 'Australia/Sydney'],
    ['Dubbo', -32.25, 148.6, 'Australia/Sydney'], ['Wagga Wagga', -35.11, 147.37, 'Australia/Sydney'], ['Canberra', -35.28, 149.13, 'Australia/Sydney'],
    ['Hobart', -42.88, 147.33, 'Australia/Hobart'], ['Mildura', -34.21, 142.14, 'Australia/Melbourne'], ['Broken Hill', -31.95, 141.47, 'Australia/Broken_Hill'],
    ['Alice Springs', -23.7, 133.88, 'Australia/Darwin'], ['Tennant Creek', -19.65, 134.19, 'Australia/Darwin'], ['Yulara', -25.24, 130.99, 'Australia/Darwin'],
    ['Kulgera', -25.84, 133.3, 'Australia/Darwin'], ['Katherine', -14.47, 132.26, 'Australia/Darwin'], ['Marla', -27.3, 133.62, 'Australia/Adelaide'],
    ['Oodnadatta', -27.55, 135.45, 'Australia/Adelaide'], ['Coober Pedy', -29.01, 134.75, 'Australia/Adelaide'], ['Port Augusta', -32.49, 137.77, 'Australia/Adelaide'],
    ['Ceduna', -32.13, 133.68, 'Australia/Adelaide'], ['Kalgoorlie', -30.75, 121.47, 'Australia/Perth'], ['Broome', -17.96, 122.24, 'Australia/Perth'],
    ['Lae', -6.72, 146.99, 'Pacific/Port_Moresby'], ['Arawa', -6.23, 155.57, 'Pacific/Bougainville'], ['Kingston (Norfolk)', -29.05, 167.96, 'Pacific/Norfolk'],
    ['Port Vila', -17.73, 168.32, 'Pacific/Efate'], ['Christchurch', -43.53, 172.64, 'Pacific/Auckland'], ['Dunedin', -45.88, 170.5, 'Pacific/Auckland'],
    ['Tarawa', 1.33, 172.98, 'Pacific/Tarawa'], ['Funafuti', -8.52, 179.2, 'Pacific/Funafuti'], ['Yaren', -0.55, 166.92, 'Pacific/Nauru'],
    ['Kanton', -2.81, -171.67, 'Pacific/Kanton'], ['Rarotonga', -21.21, -159.78, 'Pacific/Rarotonga'], ['Alofi', -19.06, -169.92, 'Pacific/Niue'],
    ['Rikitea', -23.12, -134.97, 'Pacific/Gambier'], ['Adamstown', -25.07, -130.1, 'Pacific/Pitcairn'], ['Palikir', 6.92, 158.16, 'Pacific/Pohnpei'],
    ['Koror', 7.34, 134.48, 'Pacific/Palau'], ['Saipan', 15.18, 145.75, 'Pacific/Saipan'], ['Fakaofo', -9.38, -171.22, 'Pacific/Fakaofo'],
    ['Mata-Utu', -13.28, -176.17, 'Pacific/Wallis'],
];

const folder = process.argv[2];
const load = async name => {
    if (folder) return JSON.parse(readFileSync(join(folder, FILES[name]), 'utf8'));
    const url = `${BASE}/${FILES[name]}`, response = await fetch(url);
    if (!response.ok) throw new Error(`first-light-data: ${url} answered ${response.status}`);
    return response.json();
};

// World Clock's cities are anchors too.
const context = vm.createContext({});
vm.runInContext(readFileSync(join(ROOT, 'web/wallpapers/world-clock/world-cities.js'), 'utf8') + '\nthis.CITIES = WORLD_CITIES;', context);
const anchors = [...context.CITIES.map(c => [c.name, c.lat, c.lon, c.zone]), ...ANCHORS];
for (const [name, , , zone] of anchors) {
    try { new Intl.DateTimeFormat('en', { timeZone: zone }); } catch { throw new Error(`first-light-data: ${name}'s ${zone} isn't a zone Intl knows`); }
}

const [zones, places] = await Promise.all([load('zones'), load('places')]);

// ---- The grid: which polygon each cell's centre is in ------------------------

const polygons = feature => {
    const g = feature.geometry;
    return !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
};
const cell = new Int16Array(W * H).fill(-1);
zones.features.forEach((feature, f) => {
    // Even-odd scanlines over every ring of the feature, a row at a time.
    const edges = [];
    for (const poly of polygons(feature)) for (const ring of poly) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) edges.push([ring[j][0], ring[j][1], ring[i][0], ring[i][1]]);
    }
    for (let y = 0; y < H; y++) {
        const lat = 90 - (y + 0.5) * STEP, xs = [];
        for (const [x0, y0, x1, y1] of edges) {
            if ((y0 > lat) !== (y1 > lat)) xs.push(x0 + (lat - y0) / (y1 - y0) * (x1 - x0));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
            const from = Math.max(0, Math.ceil((xs[k] + 180) / STEP - 0.5)), to = Math.min(W - 1, Math.floor((xs[k + 1] + 180) / STEP - 0.5));
            for (let x = from; x <= to; x++) cell[y * W + x] = f;
        }
    }
});
const at = (lat, lon) => {
    const y = Math.min(H - 1, Math.max(0, Math.floor((90 - lat) / STEP))), x = ((Math.floor((lon + 180) / STEP) % W) + W) % W;
    return y * W + x;
};

// ---- Each cell's zone ---------------------------------------------------------

// The anchors in each polygon (a coastal city whose cell is sea looks a few
// cells round for land of its own).
const isSea = f => f < 0 || !zones.features[f].properties.tz_name1st && /Ocean|Siberia/.test(zones.features[f].properties.places || '');
const inside = new Map();
for (const anchor of anchors) {
    const [, lat, lon] = anchor;
    let f = cell[at(lat, lon)];
    for (let r = 1; r <= 4 && isSea(f); r++) {
        for (let dy = -r; dy <= r && isSea(f); dy++) for (let dx = -r; dx <= r && isSea(f); dx++) {
            const g = cell[at(lat + dy * STEP, lon + dx * STEP)];
            if (!isSea(g)) f = g;
        }
    }
    if (f < 0) continue;
    if (!inside.has(f)) inside.set(f, []);
    inside.get(f).push(anchor);
}

// Zones that keep the same offset as each other all through the years ahead
// (sampled twice a month, 2025 to 2032) are one zone: the first one met.
const offsetAt = (zone, ms) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
        .formatToParts(new Date(ms)).map(x => [x.type, +x.value]));
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 60000) * 60000) / 60000);
};
const SAMPLES = [];
for (let y = 2025; y <= 2032; y++) for (let m = 0; m < 12; m++) for (const d of [1, 15]) SAMPLES.push(Date.UTC(y, m, d, 12));
const behaviour = new Map(), canonical = new Map();
const own = new Set(context.CITIES.map(c => c.zone));
const canonicalOf = name => {
    if (typeof name === 'number') return name;
    if (!canonical.has(name)) {
        const offsets = SAMPLES.map(ms => offsetAt(name, ms)), key = offsets.join(',');
        // A zone that never changes is just its offset.
        if (!behaviour.has(key)) behaviour.set(key, offsets.every(o => o === offsets[0]) ? offsets[0] : name);
        const merged = behaviour.get(key);
        // Two World Clock cities' zones never merge with each other: whether
        // they agree depends on the tz data that made this file, and a newer
        // one can split them (Edmonton and Denver did).
        canonical.set(name, own.has(name) && typeof merged === 'string' && merged !== name && own.has(merged) ? name : merged);
    }
    return canonical.get(name);
};
// Where zones merge, a World Clock city's zone names the group (most
// populous first, as World Clock lists them): Denver, not Edmonton, so the
// city answers for its own cells even when a newer tz data splits the two.
for (const c of context.CITIES) canonicalOf(c.zone);
const names = [], index = new Map();
const zoneId = raw => {
    const name = canonicalOf(raw);
    if (!index.has(name)) { index.set(name, names.length); names.push(name); }
    return index.get(name);
};
// A polygon without an anchor keeps Natural Earth's offset, in minutes.
const fixed = f => zoneId(Math.round((f < 0 ? 0 : zones.features[f].properties.zone) * 60));
const grid = new Uint8Array(W * H);
for (let y = 0; y < H; y++) {
    const lat = 90 - (y + 0.5) * STEP, k = Math.cos(lat * Math.PI / 180);
    for (let x = 0; x < W; x++) {
        const f = cell[y * W + x], list = inside.get(f);
        if (f < 0) { grid[y * W + x] = zoneId(Math.round((x * STEP - 180) / 15) * 60); continue; }
        if (!list) { grid[y * W + x] = fixed(f); continue; }
        const lon = x * STEP - 180 + STEP / 2;
        let best = null, bestD = Infinity;
        for (const a of list) {
            let dl = Math.abs(lon - a[2]);
            if (dl > 180) dl = 360 - dl;
            const d = (lat - a[1]) ** 2 + (dl * k) ** 2;
            if (d < bestD) { bestD = d; best = a; }
        }
        grid[y * W + x] = zoneId(best[3]);
    }
}

// Rows as runs: a zone's letter (base 64 and then punctuation, for up to 90
// zones), then the run's length in base 64 (one letter under 32, else two:
// 32 + the 64s, then the rest); a row like the one above is "=".
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const ZONE = B64 + '!#$%&()*,-.:;<>?@[]^_{|}~';
if (names.length > ZONE.length) throw new Error(`first-light-data: ${names.length} zones won't fit a letter`);
const length = n => n < 32 ? B64[n] : B64[32 + (n >> 6)] + B64[n & 63];
const rows = [];
let previous = null;
for (let y = 0; y < H; y++) {
    let text = '';
    for (let x = 0; x < W;) {
        let n = 1;
        while (x + n < W && grid[y * W + x + n] === grid[y * W + x]) n++;
        text += ZONE[grid[y * W + x]] + length(n);
        x += n;
    }
    rows.push(text === previous ? '=' : text);
    previous = text;
}

// ---- The lights -----------------------------------------------------------------

// Every populated place: lon and lat in tenths of a degree from (−180, −90),
// and its size on a log scale (0: a village, 15: a megacity), packed into
// five base-64 letters.
const lights = places.features.map(f => f.properties).filter(p => p.pop_max > 0)
    .map(p => {
        const x = Math.round((p.longitude + 180) * 10) % 3600, y = Math.max(0, Math.min(1800, Math.round((p.latitude + 90) * 10)));
        const size = Math.max(0, Math.min(15, Math.round((Math.log10(p.pop_max) - 3) * 3.2)));
        return { x, y, size };
    })
    .sort((a, b) => a.y - b.y || a.x - b.x || a.size - b.size);
const pack = ({ x, y, size }) => {
    const n = x * 1801 * 16 + y * 16 + size;    // < 2^27
    return B64[(n >> 24) & 63] + B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
};

const quote = s => JSON.stringify(s);
const text = `// First Light's data, from Natural Earth (public domain, see THIRD_PARTY.md).
// Generated by \`make first-light-data\` (tools/first-light-data.mjs); don't
// edit by hand.
//
// FIRST_LIGHT_ZONES: the time zones as a grid of ${W} × ${H} cells (${STEP}° each,
// from 180°W and 90°N). \`names\` are the zones: an IANA name (the offset on
// any night comes from Intl), or a fixed offset in minutes (the open sea,
// Antarctica). Each row is runs: the zone's base-64 letter, then the run's
// length, one base-64 letter under 32, else two (32 + length / 64, then
// length % 64); "=" repeats the row above.
//
// FIRST_LIGHT_PLACES: every populated place, five base-64 letters each: a
// number that is (lon + 180) × 10 × 1801 × 16 + (lat + 90) × 10 × 16 + size,
// size on a log scale from 0 (a village) to 15 (a megacity).

const FIRST_LIGHT_ZONES = {
    step: ${STEP},
    width: ${W},
    height: ${H},
    names: [${names.map(quote).join(', ')}],
    rows: [
${rows.map(r => `        ${quote(r)},`).join('\n')}
    ],
};

const FIRST_LIGHT_PLACES = ${quote(lights.map(pack).join(''))};
`;
writeFileSync(OUT, text);
const lost = anchors.length - [...inside.values()].reduce((s, l) => s + l.length, 0);
console.log(`first-light-data: ${names.length} zones, ${rows.filter(r => r !== '=').length} distinct rows, ${lights.length} places, ${lost} anchors at sea, ${(Buffer.byteLength(text) / 1024).toFixed(1)} KB → web/wallpapers/first-light/first-light-data.js`);
