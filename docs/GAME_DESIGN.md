# Lake Escape — Game Design & Architecture Brief

## 1. High Concept & Vision
- **Genre:** Top-down open-world mountain survival game (inspired by early overhead *Grand Theft Auto*) combined with 2D retro pixel-art mini-games.
- **Inspiration:** *Hatchet* (surviving a plane crash in the wilderness) + non-linear survival sandbox with collectible cutscenes.
- **Core Loop:** Explore a mountain overworld, gather resources, build/upgrade camp, avoid or engage wildlife, and trigger mini-games to level up character stats before the first winter hits.
- **Primary Meta-Goal:** Instead of star ratings, players replay with different stat builds to **unlock all collectible cutscenes** ("Reels")—covering openings, multiple endings, deaths, and rare milestones.

## 2. Visual & Audio Direction (Locked In)
- **Internal Resolution:** `448×252` (zoomed-in crisp pixel art, nearest-neighbor scaling, `imageSmoothingEnabled = false`).
- **Palette & Style:** Bright daylight mountain-lake palette (fluffy white pixel clouds, snow-capped jagged peaks, layered pine forests, grassy wildflower shoreline, sparkling blue/cyan lake reflections).
- **Character Design:** Slim, athletic pixel runner sprite. In water, the runner **must flip horizontally** so swimming state is immediately unmistakable.
- **Audio:** Procedural Web Audio 8-bit / chiptune SFX with a mute toggle (`SFX: ON/OFF`).
- **Controls:** Desktop (`WASD` / Arrow keys / `Space` / `Enter` / `R`) + responsive mobile touch controls + landscape orientation hint for narrow portrait screens.

## 3. World Structure: Hybrid Fixed + Procedural Map
- **Fixed Starter Zone ("Crash Cove"):** Roughly 2–3 screens wide. Always identical on every new run so beginners never get frustrated or unfairly wiped.
  - Contains: shoreline & sinking plane tail (first salvage item), deadfall pine patch (sticks/bark), berry bush & shallow fishing bank, natural fire pit / rock overhang (obvious Day 1 camp spot), and a clear treeline/rock bottleneck gate.
- **Procedural Outer Mountain:** Everything beyond Crash Cove is seed-generated using a deterministic PRNG (e.g., Mulberry32) in logical mountain biome rings:
  - *Lower Timber & Rivers:* Dense pines, winding streams, ponds, Fishing spots, and surprise *Lake Escape* triggers.
  - *Mid-Elevation Trails & Clearings:* Berry patches, bear patrol routes, abandoned camps, and the **Ranger Station** (placed randomly at mid-distance for extraction/radio repair).
  - *Upper Ridges & Peaks:* Steep cliffs requiring *Climbing* / *Endurance*, rare herbs, snowfields, and the randomized **Summit Rendezvous / Frozen Pass** exit.

## 4. Timeline, Seamless Day/Night & Risk Ramp
- **Hard Deadline:** 14-day survival countdown to beat the first blizzard (non-endless so stats always matter). Target session length: **~30 minutes**.
  - *Days 1–4 (Late Summer):* Warm, long daylight, low bear aggression.
  - *Days 5–9 (Early Fall):* Cold nights, shorter days, wider bear ranges, higher-tier ridge resources.
  - *Days 10–13 (First Frost):* Snow on peaks, icy lake edges, faster cold/stamina drain.
  - *Day 14 (Blizzard / Extraction):* Triggers relevant endgame check.
