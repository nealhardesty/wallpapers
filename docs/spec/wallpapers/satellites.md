### 10.20 Satellites (`satellites`, owner pick)

The sky over you as it darkens, with real satellites crossing it: the
space station, the brightest rocket bodies, and dozens of others, each a
moving point of light.

- **Data:** CelesTrak's general-perturbation elements as JSON,
  `https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=json`
  (about 150 of the brightest), keyless, `*` CORS. CelesTrak asks clients to
  fetch no more often than the data updates and blocks abusers, so elements
  are cached per group, fetched at most every 12 h (an hour after a failure),
  and labelled stale after 3 days. Offline: seeded sample orbits, labelled.
  `make bench` blocks CelesTrak.
- **Propagation:** full near-Earth SGP4 written from Spacetrack Report #3 as
  revised by Vallado et al. (2006), matching the verification vectors to under
  a metre. A J2-secular-only model measured 11–26 km off over 2–3 days
  (1.5–3°), so it was dropped. Deep-space orbits are skipped.
- **Visibility:** the sun below −6° (computed in code), the satellite above
  the ridge and still in sunlight (a shadow cylinder with a 60 km soft edge),
  which is why passes appear just after dusk and before dawn. In Earth's
  shadow it fades out mid-sky, as real ones do. Unseen ones are optional faint
  rings (`ghosts`).
- **Location:** §10.1. Without it, a sky for a generic latitude and a note
  saying so.
- **Scene:** a stereographic sky with a flat horizon and a silhouette on it
  (hills, forest, flat); colour from the sun per pixel on a 128-px image every
  30 s; a seeded starfield; the station brighter, with a label. A tap on a
  satellite shows its name, height and speed.
- **Settings:** `group` (visual, stations, both), `facing`, `horizon`,
  `labels` (stations, all, none), `satelliteSize`, `trails`, `ghosts`,
  `stars`, `milkyWay`, `tapInfo`. Key `N`: the next station pass.
- **Cost:** low; positions are recomputed once a second and interpolated.
  `motion: 'slow'`. Its smoke checks are in `tools/smoke/player.mjs`.
