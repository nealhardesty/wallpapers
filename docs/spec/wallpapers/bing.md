### 4.6 Bing image of the day (`bing`)

Bing's photo of the day, with a small title, date and link over it, and a
select in the panel for today or any of the seven days before. Not an
animation, so it uses no frames.

The photo loads straight from `bing.com`, since plain image loads aren't
subject to CORS. Only the JSON archive API
(`HPImageArchive.aspx?format=js&idx=N&n=1`) is blocked cross-origin, so
`fetchBingImageUrl` in `bing/bing.js` tries each source in turn:

| Source | When it works | Third party sees it? |
|---|---|---|
| `bing.json` beside the page | the page is served. Over http(s), a file: GitHub Pages makes its own daily, and `make bing-json` (`tools/bing.mjs`, gitignored) one for `make serve` and the container. In the Android, Mac and Windows apps, the app answers the request itself, fetching Bing natively | no |
| Bing directly | the extension (`host_permissions`); browsers refuse it cross-origin | no |
| public CORS proxies | only with **"Use public proxies when opened from disk"** on in Bing's Advanced settings (off by default) | yes, and the setting says so |

`bing.json` keeps only the image path, credit, credit link and date of the
last eight images.

When every source fails, a quiet note in the corner says why and what would
help ("serve the folder, or allow public proxies"), instead of a black
screen. The overlay and the note sit above the host's inset. They are built
with `textContent`, never HTML, since the text comes from Bing's JSON, and
only `https:` credit links are followed.

Photos are their owners', shown with Bing's credit and never stored here
(`THIRD_PARTY.md`).
