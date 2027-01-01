# Guwahati: Lahe Lahe — Road Topology Overhaul, Solid Collisions & AAA Camera Plan

Eliminate overlapping twin roads, tight junction clusters, spline ribbon hooks, object pass-throughs, and road fall-through bugs while introducing dusk-to-dawn boundary streetlamps, solid median dividers, a wide high-vantage AAA chase camera, and a streamlined codebase.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> All three core engineering directions below were confirmed and lock the scope of this overhaul:

- **Road & Curve Cleanup**: Aggressively merge overlapping twin carriageways into unified divided corridors, split unshared at-grade ground crossings into true welded intersections, collapse tight junction clusters (`< 18 m`), deduplicate spline control points so every curve banks smoothly without inner-edge folds, and ease steep flyover ramps (`<= 12%` slope) with a `35 m` river bridge crest.
- **Boundary Streetlamps & Median Dividers**: Mount gooseneck streetlamps cleanly along valid outer road boundaries/curbs and separate wide `4+` lane divided highways with solid concrete Jersey median dividers (automatically skipping junction throats and rotaries)—both backed by collision hulls and automatic evening (`17:30`) to sunrise (`05:45`) lighting.
- **Wide High-Vantage AAA Chase Camera**: Reframe the default driving view with a higher, pulled-back chase camera vantage (`~10.5–12.8 m`), `64°–78°` speed-reactive FOV, and corner apex look-ahead so Guwahati's flyovers, 35 m Brahmaputra bridges, and outer hill skyline feel expansive.

---

### 1. Overview & Core Concept

- **What It Does**: Stabilizes the entire Guwahati driving world geometrically and physically across five synchronized improvements:
  1. **Clean Connected Road Topology**: Splits all disconnected at-grade crossings into shared nodes, welds clustered multi-node pockets into single intersections, merges parallel twin carriageways into single divided highways, and normalizes arterial connector widths so junctions and aprons align cleanly without Z-fighting.
  2. **Smooth Spline & Slope Geometry**: Strips endpoint-duplicate spline control points that caused `170°` exit hooks, applies curvature-radius smoothing (`curvature * halfWidth < 0.72`) so asphalt ribbons never twist or fold, eases steep flyover ramp approaches to `<= 12%`, and tunes bridge crests to `35 m`.
  3. **Zero-Fall-Through & Zero-Ghosting Physics**: Evaluates all overlapping road/flyover/bridge decks simultaneously by matching vehicle elevation rather than stopping at the first deck match, sub-steps fast physics frames (`2–4` substeps) to stop high-speed tunneling across ramp seams, and gives every guardrail, ramp parapet, boundary streetlamp, signal pole, median divider, gantry stanchion, and AI vehicle solid OBB collision.
  4. **Dusk-to-Dawn Boundary Streetlamps & Median Dividers**: Filters streetlamp placement away from intersecting carriageways and junction aprons, pairs wide divided arteries with physical concrete Jersey dividers, and drives lamp bulbs/tarmac light pools on a smooth evening-through-dawn cycle (`17:30` sunset through dark night, turning off at `05:45` sunrise).
  5. **Wide AAA Camera & Clean Codebase**: Elevates and widens the chase camera to showcase city scale while pruning dead road classes, unused helper code, and redundant geometry fallbacks.
- **Target Audience**: Drivers exploring Guwahati's highways, bridges, and elevated flyovers who expect fluid intersections, predictable physics without falling off/through decks, and dramatic open-world scale.
- **Key Value**: Turns messy OSM street overlaps and fragile elevation checks into a reliable, studio-clean driving foundation where every road connects smoothly, lighting responds naturally to time of day, and cars always stay grounded on drivable surfaces.

---

### 2. User Experience & Visual Design

- **Key User Flows**:
  - **Seamless Junction & Highway Navigation**: Exiting Paltan Bazaar onto GS Road, Jalukbari, or Maligaon no longer crosses phantom double-asphalt strips or sudden road kinks; intersections open cleanly with crisp stop lines, median breaks, and connected GPS routing across every crossing.
  - **High-Speed Bridge & Flyover Crossing**: Climbing Chandmari Railway Flyover (`<= 12%` smoothed approach), Maligaon Flyover (`15 m`), or Kumar Bhaskar Varma Setu (`35 m`) feels uninterrupted—tires never clip under ramp seams or snap into riverbed terrain below, and ramp parapets block accidental drop-offs right from ground entry.
  - **Evening-to-Sunrise Lighting Transition**: As golden hour deepens around `17:30`, outer boundary streetlamps ignite warm sodium/LED pools along dark curbs and wet monsoon asphalt, glowing steadily through midnight and switching cleanly off as daylight breaks near `05:45`.
  - **Expansive AAA Chase Framing**: Accelerating on divided highways widens the FOV (`64°` up to `78°`) from a slightly higher rear vantage, keeping the entire multi-lane highway, median dividers, overhead gantries, and Brahmaputra horizon comfortably in frame while preserving crisp cornering sightlines.
- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Cohesive Indian urban highway realism—clean single-surface asphalt corridors, crisp concrete Jersey medians with subtle hazard stripes, dark-galvanized boundary streetlamps casting warm pools at dusk, and unobstructed Brahmaputra bridge silhouettes.
  - *HUD & Typography Posture*: Retained dark-slate opaque telemetry cards (`#13181b`, crisp `rgba(255,255,255,0.12)` borders, zero `backdrop-blur`), Assamese gold accents (`#e0a92b`), and `tabular-nums` speed/elevation readouts—kept tucked tightly to screen edges so the widened AAA chase camera maximizes open city visibility.
- **Interactive Feedback & Motion**:
  - Glancing a Jersey median barrier, boundary streetlamp pole, or AI vehicle deflects the car smoothly along the tangent with scrape sparks/sound rather than passing through or snagging; cornering cameras lean into banked bends while high speeds gently widen perspective.

---

### 3. Key Product Decisions & Trade-Offs

- **Boundary Streetlamps + Concrete Jersey Medians vs. Center-Median Light Poles**
  - *Chosen Approach*: Place gooseneck streetlamps along valid outer road boundaries/curbs (with collision OBBs and carriageway clearance filtering) and reserve road centers on `4+` lane divided roads for continuous concrete Jersey dividers with clean junction cutouts.
  - *Why*: Eliminates floating or road-blocking light poles inside complex multi-arm intersections while keeping opposing highway traffic physically separated and protected by solid concrete barriers.
  - *Alternatives Considered*: Mounting double-arm poles down every road center—rejected because uneven junctions and merging ramps leave poles exposed inside active driving lanes.

- **Topological Merge & Crossing Split vs. Raw Parallel Polyline Rendering**
  - *Chosen Approach*: Programmatically split unshared at-grade crossings, weld clusters within `18 m`, collapse overlapping same-corridor twin carriageways (`<= 18 m` lateral separation) into unified divided roads, deduplicate endpoints, and clamp sharp ribbon corners (`curv * hw < 0.72`).
  - *Why*: Permanently eliminates coplanar asphalt Z-fighting, broken disconnected crossings, overlapping crosswalk aprons, and inner-edge spline folds at the data source rather than masking them with thicker meshes.
  - *Alternatives Considered*: Hiding overlap visually with elevation offsets—rejected because physics, GPS routing, and AI traffic would still hit phantom seams and broken connectivity.

- **Elevated Elevation-Aware Multi-Deck Query & Sub-Stepped Physics vs. Single-Step Nearest-Deck Lookup**
  - *Chosen Approach*: Score **all** overlapping elevated decks at `(x, z)` against `currentY` with smooth ramp-entry latching and run `2–4` physics substeps whenever speed or elevation change crosses safety thresholds, backed by zero-gap static + ramp OBB colliders.
  - *Why*: Directly fixes the two causes of cars falling through roads—early-returning a wrong overlapping edge or stepping past a narrow ramp threshold in a single frame—without adding external physics engine overhead.
  - *Alternatives Considered*: Fixed global vertical raycasting onto every scene mesh per wheel per frame—rejected due to excessive CPU/BVH cost across hundreds of highway props.

- **Lean Unified Codebase Cleanup**
  - *Chosen Approach*: Remove obsolete `market`-alley branches, unused projection/helper functions, and duplicate material/geometry paths across road, graph, and world modules.
  - *Why*: Prevents stale road rules or legacy fallbacks from subtly re-introducing z-fighting, orphaned colliders, or dead lighting loops.
  - *Alternatives Considered*: Leaving unused helpers dormant for hypothetical future use—rejected because dormant road paths complicate debugging and inflate bundle/startup work.

---

### 4. Technical Architecture & Data Strategy

