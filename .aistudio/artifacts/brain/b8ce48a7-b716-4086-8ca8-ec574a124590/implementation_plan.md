# Guwahati: Lahe Lahe

A detailed, civil-engineering-grounded 3D third-person open-world exploration and life-progression game modeled on real-world Guwahati city geography and road infrastructure. You start on foot with modest pocket money and build your life across a seamless, conflict-free city road network—complete with Saraighat Bridge, the Ganeshguri Flyover, authentic ASTC buses and yellow auto-rickshaws, reactive Assamese-speaking NPCs, and richly interactive real landmarks including **Maa Kamakhya Temple**, the **Brahmaputra River Ropeway**, and **Fancy Bazaar**.

## User Review & Critical Decisions

> [!IMPORTANT]
> This revision incorporates real-world Guwahati map topology into a strict **zero-dead-end, zero-collision road & bridge engineering specification**, paired with parcel-aware procedural 3D asset generation. Please review and approve to begin implementation.

- **Confirmed Revision — Real Guwahati Infrastructure & Zero-Collision Road Logic**: Maps the city's actual arterial corridors (**A.T. Road**, **M.G. Road**, **G.N.B. Road**, **G.S. Road**, **R.G. Baruah / Zoo Road**), critical junctions (**Jalukbari Rotary**, **Maligaon Chariali**, **Bharalumukh**, **Ulubari Chariali**, **Ganeshguri Chariali**), **Saraighat Bridge**, and a **grade-separated Ganeshguri Flyover** using a single-source-of-truth road graph. Every road connects into a loop or junction (**zero dead-ends**), and every bridge/flyover uses smooth approach ramps and verified pier offsets (**zero bridge-to-road collisions or blocking piers**).
- **Confirmed Revision — City-Logic Procedural 3D Assets**: Generates buildings, shops, streetlights, bus bays, traffic signal gantries, trees, and market stalls strictly inside **road-setback building parcels** with spatial collision checks so nothing ever clips into tarmac, sidewalks, junction boxes, ramps, or neighboring structures.
- **Note on Map Data**: Real-world Guwahati geography and arterial connections are faithfully researched and encoded directly into our 3D engine and matching in-game **District Map & Minimap** (rather than embedding a live Google Maps iframe inside the WebGL viewport), ensuring crisp performance, zero external API-key blockers, and 100% alignment between the 3D streets and the radar.
- **Confirmed Revision — Full Story Mode + Open-World Free Play**: Introduces a heartfelt, grounded **5-chapter story arc** (*"Koka's Last Sketchbook"*) following **Nilim**, returning home to Guwahati with ₹250 and a grandfather's unfinished sketch map for the Bohag Bihu exhibition at Kalakshetra. Every chapter weaves naturally across the real landmarks, Assamese cast, and lifestyle vehicle upgrades (**Foot → Cycle → Scooty → Bike → Auto → Car**), while keeping the entire city completely free to roam, sidetrack, or continue endlessly after the finale.
- **Preserved from Previous Revisions**: Real-world Guwahati arterial topology (**A.T. Road, M.G. Road, G.N.B. Road, G.S. Road, Zoo Road, Saraighat Bridge, Ganeshguri Flyover**), zero-dead-end road graph, parcel-aware 3D asset placement, detailed PBR stylized-realistic architecture (not toon/blocky), dynamic local transport AI (**city buses, yellow-green auto-rickshaws, magic vans, bikes, cars**), Assamese slang/humor reactive NPCs, interactive **Kamakhya Temple**, rideable **Brahmaputra Ropeway**, walkable **Fancy Bazaar**, dynamic monsoon/day-night weather, and `localStorage` persistence.

---

## 1. Real-World Guwahati Infrastructure & Engineering Rules

### Accurate Cardinal City Map (No Dead-Ends, Grade-Separated Bridges)