- **Minecraft-Style Seamless Cycle:** No forced "Day Complete" screen. Playing at night grants extra time but causes faster stamina drain, reduced visibility (needs torch/lantern/*Wisdom*), and harder "Night Mode" mini-games.
- **Sleep Anytime & Camp Security:** Players can sleep at any hour to fast-forward to dawn and recover. Sleep safety depends on **Camp Security Level**:
  - *Unsecured:* High chance of night raids/scavengers.
  - *Basic Fire & Shelter:* Keeps small wildlife and cold away.
  - *Fortified Camp (walls, food caches, tripwires):* Safe, uninterrupted rest.
- **Grace-Period Checkpoints:**
  - *Days 1–2:* **No bears**, **no night raids**. Only minor nuisance wildlife (raccoons, squirrels, angry geese).
  - *Days 3–5:* Wolves, porcupines, or mountain lions in outer woods; unsecured night raids unlock.
  - *Day 6+:* Active bear territory on rivers, trails, and berry patches.

## 5. Character System: 6 Core Attributes + 14 Skills (20 Total)
Attributes grow slowly as related skills level up and give passive bonuses. Mini-games both **use** and **award XP to** these stats.

### Core Attributes (6)
1. **Strength (STR):** Carry capacity, axe power, hauling heavy logs.
2. **Agility (AGI):** Base movement speed, jump height, balance on debris.
3. **Endurance (END):** Stamina pool, cold/fatigue resistance, longer sprints/swims.
4. **Wisdom (WIS):** Night/fog visibility, early bear/plant detection, fishing patience.
5. **Ingenuity (ING):** Recipe unlocks, material efficiency, build quality.
6. **Grit (GRT):** Panic resistance during chases, weather resilience, camp recovery.

### Developable Skills (14)
- **Movement & Escape:**
  - *Sprinting* (AGI) — Top land speed & log-jump acceleration.
  - *Swimming* (END/AGI) — Faster water movement, lower swim stamina drain.
  - *Climbing* (STR/AGI) — Unlocks steep cliffs and high-elevation shortcuts.
  - *Stealth* (AGI/WIS) — Quieter movement to sneak past bears and wildlife.
- **Gathering & Outdoorsmanship:**
  - *Foraging* (WIS) — Identify safe berries/mushrooms/herbs, higher yields.
  - *Fishing* (WIS/AGI) — Better bite rates, wider mini-game sweet spot, bigger trout.
  - *Woodcraft* (STR) — Faster chopping, higher wood yield, less tool wear.
  - *Tracking* (WIS) — Reveals animal tracks and bear patrol routes on overhead map.
- **Camp, Crafting & Survival:**
  - *Firemaking* (ING/WIS) — Higher ignition odds in wind/rain, longer burn, warmth radius.
  - *Cooking* (ING) — Better stamina/health restoration and temporary food buffs.
  - *Building* (STR/ING) — Faster/cheaper shelters, storage crates, docks, fences.
  - *Tinkering* (ING) — Craft/repair tools, traps, lures, and gear upgrades.
  - *First Aid* (WIS/GRT) — Stronger healing, salves, bandages.
  - *Animal Handling / Deterrence* (GRT) — Scare off bears with noise, flares, or spray.

## 6. Modular Endings & Cutscene Album ("Reels")
- **Design Rule:** Short, nearly silent pixel-art cutscenes (no bloated dialogue/story walls).
- **Non-Linear Ending Checks:** The game evaluates independent win/lose conditions each hour/day so new endings can be bolted on later without rewriting core systems.
- **UX Hook (`REEL SAVED` Badge):** Every time a player sees a cutscene for the first time, save its ID to `localStorage` and pop a brief corner toast badge (e.g., `★ REEL SAVED: "CRASH COVE"`) with a 2-note chime so players instantly understand cutscenes are collectibles.
- **Initial Reel Categories:**
  - *Opening & Endings:* `Crash Cove` (Intro), `The Bunker` (Survive Day 14 at fortified camp), `The Signal` (Repair flare/radio at Ranger Station + Summit Rendezvous), `The Hike Out` (High-mobility frozen pass escape). Future: `The Water Rat` (canoe/raft escape).
  - *Ways to Go (Deaths):* `Caught in the Wake` (caught in Lake Escape), `Out in the Cold` (froze at night), `Bad Berry` (toxic forage), `Raccoon Tax` (lost food stash in raid).
  - *Milestones & Rare Moments:* `Dry Run` (beat Lake Escape without touching water), `Trophy Trout`, `Night Owl` (survive full night away from camp undamaged), `Bear Bluff` (deter a charging bear), `First Spark` (light fire in rain/snow).

## 7. Multiplayer Architecture (Seed + Live Room, ~30-Min Sessions)
- **Session Rules:**
  - Synchronous play in **~30-minute sessions**.
  - **No mid-game reconnects:** If a client disconnects/leaves, the game continues for everyone else, and that player cannot rejoin the room. (If the host leaves in PeerJS mode, the session ends.)
- **Seed + Room Split:**
  - `worldSeed`: Deterministic PRNG (Mulberry32) so every browser generates the exact same outer mountain locally—never send full map arrays over the network.
  - `roomCode`: 4-letter room code connecting players in real time to sync **deltas only** (`playerPos`, `treeChopped`, `berryPicked`, `structureBuilt`, `dayClock`, wildlife states).
- **Networking Layer:** Abstract transport behind a thin `NetworkAdapter` interface (`send()`, `onMessage()`) so the prototype can launch with **Host-Authoritative PeerJS (WebRTC)** and optionally swap to WebSockets later without rewriting game logic.
- **Hybrid Co-op / Solo Mini-Game Encounters (5-Second Join Window):**
  1. **`JOINING` (5 seconds):** When a player triggers a bear/lake encounter on the overworld, the host spawns a pulsing 5-second radial timer ring at the attack coordinates and pings all other players with a dismissible alert (`BEAR! [distance/dir] — 5s`).
     - Triggering player can wait or hit **GO NOW** to start solo immediately.
     - Any teammate who enters the ring before `expiresAt` is added to `participants[]`.
     - Players outside the ring remain uninterrupted on the overworld and see an active encounter marker.
  2. **`ACTIVE`:** Everyone in `participants[]` enters the `448×252` **Lake Escape** mini-game together.
     - Each runner has a distinct jacket color and optional tag.
     - Local jump/swim physics run independently per browser (zero input lag) while broadcasting `{ x, y, state: "run" | "swim" | "jump" }` ~15–20Hz; runners are ghosted (no player-to-player collision).
     - Optional co-op tension: the bear targets whichever runner is furthest back.
  3. **`RESOLVED`:** Each participant reports their outcome (`escaped` / `caught` / `xpEarned`). Once the last participant finishes, the encounter clears from the overworld.
- **Minimal Encounter Network Messages:**
  - `ENCOUNTER_OPEN`: `{ id, type: "lake_escape", x, y, expiresAt, participants: [p1] }`
  - `ENCOUNTER_JOIN`: `{ id, playerId }` *(host validates `now < expiresAt` and broadcasts updated list)*
  - `ENCOUNTER_RESULT`: `{ id, playerId, status: "escaped" | "caught", xpEarned }`

## 8. Existing Working Vertical Slices
- **`lake_escape.html`:** Finite side-scrolling platformer mini-game. Runner anchored near center (`~48%`) so the pursuing bear is visible on the left. Logs, crates, mossy boulders, and barrels; forgiving coyote time/jump buffering; horizontal swimming when falling in water (bear swims faster than player); live shore progress bar; finish dock with campfire/tent; Victory (`ESCAPED!`) & Defeat (`CAUGHT!`) stat-gain summaries.
- **`lake_escape_intro.html`:** 6-shot cinematic opening cutscene with comic-style danger zoom, speed lines, engine failure close-up, wide dive angle, impact splashdown, and horizontal swimming survivor into Crash Cove title reveal.

> **Status (Dec 2026):** both slices now live as scene modules (`src/scenes/minigames/lakeEscape.js`, `src/scenes/cutscenes/crashCove.js`).
