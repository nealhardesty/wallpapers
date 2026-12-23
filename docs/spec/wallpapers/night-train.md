### 10.16 Night Train (`night-train`, owner pick)

The view from a train window at night: the land sliding past at different
speeds, rain streaking sideways, tunnels, stations.

- **Journey:** `route.js` is pure: a seeded route of countryside, river
  bridge, town, coast, tunnel and station. The first station comes within
  140 s, then one every 150–260 s; tunnels start after 70 s and one is forced
  by 200 s; 300 seeds each pass a tunnel and a station inside 10 minutes. A
  braking curve stops the platform's middle at the window for 16–30 s.
- **Layers:** far (horizon hills, moon, cloud), middle (towns as clusters of
  lights, a distant road with headlights), near (catenary poles, fences,
  trees, signals) and the glass, scrolled by elapsed time at speeds for their
  depth. Middle and near are 512 px tiles painted once from the route as they
  scroll in.
- **Glass:** rain streaks run diagonally backwards, steeper as the train
  slows. The carriage's reflection (seat backs, a reading lamp, a cat in a
  basket) shows only in tunnels, where the scene goes black and lamps flash
  past.
- **Settings:** `rain`, `speed`, `stations`, `tunnels`, `reflection`,
  `frame`, `palette` (blue night, sodium, snow route with falling flakes).
- **Cost:** low (1.4% busy at High). A dry platform idles at about a frame a
  second. Low drops the reflection and the streaks' softness, and halves the
  near detail.