```
                    NORTH BANK LOOP (Amingaon ◄──► Rajaduar)
       ┌──────────────────────────[North Ropeway Term.]──────────────┐
       │                                    ║ (Ropeway Cables)       │
  [Amingaon]                                ║                        │
       ║                               ┌────┴─────┐                  │
       ║ Saraighat Steel Truss Bridge  │ Umananda │   (Ferry Route)  │
       ║ (Deck Y=+14m, Ramp <=7% grade)│  Island  │        ▲         │
 ~~~~~~║~~~~~~~~~~ BRAHMAPUTRA RIVER ~~└──────────┘~~~~~~~~┼~~~~~~~~~║~~~
       ║          (Water Y=-1.2m)                          │         │
 [Jalukbari Rotary]                                        │         │
   ├───┴─► Maligaon Chariali ──► Bharalumukh ──► M.G. Road ┼─────┐   │
   │           │                     │        (Fancy→Pan→Uzan)   │   │
   │    [Nilachal Loop]          [A.T. Road]      │     [Lower   │   │
   │   (Kamakhya Summit              │        [Dighali- Ropeway  │   │
   │    Paved Turnaround)            │        pukhuri]  & Ferry] │   │
   │                                 ▼            │              │   │
   │                          Paltan Bazaar ──► [G.N.B. Road] ───┤   │
   │                          (Rail / ASTC)       │ (Ambari /    │   │
   │                                 │            │  Chandmari)  │   │
   │                          Ulubari Chariali    ▼              │   │
   │                                 │      [Zoo Road / RGB]     │   │
   │                     ═══[Ganeshguri Flyover Y=+6.8m]═══      │   │
   │                     (Lower Service Rd & Cross Junction)     │   │
   │                                 │            │              │   │
   └───────────(Bypass Connector)────┴── Dispur ──┴─ Kalakshetra─┘   │
                                     (Secretariat)  & Khanapara Loop
         (Continuous Green Foothills & Horizon Fog Around Perimeter)
```

*(Note: East edge closes smoothly along the Kalakshetra/Zoo Road arterial connector while the western/southern perimeter closes along the Jalukbari–Bypass–Dispur loop; the North Bank connects Amingaon to the Rajaduar terminal via a looped turnaround boulevard—Wait: we will also close the east bank gracefully or run the North Bank scenic road as a complete continuous ring back around the Amingaon–Doul Govinda waterfront loop so **every single junction node has degree ≥ 2 and traffic never teleports or hits a dead wall!**)*

### Five Non-Negotiable Civil Engineering Invariants
1. **Single-Source-of-Truth Road & Elevation Graph**:
   - Every road corridor, rotary, intersection, ramp, and bridge is authored once as a mathematical graph of **Nodes** (position, elevation, junction type, signal controller) and **Edges** (total carriage width, lane count, median, curb height, sidewalk width, surface PBR material, speed limit).
   - Both the **3D road meshes**, **terrain heightfield flattening**, **building parcel generator**, **AI traffic lane splines**, **sidewalk pedestrian paths**, and **in-game Minimap** read from this exact same graph.
2. **Zero Dead-Ends Guarantee**:
   - Validated at build/init time: every reachable road node has **degree ≥ 2** (loops, charialis, or paved rotary turnarounds). Even hilltop destinations (**Kamakhya Temple parking plaza**) and riverfront points (**Uzan Bazaar Ferry Ghat**, **Rajaduar North Bank**) feature proper circular turnaround bays so buses, autos, and players can drive in, park, and drive smoothly back out.
3. **Zero Bridge-to-Road Collisions & Verified Clearances**:
   - **Saraighat Bridge**: Smooth cosine approach ramps rise from ground level (`y = 0`) at **Jalukbari Rotary** and **Amingaon** up to the double-chord red-oxide steel truss deck at `y = 14m` over the Brahmaputra (`y = -1.2m`). Concrete river piers sit strictly outside the ferry channel. Abutment walls lock directly into embankment geometry.
   - **Ganeshguri Flyover (G.S. Road)**: Two-lane elevated concrete overpass climbs via smooth long ramps (≤ 8% grade) to **`y = 6.8m`**, leaving **> 5.5m vertical clearance** above the lower at-grade **Ganeshguri Chariali** crossroad so tall **ASTC city buses** pass cleanly underneath with zero clipping. Lower service roads and support piers are strictly offset onto the **central median** and **outer road verges**, never encroaching on traffic lanes.
   - **Surface Offsets**: Road decks sit cleanly at `+0.03m` over graded terrain beds, lane markings/crosswalks use `polygonOffset`, curbs rise `+0.18m`, and raised sidewalks sit flush alongside them—eliminating Z-fighting and floating geometry.
4. **Terrain Grading & Slope Blending**:
   - The procedural `groundHeightAt(x, z)` function checks signed distance to every road segment and junction box, flattening terrain directly beneath roadways and smoothly blending into surrounding slopes (e.g., Nilachal Hill cut-and-fill retaining walls with crash barriers) so hills never poke through tarmac.
