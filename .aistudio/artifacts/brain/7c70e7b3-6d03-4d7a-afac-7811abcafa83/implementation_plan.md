# Guwahati: Lahe Lahe — Full Code, Visual, Lighting & Performance Audit Plan

A ground-up stabilization pass that fixes the severe lag on low-end PCs, phones, and tablets, eliminates blinding surface glare, corrects sideways guardrails blocking the roads, moves every streetlamp and pole out of traffic lanes onto outer road boundaries with real collision, and aligns every road mesh with true physics before adding any new city content.

---

## User Review & Critical Decisions

> [!IMPORTANT] Updated plan incorporating your revision on streetlamps, bridge/flyover poles, and pole collisions. Please approve when ready to execute.

- **Confirmed — Default Graphics Profile**: Low-End Mobile-First (`Low`) default on first launch, with crisp optional `Medium` and `High` presets inside Settings so players on stronger hardware can opt up.
- **Confirmed — Guardrail Placement**: Fix the 90-degree sideways rotation bug and restrict W-beam guardrails strictly to divided highway outer shoulders (with proper vertical posts and side collision barriers).
- **Confirmed — Streetlamps & Poles (Updated)**: Zero lamps or poles in the middle of any road, bridge, or flyover lane. Move every bridge and flyover center twin-lamp onto the **outer boundary walls / parapet edges** with inward-curving single arms, keep all ground road lamps and traffic signal masts outside the asphalt boundary, and activate **solid collision barriers** on every pole across the map.
- **Confirmed — Lighting & Reflections**: Matte, realistic daylight with soft, low-cost shadows and zero harsh glare or blown-out bloom reflections.
- **Direct Answer on Playing in FPP**: Switching to First-Person (Cockpit) or Hood view **helps slightly** by hiding your own vehicle exterior and narrowing what appears on screen, **but it does not solve the main lag** (which comes from multi-pass shadows, full-screen blur/bloom post-processing, forced framebuffer copying, unbatched city scenery, and excessive materials). We will **keep Wide Chase as the default** for spatial road clarity, make **1-tap FPP / Hood view genuinely lighter** (automatically hiding your vehicle's exterior body shell in FPP when it isn't needed for framing), and fix the real GPU/CPU bottlenecks so *every* camera angle runs smoothly.

---

## 1. Overview & Core Concept

- **What It Delivers**: A rock-solid, glare-free, low-latency driving foundation across desktop, laptops, tablets, and mobile browsers — ensuring every road, curve, bridge, flyover, guardrail, boundary lamp, and vehicle obeys consistent visual and physical rules.
- **Target Audience / Persona**: Players on everyday laptops, integrated GPUs, budget Android phones, and tablets who need smooth, predictable driving before expanding city buildings and missions.
- **Key Value**: Fixes the exact root causes making the game unplayable right now instead of masking them, creating a clean baseline where future city blocks, props, and gameplay features can safely be tested.

---

## 2. Full Audit Findings & Visual Design Direction

### Root Causes Discovered in the Codebase

1. **Why streetlamps and poles block drivable lanes (and let cars pass through)**
   - **Flyover decks** spawn twin-arm gooseneck streetlamps **dead-center in the middle of the driving carriageway** with zero lateral offset and zero collision.
   - **Concrete river bridge decks** using the center-twin mode also place twin-arm poles **directly down the center lane** with no divider and no collision.
   - **Ground roads and intersections** already push lamps/signals toward the outer shoulder, though signal masts and corner exclusions need verification so none clip into turning aprons or lack solid collision boxes.
   - Moving all poles strictly to the outer road boundaries / parapet walls and registering compact solid collision boxes on every pole keeps the entire drivable surface 100% open while making curb/pole impacts feel physically real.