```
┌────────────────────────────────────────────────────────────────────────────┐
│                   CLEANED GUWAHATI TOPOLOGY PIPELINE                       │
│ Split Crossings -> Cluster Weld (<18m) -> Merge Twins -> Smooth & De-Hook  │
└──────────────┬───────────────────────────────────────────┬─────────────────┘
               │                                           │
               ▼                                           ▼
┌─────────────────────────────────┐         ┌────────────────────────────────┐
│   BOUNDARY PROPS & AUTO LIGHTS  │         │  SUB-STEPPED SOLID PHYSICS     │
│ • Clearance-Checked Curb Lamps  │         │ • Multi-Deck Elevation Solver  │
│ • Divided-Road Jersey Medians   │◄───────►│ • Parapet, Pole & Median OBBs  │
│ • 17:30 Dusk -> 05:45 Dawn Glow │         │ • AI-vs-AI OBB Separation      │
└──────────────┬──────────────────┘         └──────────────┬─────────────────┘
               │                                           │
               ▼                                           ▼
┌────────────────────────────────────────────────────────────────────────────┐
│              HIGH-VANTAGE AAA CHASE CAMERA & CLEAN CODEBASE                │
│  10.5–12.8m Elevated Vantage · 64°–78° Speed FOV · Zero Dead Road Branches │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - **Cleaned Road Graph**: Every crossing shares an exact junction node; parallel same-corridor twins merge into `divided` arteries carrying a `hasMedian` eligibility flag (true only outside junction/rotary throat zones); `midPoints` are filtered to forbid near-duplicate endpoint reversals; and flyover ramp grades stay within `12%` up to `15 m` decks while bridges crest cleanly at `35 m`.
  - **Unified Collision Registry**: Static OBB entries classify `'pier' | 'barrier' | 'pillar' | 'gate' | 'pole' | 'median'`, complemented by ground-to-deck continuous parapet/guardrail OBB segments (active at every elevation `y >= 0`) and inter-vehicle OBB separation among AI traffic.
  - **Circadian Lighting State**: A continuous `streetLampFactor` (`0..1`) ramps smoothly on at dusk (`timeOfDay >= 17.3`), sustains full intensity across night (`18.0–05.2`) and heavy rain, and fades to zero cleanly by `05:45` sunrise—driving lamp bulb emission and instanced curb/underpass light pools.

- **Subsystem Upgrade Map**:
  - **Graph Purification & Curve Smoothing**: Executes crossing detection & node splitting, `< 18 m` cluster contraction, parallel-corridor twin merging, endpoint-duplicate deduplication, corner radius/curvature clamping, arterial connector width normalization, and flyover approach extension (`Chandmari` -> `<= 12%` grade) + `KBV Setu` (`35 m` cap), plus removal of unused dead road classes/helpers.
  - **Boundary Lamps & Median Divider Builder**: Places gooseneck streetlamps strictly on valid outer boundaries passing a multi-road proximity check (never standing inside neighboring carriageways or junction aprons), mounts concrete Jersey dividers down eligible `divided` medians with clean intersection cutouts, computes frustum bounding spheres on all instanced pole/arm/bulb/median pools, and registers collision OBBs for every structure.
  - **Zero-Fall-Through Physics & All-Object Collision**: Updates `rideHeightAt()` to compare every candidate elevated deck against `currentY` with ramp-transition hysteresis so cars stay latched on ramps/bridges/flyovers across seams; introduces adaptive sub-stepping inside `stepVehiclePhysics()` to prevent tunneling; removes the `y > 0.4` parapet collision blind spot; and enforces OBB collision against poles, medians, guardrails, gates, piers, and neighboring AI cars.
  - **Wide AAA Camera & Dusk-to-Dawn Atmosphere Loop**: Tunes `chase` camera defaults to a higher, pulled-back vantage (`10.5–12.8 m` trailing distance, elevated pitch, `64°–78°` speed-reactive FOV, and banked apex look-ahead) while refining `updateAtmosphere()` so streetlamps automatically illuminate from evening (`17:30`) until sunrise (`05:45`) and stay dark throughout daylight hours.

- **Interactive Component & State Mapping**:
  - **Time-of-Day / Monsoon Controls**: Moving the time slider past `17:30` or past `05:45` immediately fades all boundary streetlamps and retroreflectors on/off smoothly with zero per-frame mesh rebuilds.
  - **Camera Mode Cycling (`C` key / HUD button)**: Toggles between the upgraded wide high-vantage `Chase` camera, `Close` bumper-tail view, and `First-Person` cockpit view while preserving user look-around orbit and anti-clipping ray pullbacks.
  - **Minimap & Full-City GPS Routing**: Automatically consumes the cleaned, crossing-welded road graph so every route path, turn chevron, and junction pin aligns 1:1 with physical asphalt intersections.