5. **Parcel-Aware Procedural 3D Asset Generation**:
   - Every building, shop awning, streetlamp, traffic signal mast, electric pole, bus shelter, bench, and roadside tree is spawned via a **Block & Lot Parcelizer**:
     - Computes exact setback rectangles offset outward from `roadHalfWidth + curb + sidewalkWidth + setback`.
     - Reserves keep-out boxes around **junction corners**, **bus bays**, **bridge ramps/piers**, **ropeway pylons**, **temple courtyards**, and **existing structures** using spatial AABB collision checks.
     - Automatically rotates every building facade, shop awning, door, and signboard to **face the nearest fronting road normal**!
     - Assigns architectural typology by **district zoning** (dense wholesale blocks in Fancy Bazaar, heritage colonial/brick in Pan Bazaar, railway/transit halls in Paltan Bazaar, modern glass retail on GS Road, traditional Assamese pitched pavilions at Kalakshetra, lush stone terraces on Nilachal Hill).

---

## 2. Story Arc, Landmarks, Culture & Gameplay Systems

### Story Mode: *"Koka's Last Sketchbook"* (5 Chapters + Free Roam Anytime)
You play as **Nilim**, returning to Guwahati after years away with **₹250**, your late grandfather's (*Koka's*) tin railway trunk, seven unfinished sketches drawn for the **Srimanta Sankaradeva Kalakshetra** cultural exhibition, and one faded postcard stamped from **Rajaduar (North Bank)**: *"Go lahe lahe. Meet the people who keep this city alive, before the monsoon washes away the old stories."*

Every chapter pairs an authentic landmark, a recurring local character, and a natural lifestyle milestone—while **never locking you out of free roam** or forcing game-over screens:

| Chapter | Title & District | Key Cast & Beats | Lifestyle Tie-In |
| :--- | :--- | :--- | :--- |
| **Ch. 1** | **Back at Paltan** *(Paltan Bazaar → Pan Bazaar & Dighalipukhuri)* | Meet **Ramen Da** (Koka's old friend at the *lal chai* stall near Pan Bazaar). Run your first local bookshop/chai errand to rebuild pocket money and unlock Koka's *Dighalipukhuri* sketch. | On Foot → **Bicycle (`₹800`)** |
| **Ch. 2** | **Paper, Spice & Monsoon** *(Fancy Bazaar & M.G. Road)* | Meet **Bina Baideu** at the **Silk & Gamosa Emporium** (sharp-tongued bargainer with a heart of gold). Navigate Fancy Bazaar's tight loops to recover a lost *muga gamosa* parcel & Koka's merchant ledger through a monsoon shower. | Bicycle → **Scooty (`₹4,500`)** |
| **Ch. 3** | **Above Nilachal** *(Nilachal Hill / Kamakhya → Saraighat Approach)* | Climb the switchbacks to **Maa Kamakhya Temple**. Meet **Dipak Pujari** & Koka's cheeky old classmate **Bhabesh Uncle** (busy guarding *prasad* from monkeys). Leave shoes, ring the brass bell, light a lamp at *Saubhagya Kunda*, recover the temple sketch, and complete a western highway run near **Maligaon–Saraighat**. | Scooty → **Commuter Bike (`₹9,500`)** |
| **Ch. 4** | **Across the Mighty River** *(Uzan Bazaar Ropeway, Umananda & North Bank)* | Ride the **Brahmaputra Ropeway** to **Rajaduar** and sail the **Ferry** to **Umananda Island** to meet **Harish Koka**, the veteran ferryman who reveals the truth behind the North Bank postcard. Carry **3 memorable named auto passengers** (a college student late for Dispur, a loud auntie with a Fancy Bazaar jackfruit, and a folk musician headed to Zoo Road). | Bike → **Yellow Auto-Rickshaw (`₹18,000`)** |
| **Ch. 5** | **Lights on G.S. Road** *(Ganeshguri Flyover → Dispur → Kalakshetra)* | Cruise **G.S. Road** and sweep over the **Ganeshguri Flyover** to collect the final civic seal near **Dispur Secretariat**. Deliver all restored sketches, the brass *Xorai*, and *muga gamosa* to **Kalakshetra** for a warm golden-hour **Bihu Courtyard Tribute**—cast cheering, *dhol* & *pepa* playing, and lanterns glowing. Afterward, continue endless **Open-World Free Roam** with all unlocked keepsakes! | Auto → **City Car (`₹35,000`)** *(Optional prestige finish—arriving in the car triggers proud cast reactions!)* |

- **Zero Forced Friction**: Players can advance the active story chapter via its subtle amber beacon, or ignore it completely to cruise, take repeatable passenger fares, collect all 10 cultural keepsakes, ride the ropeway/ferry, or banter with locals. Late deliveries draw gentle Assamese teasing and let you retry cleanly—never a hard fail state.
- **Koka's Sketchbook & Postcard Journal (`M`)**: Unlocks illustrated in-engine postcard entries and heartfelt short lore notes as each chapter and landmark is completed.

### Detailed Interactive Real-World Landmarks
- **Maa Kamakhya Temple (Nilachal Hill — West)**: Winding cut-and-fill uphill road with retaining walls & viewpoints, circular summit turnaround & parking stand, marigold/*prasad* bazaar lane, *torana* arch, stone courtyard, **Saubhagya Kunda** sacred stepped pond, multi-tier Nilachala beehive *shikhara* sanctuary domes, shoe-stand interaction, ringable courtyard brass bell, oil lamp offering, pilgrim NPCs, and valley overlook.
- **Guwahati Brahmaputra Ropeway (Uzan Bazaar ↔ North Bank)**: Architecturally accurate **Lower Terminal** (ticket booth, gantry, safety rails, waiting bay), **tapered steel-lattice mid-river pylon** anchored near **Umananda Island**, tensioned catenary cables, **Upper North Bank Terminal** (Rajaduar/Doul Govinda lane), and **two counter-moving glass-cabin gondolas** you can **physically board, ride across the Brahmaputra with free panoramic look, and disembark on the opposite bank**.
- **Fancy Bazaar (Old Wholesale Hub — Northwest)**: Connected one-way commercial market loop branching off M.G. Road & A.T. Road (zero dead-ends!), arched market gate, narrow multi-story concrete buildings with recessed shutters, striped corrugated awnings, overhead utility cables, jute spice sacks, hand-pulled carts, interactive wholesale chai/momo stalls, **Silk & Gamosa Emporium**, **Vehicle Repair/Spare Parts Shop**, and timed cloth/spice delivery errands.
- **Umananda Island & Ferry Ghat**: Live Brahmaputra river ferry sailing a fixed clear-of-piers channel between Uzan Bazaar Ghat and Umananda Island's stone steps, Shiva temple spire, and cheeky resident monkeys.
- **Paltan Bazaar, Pan Bazaar & Dighalipukhuri**: Guwahati Railway Station facade, busy **ASTC bus bay**, yellow auto queue, Pan Bazaar heritage bookstores, and the walled rectangular green pond of **Dighalipukhuri** with perimeter walkways and evening lights.
- **G.S. Road, Dispur & Assam Secretariat**: Multi-lane divided avenue with overhead directional gantry signs, **Ganeshguri Flyover**, live countdown traffic signals, bus shelters, vehicle showrooms, and the civic Secretariat complex.
- **Srimanta Sankaradeva Kalakshetra & Zoo Road**: Traditional pitched Assamese pavilion, carved wooden entrance motif, open-air Bihu music courtyard, and dense green avenue.

### Dynamic Local Transport & Smart Traffic AI
- **Distinct Guwahati Vehicle Fleet**:
  - **ASTC / City Buses** (teal-green/cream & red variants): Follow outer lanes, pull cleanly into marked **bus bays**, flash amber hazard blinkers, pause for boarding, then signal back into traffic.
  - **Yellow-Green Auto-Rickshaws**: Nimble cornering, queue politely at Paltan/Fancy Bazaar auto stands, honk cheekily when boxed in, available to **hail (`₹30`)** or **own & run passenger fares (`₹18,000`)**.
  - **Shared Magic / Trekker Vans**, **Scooters/Bikes**, and **Hatchbacks/SUVs**: Realistic varied cruising speeds, lane discipline, red-light queuing at junction stop-lines, **blinking turn indicators**, **working brake taillights**, **auto headlights at dusk/monsoon**, and safe car-following gaps.
- **Grade-Separated Routing**: AI vehicles cleanly route *both* over the **Saraighat Bridge** and either *up* the **Ganeshguri Flyover** (express traffic) or *along* the lower service road (turning into Dispur/Zoo Road)—proving the road logic works naturally in real time.

### Reactive Assamese NPCs & Lifestyle Progression
- **Situational Assamese Slang & Humor** (tracked speech bubbles + optional dialogue panels with subtle English hints):
  - Reacts dynamically to honking at cows (*"Goru-tu nijor mood ot ase!"*), monsoon splashes (*"Baap re! Pani chitikai dila je!"*), red-light violations near constables (*"Signal red ase dekha nai?"*), squeezing through Fancy Bazaar crowds (*"Lahe lahe cholau na!"*), upgrading your vehicle (*"Kali cycle ot asila, aji direct car! Unnoti hoise!"*), tea stall breaks, and temple courtyard etiquette (*"Jai Maa Kamakhya! Juta khuli jaba kintu."*).
- **Real-Life Vehicle Progression (`localStorage` saved)**:
  - Start **On Foot (`₹250`)** → **Bicycle (`₹800`)** → **Scooty (`₹4,500`)** → **Commuter Bike (`₹9,500`)** → **Yellow Auto-Rickshaw (`₹18,000`, unlocks passenger fare gigs)** → **City Car (`₹35,000`, rain-sheltered, high speed)**.
  - Quests include Fancy Bazaar wholesale errands, Pan Bazaar-to-Dispur courier runs, visiting all 7 landmarks, collecting 10 cultural keepsakes (*Gamosa*, *Jaapi*, *Xorai*, *Bihu Dhol*, etc.), and repeatable auto fares.

---

## 3. Visual Design, HUD & Audio

- **Detailed PBR Materials (Not Toon)**: Procedural Canvas diffuse/roughness/bump maps for weathered asphalt, dashed/solid lane stripes, zebra crossings, cracked concrete sidewalks, painted brick/plaster facades, recessed illuminated windows, corrugated tin awnings, red-oxide steel trusses, temple masonry, river water normals, and authentic bilingual shopfront/overhead road signs.
- **Dynamic Weather & Day-Night Rig**: Smooth cycle (plus manual override in quick-dock) across **Morning Mist**, **Clear Day**, **Golden Sunset**, **Evening Dusk** (streetlamps, shopfronts, headlights, brake lights glow), and **Assam Monsoon** (slate clouds, 3D rain streaks, rippling puddles, **wet glossy low-roughness asphalt**, distant thunder flash).
- **Low-Occlusion Game Shell**:
  - Live panoramic **Title Screen** drifting across Saraighat Bridge, Umananda Island, the moving Ropeway gondola, and bustling MG Road—bespoke inline SVG **"Guwahati: Lahe Lahe"** title lockup, **Enter City** / **Continue** CTA, and flat single-line control hint.
  - **85%+ unobstructed viewport** using crisp solid dark-slate HUD panels (`rgba(16,20,22,0.86)`, hairline borders, **zero `backdrop-filter`** over WebGL, zero static pill capsules, zero pulsating dots).
  - **Fraunces** display font + **Plus Jakarta Sans** HUD font + `tabular-nums` numeric readouts.
  - Top-right **live Minimap** drawn straight from the real road graph (showing exact roads, Saraighat Bridge, Ganeshguri Flyover, Brahmaputra River, Umananda Island, Ropeway line, bus stops, landmarks, active quest beacon, and live traffic dots), plus full expandable **District Map & Journal (`M`)** and collapsible bottom **Quick Dock (`Tab`)**.
- **Procedural Web Audio**: Cycle bell, scooty hum/chirp, bike thump, auto chug & double horn, ASTC bus diesel rumble & air horn, twin-tone car horn, cableway hum, brass temple bell, rain/thunder ambience, coin clink, and Bihu *dhol* near Kalakshetra.

---

## 4. Technical Architecture & Verification Plan

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           React Game Shell                              │
│  ┌──────────────┐  ┌──────────────────┐  ┌───────────────────────────┐  │
│  │ Title Screen │  │   HUD Overlay    │  │ Modals & Collapsible Dock │  │
│  │(Live River & │  │(₹, Clock, Vector │  │(Showroom, Bazaar Shops,   │  │
│  │ Bridge Pan)  │  │ Minimap, Speech) │  │ Dialogue, Map, Pause)     │  │
│  └──────┬───────┘  └────────▲─────────┘  └─────────────┬─────────────┘  │
└─────────┼───────────────────┼──────────────────────────┼────────────────┘
          │ Commands          │ Throttled Snapshots      │ Actions
          ▼                   │ (~12 Hz + Instant)       │ (Buy/Board/Talk)
┌────────────────────────────────────────────────────────▼────────────────┐
│            Isolated 3D Guwahati Simulation Engine (Three.js)            │
│  ┌──────────────────┐  ┌──────────────────┐  ┌───────────────────────┐  │
│  │ City Road Graph  │  │  Terrain Grader  │  │ Parcel-Aware Asset    │  │
│  │(Single Source of │  │ (Road Flattening,│  │ Generator (Setbacks,  │  │
│  │ Truth: Lanes,    │  │  River Basin,    │  │  AABB Collision Guard,│  │
│  │ Bridges, Ramps,  │  │  Nilachal Cut &  │  │  Road-Facing Zoning,  │  │
│  │ Degree>=2 Check) │  │  Fill Slopes)    │  │  7 Real Landmarks)    │  │
│  └────────┬─────────┘  └────────┬─────────┘  └──────────┬────────────┘  │
│           │                     │                       │               │
│  ┌────────▼─────────┐  ┌────────▼─────────┐  ┌──────────▼────────────┐  │
│  │ Smart Traffic AI │  │ Player, Vehicles │  │  Ropeway & Ferry      │  │
│  │(ASTC Buses,Auto, │  │ & Wet-Grip Phys  │  │  Real-Time Transport  │  │
│  │ Vans, Signals,   │  │(Foot/Cycle/Scoot │  │ (Catenary Gondolas,   │  │
│  │ Flyover Routing) │  │ Bike/Auto/Car)   │  │  Clear-Pier Ferry)    │  │
│  └──────────────────┘  └──────────────────┘  └───────────────────────┘  │
│  ┌──────────────────┐  ┌──────────────────┐  ┌───────────────────────┐  │
│  │ Reactive NPCs,   │  │ Dynamic Weather, │  │  Procedural PBR Atlas │  │
│  │ 5-Chapter Story  │  │ Sky, Rain & Auto │  │  & Web Audio Engine   │  │
│  │ Engine + Save    │  │ Headlight Rig    │  │ (Zero External Assets)│  │
│  └──────────────────┘  └──────────────────┘  └───────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### Built-In Infrastructure Validation (Automated at Init)
- **Dead-End Audit**: Verifies every node in the road graph has `degree >= 2` (or belongs to an explicit turnaround loop).
- **Bridge/Flyover Clearance Audit**: Verifies vertical clearance `>= 5.5m` where the **Ganeshguri Flyover** crosses GS Road / Zoo Road, and verifies bridge pier footprints sit outside all active road lanes and ferry paths.
- **Parcel Collision Check**: Spatial reservation grid guarantees zero buildings, trees, poles, or stalls spawn inside road polygons, sidewalks, junction boxes, ramps, or overlapping another structure.
- **Software WebGL & Lifecycle Safety**: Isolated WebGL ref container, `isSoftwareGl` rendering-cost scaling with `afterDraw` loop pacing, zero per-frame allocations in the simulation loop, `webglcontextlost`/`restored` handling, and safe onshore water-boundary recovery.

### Key Build Stages (After Approval)
1. **Road Graph, Terrain Grader & Procedural PBR Atlas**: Author the real-world Guwahati node/edge graph with automated dead-end & clearance checks, terrain heightfield flattening, Canvas PBR texture generator, and Web Audio synth.
2. **Parcel-Aware City Builder & 7 Real Landmarks**: Build Saraighat Bridge, Ganeshguri Flyover, road decks/curbs/sidewalks/signals/bus bays, district-zoned setback buildings, **Kamakhya Temple**, **Brahmaputra Ropeway**, **Fancy Bazaar**, **Umananda Island**, **Paltan/Pan Bazaar & Dighalipukhuri**, **Dispur Secretariat**, and **Kalakshetra**.
3. **Vehicles, Local Transport Traffic & Rideable Transit**: Implement detailed composite Foot, Cycle, Scooty, Bike, Auto, and Car physics + AI traffic (ASTC buses stopping at bays, yellow autos, magic vans, flyover routing, signal queuing, turn indicators, taillights) + real-time boardable **Ropeway gondolas** and **Umananda Ferry**.
4. **5-Chapter Story, Assamese NPCs, Economy & Dynamic Weather**: Implement *"Koka's Last Sketchbook"* story engine (5 chapters, recurring cast, 3 named auto passengers, Sketchbook Journal, Kalakshetra Bihu finale + endless free roam), situational Assamese slang/humor speech bubbles, repeatable side errands, chai stalls, showrooms, collectibles, cattle/monkeys, monsoon puddles/rain, and `localStorage` save.
5. **Game Shell UI & Full Verification**: Build the live-pan Title Screen, real-graph Minimap/District Map & Story Journal, low-occlusion HUD, modals, collapsible dock, compile/lint, and visually inspect key areas (bridges, flyover clearance, intersections, landmarks, finale).

> [!NOTE]
> Ready to build—approve this plan to begin creating **Guwahati: Lahe Lahe**.