2. **Why the game looks blindingly reflective / washed out**
   - An indoor bright-white studio environment map (`RoomEnvironment`) is applied globally across outdoor roads, hills, concrete, and metal surfaces at high intensity.
   - Multiple overlapping light sources stack together: strong directional sunlight, bright hemisphere sky fill, extra ambient light, boosted tone-mapping exposure, and a full-screen bloom blur pass that blows out sunlit asphalt, concrete, and steel.
   - Rain/wetness logic drops road roughness far too low and raises metalness, turning tarmac into a shiny mirror, while guardrails and overhead gantries use overly metallic, glossy finishes.

3. **Why steel pole-like bars are lying across the road**
   - W-beam highway guardrails were built with their long axis pointing sideways across the road instead of forward along the road heading, and curve banking was applied to the wrong tilt axis (pitching forward/back instead of rolling with the slope).
   - That caused every single guardrail segment to cut 90 degrees across active traffic lanes like fallen steel poles.
   - Additionally, guardrail segments lacked grounded vertical posts, used the start-point normal instead of the curve midpoint normal (drifting on bends), and had no solid barrier collision matching the visual rail.

4. **Why the game stutters severely even on basic hardware**
   - First-launch graphics defaulted to **High**, forcing every device to render **3 cascaded shadow maps (2048×2048 each)** across the entire city, bridges, trees, and traffic every frame (effectively drawing the world multiple times per frame).
   - Full-screen **post-processing bloom** runs heavy multi-pass blur shaders every frame on both Medium and High.
   - The WebGL context forced **preserve-drawing-buffer**, which stalls tiled mobile/tablet GPUs and integrated PC chips on every swap.
   - Pixel ratio ran too high on retina phones and tablets, while terrain and road geometry generated heavy vertex counts and tangent data unconditionally.
   - **Over 1,500 individual unbatched city dressing meshes**, **260+ distinct materials**, and **38 animated traffic rigs + 28 animated pedestrians + river ferries** cause excessive draw-call and shader-switching overhead.
   - The HUD updates at high frequency while allocating fresh arrays every tick, creating unnecessary React re-renders and garbage collection pauses.

5. **What else is wrong with roads, visuals & physics ("before moving ahead")**
   - **Junction Z-fighting**: Circular 2-way road blend pads sit only 2 mm beneath the main road surface, causing shimmering flicker at bends.
   - **Banked ground-road mismatch**: The physics engine reads road banking angle on ground curves, **but never adds the lateral height tilt or road crown** to the tire contact height (only elevated bridges/flyovers do). As a result, wheels on banked ground curves sink into or float above the visible road.
   - **Unnecessary geometry & dead code**: Leftover median variables remain unused after divider removal; intersection zebra crosswalk stripes, stop bars, and arrows are spawned as hundreds of individual flat meshes instead of batched instanced geometry; and flat decals can clip on sloped curves.
   - **Fallback road lookup allocations**: When a point falls outside a road grid cell, the lookup allocates a brand-new filtered array on every miss — called multiple times per physics substep.
   - **Unthrottled rain & distant rendering**: CPU rain streak positions update every frame even in faint drizzle, and camera far clip stretches out to 6.5 km with heavy shadow coverage even when fog already hides distant hills.
   - **FPP exterior overdraw**: Switching into First-Person or Hood camera still renders the interior/exterior overlapping parts that aren't needed in front of the lens.

### Visual Identity & Lighting Posture (Matte Realistic Daylight)

- **Aesthetic Direction**: Grounded, sun-drenched Northeast Indian daylight — crisp matte asphalt, warm terracotta/ochre plaster, lush non-glossy Brahmaputra valley greenery, and dark galvanized steel hardware that reads clearly without white-out sheen.
- **Color & Material Rules**:
  - Matte dry tarmac (`roughness` high, near-zero `metalness`), dampening gently when wet without turning into chrome.
  - Brushed matte galvanized highway steel and concrete parapets (toned-down `metalness`, higher `roughness`).
  - Disable indoor studio glare reflections globally in Low/Medium; reserve very subtle environment reflection strictly for High mode and vehicle paint/glass only.
