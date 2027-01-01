# BUILD: Realistic 3D replica of Pan Bazar to Uzan Bazar, Guwahati

This is a new project. Build a walkable 3D city replica in Three.js + TypeScript + Vite, for desktop and mobile browsers. It is the city only for now: NO story, missions, economy, traffic, driving or NPCs. The goal is GROUNDED REALISM: a player who knows the city should recognise the streets. No toon, low-poly toy or blocky look.

## 1. Data and truth
Attached:
- area.json: OpenStreetMap, Overpass JSON. Truth for roads, paths, water, names and places.
- overture.txt: GeoJSON building footprints (already includes OSM buildings; never add OSM buildings twice). Truth for buildings.
- Any .glb models, textures, HDRI and licensed photos I attach.

Rules:
- 1 unit = 1 metre, one shared projection, one road graph used by meshes, footpaths and minimap.
- Never invent or move streets, water or landmarks. Keep real dead ends.
- If a file is missing or unreadable, stop and tell me.
- Anything you guess (height, facade, sign, filled gap) goes in a guesses list.
- Do not use Google Maps, Earth or Street View content.
- Credit OpenStreetMap contributors, Overture Maps, Google Open Buildings, Microsoft, and each asset author.

## 2. Realism standard
- PBR materials with colour, normal and roughness maps: patched asphalt, stained plaster, concrete, brick, corrugated tin, moss, muddy verges. Use my files or CC0 sources and record each licence. If you cannot download one, tell me which file to upload.
- HDRI or physically based sky, one sun with soft shadows, filmic tone mapping, light haze. Humid late afternoon by default.
- Real proportions: 3 m storeys, 1.7 m people, left-hand road markings, correct sizes for parked objects.
- Buildings: varied heights (use floor data when present), parapets, water tanks, balconies, grilles, shutters, AC units, drainpipes, weathering. Types: Assam-type house with tin roof and timber frame, concrete shophouse, institutional block, heritage building. No two neighbours identical.
- Street: footpaths, curbs, drains, railings, boundary walls, gates, poles with sagging wires, signals, bus shelters, stalls, litter bins.
- Vegetation: varied realistic trees, palms, banana, shrubs. No sphere trees.
- The walker: an animated, textured .glb model. Signs in Assamese and English; no invented real business names.
- Nothing floats, clips or overlaps a road or water.

## 3. Walking around
- A simple third-person walker to explore: walk 1.6 m/s, jog 4 m/s, rigged animation with no foot sliding.
- WASD/arrows and drag to look; touch joystick on mobile. Camera and player never pass through buildings.

## 4. Places (only where the data supports them)
Pan Bazar, Cotton University, Dighalipukhuri, Gauhati High Court, Planetarium, Latasil Field, Uzan Bazar, riverfront and ghats, ropeway terminal, Brahmaputra, Umananda Island. Guwahati Railway Station is outside the supplied area: add only if I send more data. Each landmark gets its own model or .glb override keyed by building ID, plus a short info card.

## 5. Phases (build ONE, then stop and wait)
1. About 300 m on the west side of Dighalipukhuri: data, terrain, roads, water, buildings, walking, realistic materials and light. This phase sets the quality bar.
2. Street detail and vegetation in the same area.
3. The rest of Dighalipukhuri and Pan Bazar, streamed in chunks.
4. Uzan Bazar, the riverfront and the landmarks.

## 6. Performance
30 fps or better on a mid-range phone. Instancing, merged geometry, levels of detail, culling, compressed textures, quality setting. Show fps and draw calls in a debug toggle.

## 7. UI
Small minimap from the real road graph, full map on M, thin solid HUD that leaves the view clear.

## 8. Working method
Before coding, list the files you can read with road and building counts, then give a short Phase 1 plan. After each phase: compile, run, test walking and collisions, and show screenshots from street level in four directions plus the map. State honestly what is untested, what is guessed and what still looks unrealistic. Never claim a test you did not run. Then stop.