- **Clean Horizon & Fog**: Tighter exponential distance fog blended naturally into sky dome color so distant terrain dissolves cleanly while letting us pull back unnecessary draw distance.
- **Soft Grounded Shadows**: Zero cascading multi-pass shadow overhead on Low; single tight player-centered shadow map on Medium; optional higher-res shadows on High — never casting shadows from thin poles, guardrails, studs, or distant clutter.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Mobile-First `Low` Default with Progressive `Medium` / `High` Tiers**
  - *Chosen Approach*: Default new players to a crisp `Low` profile (native 1.0 pixel ratio cap, no bloom post-processing, no forced drawing-buffer copy, no multi-cascade shadows, reduced active traffic/pedestrian budget, matte lighting, zero dynamic wet mirror shader, and tighter draw distance). Keep `Medium` (soft single-pass shadow centered near player, moderate traffic) and `High` (enhanced reflections, richer shadows) available via Settings.
  - *Why*: Guarantees immediate 60 FPS playability on integrated GPUs, budget laptops, phones, and tablets while preserving the exact same city layout, roads, and visual art direction.
  - *Alternatives Considered*: Keeping `High` with slower dynamic resolution scaling — rejected because it still stalls on the very first frames during shader compile and shadow passes.

- **Decision 2 — Boundary-Only Streetlamps & Poles With Real Solid Collisions**
  - *Chosen Approach*: Remove every center-lane twin lamp from flyovers and bridges. Mount single-arm gooseneck lamps strictly along the **left and right outer parapet / curb boundaries**, angled inward over the carriageway, and register a height-aware solid pole collider on every single bridge lamp, flyover lamp, ground streetlamp, traffic signal mast, and gantry leg (keeping rotary island lamps cleanly inside the curbed solid island). Retain automatic dusk-to-dawn illumination.
  - *Why*: Guarantees unobstructed multi-lane driving across the entire network while ensuring vehicles genuinely collide and scrape if they leave the road or clip a boundary pole.
  - *Alternatives Considered*: Keeping poles without collision — rejected because passing straight through solid steel masts breaks realism.

- **Decision 3 — Fix Guardrail Geometry, Axis Convention & Highway-Only Scope**
  - *Chosen Approach*: Orient the W-beam beam along the forward axis, align bank roll on the proper lateral axis, compute offset from curve midpoint normals, seat grounded vertical steel posts along each segment, place rails **only on divided highway outer shoulders** outside junction throats, and register matching side collision barriers so vehicles deflect cleanly instead of passing through.
  - *Why*: Eliminates the "poles lying across the road" defect immediately and makes highway edges behave physically like real Indian NH divided corridors.
  - *Alternatives Considered*: Deleting all guardrails — rejected because highway shoulders benefit visually and physically from true W-beam containment.

- **Decision 4 — Exact Road-to-Physics Elevation Parity**
  - *Chosen Approach*: Match the physics ground-road height query identically to the rendered road mesh crown and lateral bank tilt (`lat × sin(bank)`), cache non-elevated road lists once at startup to eliminate per-frame allocations, and raise junction blend pad clearance slightly with proper polygon offset to eliminate Z-fighting flicker.
  - *Why*: Prevents floating/sinking tires, ensures banked curves actually hold cars smoothly, and stabilizes suspension response across every road transition.

- **Decision 5 — Draw-Call & Frame-Budget Hygiene Before City Expansion**
  - *Chosen Approach*: Batch intersection zebra stripes, stop bars, and directional markings into instanced meshes; skip expensive tangent generation on Low; cap city ambient entity budgets dynamically by graphics tier; disable `preserveDrawingBuffer` except at the exact instant a Photo Mode screenshot is exported; throttle HUD emissions cleanly; and keep distant hills/fog tight.
  - *Why*: Cuts GPU draw calls, memory churn, and React re-render overhead dramatically without removing any core landmarks or gameplay features.

- **Decision 6 — First-Person View Optimization**
  - *Chosen Approach*: Keep Wide Chase as default while upgrading FPP/Hood modes so they automatically cull unneeded exterior mesh clutter when seated inside the vehicle and offer smooth eye-height framing with subtle speed feel.
  - *Why*: Gives players who prefer immersive FPP a genuinely lighter, cleaner driving view without forcing everyone into a cramped cockpit.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```text
┌──────────────────────────────────────────────────────────────────────┐
│                   Graphics Tier Profile (Low Default)                │
│   DPR Cap (1.0 / 1.25 / 1.5) │ No preserveDrawingBuffer │ No Bloom   │
│   Shadow Strategy: Off (Low) / Single Tight Map (Med) / Opt (High)   │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌───────────────┐      ┌─────────────────┐     ┌────────────────────┐
│ Matte Outdoor │      │ Road, Boundary  │     │ Runtime Performance│
│ Lighting Rig  │      │ & Physics Layer │     │ & Loop Hygiene     │
│               │      │                 │     │                    │
│ • Tamed sun & │      │ • All lamps on  │     │ • Cached road list │
│   hemi balance│      │   outer edges + │     │   (zero-alloc miss)│
│ • Studio glare│      │   solid pole    │     │ • Instanced road   │
│   disabled on │      │   colliders     │     │   paint & stripes  │
│   matte surf. │      │ • Guardrails    │     │ • Tier-scaled      │
│ • High-rough  │      │   along +Z &    │     │   traffic & peds   │
│   tarmac/steel│      │   posts + OBBs  │     │ • Reduced far clip │
│ • Fog matched │      │ • Crown & bank  │     │   + lighter HUD    │
│   to sky dome │      │   height parity │     │   snapshot cadence │
└───────────────┘      └─────────────────┘     └────────────────────┘
                                │
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│        Camera & Screenshot Pipeline (Wide Chase / Close / FPP)       │
│  • FPP/Hood hides redundant player exterior shell to lower overdraw  │
│  • Photo Mode exports canvas synchronously right after rendering     │
└──────────────────────────────────────────────────────────────────────┘
```

### Data & State Strategy

- **Graphics Settings Version Bump**: Migrate default settings cleanly so existing browsers stuck on the old forced `High` preset automatically start in the new smooth `Low` mobile-first profile (users can still switch to `Medium` or `High` at any time, and their choice persists).
- **Road Graph Caching**: Pre-filter ground road arrays and precompute static lookup tables once during initialization so per-substep physics queries perform zero heap allocations.
- **Unified Pole & Barrier Collision Registration**: Every boundary lamp on bridges, flyovers, and ground roads, every traffic signal mast, every gantry leg, and every highway W-beam guardrail registers its exact world position, heading, and vertical deck elevation range inside the existing spatial hash grid for O(1) collision checks (so elevated deck lamps collide only while driving on that elevated deck, never affecting ground traffic underneath!).
- **Screenshot Safety**: Removing `preserveDrawingBuffer` for frame-time speed is paired with an immediate synchronous render pass right before exporting the Photo Mode PNG, ensuring screenshots always capture cleanly.

### End-to-End Verification Checklist (Execution Phase)

1. Confirm zero streetlamps or poles stand in the middle of any road, bridge, or flyover lane — all sit flush on outer boundaries/parapet caps with arms aimed inward and active collision boxes matching their deck elevation.
2. Confirm zero guardrails cross or block any traffic lane, all sit flush on divided highway outer shoulders with upright posts, and vehicles collide cleanly with side rails.
3. Confirm dry roads, concrete decks, terrain, and metal hardware read as matte, glare-free outdoor daylight with no indoor white-cube reflection blowout or bloom wash.
4. Confirm smooth, responsive gameplay on the default `Low` profile (no forced multi-cascade shadows, no bloom pass, no `preserveDrawingBuffer`, clean DPR cap, reduced draw calls).
5. Confirm junction pads and road markings show zero Z-fighting flicker and tires ride flush across road crowns, banked curves, bridge approaches, and speed breakers.
6. Confirm FPP / Hood view works cleanly with crisp forward sightlines and hides redundant exterior geometry.
7. Confirm clean TypeScript compilation, zero lint errors, and healthy dev server startup.
