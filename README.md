# Stellar Drift — Web-Based Slot Game Engine

A production-quality slot game client built from scratch with **PixiJS 7**, **TypeScript**, and **GSAP**, demonstrating mastery of real-time game rendering, complex state management, and industry-standard slot mechanics.

> **Quick Start:** Open `dist/index.html` in any modern browser to play immediately — no build tools required.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Key Technical Features](#key-technical-features)
- [Tech Stack](#tech-stack)
- [Architecture Overview](#architecture-overview)
- [Project Structure](#project-structure)
- [Design Patterns & Architecture Decisions](#design-patterns--architecture-decisions)
- [Game Features](#game-features)
- [Getting Started (Development)](#getting-started-development)
- [Build & Deployment](#build--deployment)
- [Performance](#performance)

---

## Project Overview

Stellar Drift is a fully client-side slot game engine featuring a 5×3 reel grid with 20 paylines, tumble/cascade mechanics, free spins with progressive multipliers, a gamble (double-or-nothing) sub-game, progressive jackpot, volatility control, turbo mode, achievements, daily quests, theme switching, and procedurally generated visuals and audio — all running at 60 FPS in the browser.

The architecture mirrors a real production slot game: a **MockServer** simulates a Remote Gaming Server (RGS) by returning a `GameEvent[]` array, and the frontend acts purely as an **event interpreter**, sequentially awaiting each animation in an async queue. This decoupling means swapping the mock server for a real WebSocket-based RGS requires zero changes to the rendering layer.

---

## Key Technical Features

| Category | Implementation |
|---|---|
| **Async Event Queue** | Server returns `GameEvent[]`; frontend loops through events awaiting each animation sequentially — identical to production slot architecture |
| **Reel Anticipation** | Detects scatter patterns across reels and applies extended spin duration + dramatic easing on remaining reels for suspense |
| **Tumble/Cascade** | Winning symbols are removed with scale-down animations, remaining symbols cascade with bounce easing, new symbols fill from above |
| **Turbo Mode** | Halves reel spin durations and auto-spin delays for high-speed gameplay |
| **Volatility Control** | Three-tier RNG weight system (Low/Medium/High) — adjusts symbol distribution and win frequency dynamically |
| **Object Pooling** | Generic `ObjectPool<T>` prevents GC spikes — symbols and particles are recycled, not created/destroyed |
| **Procedural Rendering** | All 12 slot symbols drawn with PixiJS Graphics API (gradients, glow, detail) — zero external image assets |
| **Procedural Background** | 200+ individually placed elements: Milky Way band, 26 nebula patches, 3 spiral galaxies, 1100+ stars, 10 star clusters, 12 constellation patterns, 15 planets, 52+ asteroids in 3 belts, 22 aurora bands, 3 space stations, 4 satellites, 6 shooting stars, 3 UFOs, 3 comets, 50 warp lines, 12 cosmic rays, black hole, supernova remnant, pulsar beams, 7 lens flares, solar wind streamers, rocket ships — all procedural |
| **Procedural Characters** | 7 animated mascot characters (robot buddy, floating astronaut, grey alien, xenomorph creature, space jellyfish, space cat in helmet, helper drone, baby alien in egg) — all drawn with Graphics API and animated with GSAP |
| **Procedural Audio** | All sound effects and ambient BGM synthesized with Web Audio API oscillators, envelopes, and LFO modulation |
| **Spatial Audio** | Win sounds stereo-panned based on symbol grid position using `StereoPannerNode` |
| **Haptic Feedback** | `navigator.vibrate()` patterns triggered on reel stop, wins, big wins, and bonus triggers for mobile devices |
| **Shader Effects** | PixiJS `ColorMatrixFilter` hue rotation on Jackpot (subtle ambient glow) and BigWin text (rainbow cycle) |
| **Theme System** | Three switchable color palettes (Space, Cyberpunk, Classic Gold) demonstrating decoupled visual architecture |
| **Gamble Sub-Game** | Multi-state double-or-nothing mini-game with card flip animation, demonstrating nested game flow management |
| **Progressive Jackpot** | Smoothly animated counter with eased value transitions, fed by 2% of each bet |
| **Energy/Progression** | Vertical energy bar fills from crystal symbols, triggers level-ups with persistent `localStorage` state |
| **Daily Quests** | Five daily objectives (spin count, win count, bonus trigger, total winnings, gamble win) with progress bars and daily reset via `localStorage` |
| **Achievements** | Eight honor badges with progress tracking, toast notifications on unlock, and persistent `localStorage` state |
| **Hot/Cold Symbols** | Statistical panel showing most and least frequent symbols with counts and percentages |
| **Big Win Screenshot** | Canvas-to-PNG export for sharing big wins |
| **In-Game Paytable Editor** | Developer tool to modify symbol payouts at runtime, demonstrating data-driven architecture |
| **Responsive Scaling** | `ResponsiveManager` calculates a uniform scale factor from a 1280×720 design size, handling resize, orientation change, and DPI |
| **Touch Gestures** | Swipe-down gesture detection for mobile SPIN, with angle tolerance and velocity thresholds |
| **Session Statistics** | Tracks spins, wagered, won, hit rate, RTP, streaks, biggest win, and gamble win/loss record |
| **Type-Safe Events** | `EventBus` uses TypeScript generics for compile-time event name → payload type checking |
| **Eased Animations** | GSAP with `back.out`, `bounce.out`, `elastic`, `sine.inOut`, and `power2.out` easing throughout for polished game feel |
| **Enhanced Perf Monitor** | Dev overlay showing FPS, frame time, pool stats, particle count, estimated draw calls, and JS heap memory |

---

## Tech Stack

| Technology | Role |
|---|---|
| [PixiJS 7](https://pixijs.com/) | WebGL/Canvas 2D rendering engine |
| [TypeScript 5.9](https://www.typescriptlang.org/) | Strict type safety (`strict: true`) |
| [GSAP 3](https://gsap.com/) | Animation engine with PixiPlugin integration |
| [Vite 7](https://vitejs.dev/) | Build tooling with ESBuild minification and code splitting |

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                     GameController                       │
│  (Orchestrator — wires layers, events, and game flow)   │
├──────────┬──────────┬──────────┬───────────┬────────────┤
│ MockServer│ ReelSet  │ Effects  │    UI     │   Audio    │
│  (RGS)   │ + Reels  │ Layer    │  Layer    │  Manager   │
│          │ + Pool   │          │           │            │
├──────────┴──────────┴──────────┴───────────┴────────────┤
│                      EventBus                            │
│         (Typed pub/sub — zero direct coupling)           │
├─────────────────────────────────────────────────────────┤
│              ResponsiveManager + TouchGesture            │
│          (Viewport scaling + mobile input)               │
└─────────────────────────────────────────────────────────┘

Data Flow:
  1. User taps SPIN → EventBus emits 'ui:spin-button'
  2. GameController deducts bet, calls MockServer.spin(betAmount)
  3. MockServer returns SpinResponse { events: GameEvent[], balance, totalWin }
  4. GameController loops through events[], awaiting each animation:
     SPIN_RESULT → reel spin animation
     WIN_LINE → highlight + payline overlay + particles + spatial audio
     TUMBLE → remove + cascade + refill
     BONUS_TRIGGER → visual transition + free spin intro + haptic
     BONUS_COMPLETE → summary + coin rain
  5. Balance updated, achievements/quests/stats tracked, state returns to IDLE
```

---

## Project Structure

```
src/
├── main.ts                    # Entry point — PixiJS app creation, loading screen
├── core/
│   ├── EventBus.ts            # Typed pub/sub system (generics for event→payload mapping)
│   ├── GameConfig.ts          # Grid dimensions, symbol definitions, paytable, 20 paylines
│   ├── ObjectPool.ts          # Generic object pool with Poolable interface
│   ├── ResponsiveManager.ts   # Viewport scaling, resize handling, layout calculation
│   ├── StateMachine.ts        # Generic FSM with typed states and transition validation
│   ├── TouchGesture.ts        # Swipe-down gesture detector for mobile SPIN
│   └── Types.ts               # All type definitions (SymbolId, GameEvent discriminated union, etc.)
├── engine/
│   ├── Reel.ts                # Single reel column — GSAP spin with anticipation + turbo support
│   ├── ReelSet.ts             # 5-reel orchestrator — scatter detection, staggered stops
│   └── SymbolView.ts          # Procedural symbol renderer (12 unique space-themed icons)
├── game/
│   └── GameController.ts      # Top-level orchestrator — layers, event wiring, game loop
├── effects/
│   ├── BigWinPresentation.ts  # Tiered celebration (BIG/MEGA/ULTRA) with screen shake + shaders
│   ├── ParticleManager.ts     # Object-pooled particles — bursts, sparkles, coin rain
│   └── WinLineOverlay.ts      # Animated payline overlays with glow layers
├── ui/
│   ├── HUD.ts                 # Balance, bet, WIN tracker, SPIN/STOP button, auto-spin
│   ├── FPSMonitor.ts          # Dev-only perf overlay (FPS, draw calls, heap, pool stats)
│   ├── GambleModal.ts         # Double-or-nothing sub-game with card flip animation
│   ├── JackpotDisplay.ts      # Progressive jackpot counter with eased ticker + hue shader
│   ├── PaytableModal.ts       # Multi-page info panel (symbols, paylines, rules)
│   ├── StatsPanel.ts          # Session statistics tracker and display
│   ├── VolatilitySelector.ts  # Modal for choosing Low/Medium/High volatility
│   ├── HotColdPanel.ts        # Hot & Cold symbol frequency display
│   ├── EnergyBar.ts           # Vertical energy bar with level-up progression
│   ├── DailyQuests.ts         # Five daily objectives with progress bars + localStorage
│   ├── Achievements.ts        # Eight honor badges with toast notifications + localStorage
│   ├── ThemeSwitcher.ts       # Three-palette theme selector (Space/Cyberpunk/Classic)
│   └── PaytableEditor.ts      # In-game paytable payout editor for developers
├── audio/
│   └── AudioManager.ts        # Procedural Web Audio API synthesis + spatial audio + haptics
└── server/
    └── MockServer.ts          # RGS simulator — weighted RNG with volatility control, paylines, tumbles
```

---

## Design Patterns & Architecture Decisions

### Event-Driven Architecture
All game components communicate exclusively through the typed `EventBus`. The HUD never imports ReelSet; the AudioManager never imports GameController. This makes components independently testable and replaceable.

### Async Event Queue
The server response is a flat `GameEvent[]` array. The controller's `processEventQueue()` method iterates through events sequentially, `await`-ing each animation. This mirrors production slot engines where the server dictates the entire outcome and the client is purely a presenter.

### Object Pooling
`ObjectPool<T extends Poolable>` recycles SymbolView instances and particle Graphics to avoid garbage collection pauses during gameplay. The pool pre-allocates objects at startup and tracks active/available counts (visible in the dev FPS overlay).

### Procedural Asset Generation
Zero external image or audio files are used. All 12 slot symbols are drawn programmatically with PixiJS Graphics (vector shapes, gradients, glow effects). The background scene contains 200+ individually placed elements spanning nebulae, spiral galaxies, planets, asteroid belts, constellations, aurora, space stations, satellites, shooting stars, UFOs, comets, warp lines, cosmic rays, a black hole, supernova remnant, pulsar beams, lens flares, solar wind streamers, rocket ships, and space debris. Seven animated mascot characters are drawn with the Graphics API. All audio is synthesized with the Web Audio API. This demonstrates technical capability while keeping the project self-contained and lightweight (~700 KB total, ~210 KB gzipped).

### Separation of Concerns
- **MockServer** owns all game math (RNG, payline evaluation, tumble logic, bonus progression, volatility weights)
- **GameController** owns the game loop, layer management, and event routing
- **UI components** (HUD, Paytable, Stats, Gamble, Quests, Achievements, Energy, etc.) are self-contained Containers
- **Effects** (particles, win lines, big win, shaders) are independent of game state

### Data Persistence
The `EnergyBar`, `DailyQuests`, and `Achievements` systems persist their state to `localStorage`, allowing progress to survive page refreshes and demonstrating client-side data lifecycle management.

### Responsive Design
The game targets a 1280×720 design canvas. `ResponsiveManager` computes a uniform scale factor (`min(scaleX, scaleY)`) and applies it to the stage, with centering offsets for aspect ratio differences. A `ResizeObserver` with debouncing handles dynamic viewport changes.

---

## Game Features

- **5×3 Reel Grid** with 20 paylines and left-to-right evaluation
- **12 Space-Themed Symbols** — Wild (Supernova), Scatter (Wormhole), Bonus (Black Hole), and 9 regular symbols
- **Tumble/Cascade Mechanic** — winning symbols removed, new symbols fall from above, re-evaluation continues up to 8 cascades
- **Free Spins Bonus** — 3+ Scatter symbols trigger 10 free spins with progressive multiplier (1x → 10x)
- **Reel Anticipation** — when 2+ scatters land on early reels, remaining reels slow down with dramatic easing
- **Gamble (Double or Nothing)** — after a qualifying win, guess High/Low on a card to double winnings (max 5 rounds)
- **Progressive Jackpot** — 2% of every bet contributes to a smoothly-animated jackpot counter with hue-shift shader
- **Big Win Presentations** — tiered celebrations (BIG/MEGA/ULTRA) with screen shake, coin rain, count-up, and rainbow hue shader
- **Turbo Mode** — toggle via ⚡ button to halve all reel spin durations and reduce auto-spin delay
- **Volatility Selector** — choose Low (frequent small wins), Medium (balanced), or High (rare big wins) via 🎯 button
- **Energy/Progression System** — collect crystal symbols to fill the energy bar; level up for jackpot bonuses
- **Daily Quests** — five rotating objectives (spin count, wins, bonus triggers, total winnings, gamble wins) with daily reset
- **Achievements** — eight honor badges (Frequent Flyer, Lucky Star, Supernova, Warp Drive, Daredevil, Space Tycoon, Commander, Orbit Master) with toast notifications
- **Hot/Cold Symbols** — statistical panel showing which symbols appear most and least frequently
- **Theme Switcher** — three color palettes (Space, Cyberpunk, Classic Gold) via 🎨 button
- **Screenshot/Share** — export the current game canvas as PNG via 📸 button
- **In-Game Paytable Editor** — developer tool to adjust symbol payouts at runtime via ⚙ button
- **Auto-Spin** — continuous play with automatic stop on insufficient balance
- **Session Statistics** — total spins, wagered, won, hit rate, RTP, streaks, gamble record
- **Paytable** — multi-page modal showing symbol values, payline diagrams, and game rules
- **Touch Gestures** — swipe-down to spin on mobile devices
- **Spatial Audio** — win sounds stereo-panned by symbol position
- **Haptic Feedback** — vibration patterns on reel stop, wins, big wins, and bonus triggers (mobile)
- **Procedural Audio** — all sounds and ambient BGM synthesized in real-time
- **Mute/Reset Controls** — full audio control and session reset

---

## Getting Started (Development)

### Prerequisites
- [Node.js](https://nodejs.org/) v18+ (LTS recommended)
- npm (comes with Node.js)

### Install & Run

```bash
npm install
npm run dev
```

The development server starts automatically and opens in your default browser.

### Available Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start Vite dev server with HMR |
| `npm run build` | TypeScript check + production build → `dist/` |
| `npm run preview` | Preview the production build locally |

---

## Build & Deployment

```bash
npm run build
```

The `dist/` folder contains the complete production build:
- `index.html` — entry point (all asset paths are relative)
- `assets/` — code-split bundles (pixi, gsap, app code)

The build can be served from any static file host, or opened directly via `dist/index.html` in a browser.

---

## Performance

- **60 FPS** target maintained on desktop and mobile
- **Object pooling** eliminates GC pauses during reel spin and particle effects
- **Code splitting** separates PixiJS (493 KB gzipped: 149 KB) and GSAP (70 KB gzipped: 27 KB) into separate chunks
- **Batched static Graphics** — hundreds of background elements are consolidated into shared `Graphics` objects to minimize draw calls
- **ES2022 target** enables modern JavaScript optimizations
- **Resolution capping** at `2x` device pixel ratio prevents excessive fill rate on high-DPI mobile screens
- **Dev-only FPS monitor** (with draw call / heap tracking) stripped from production builds via `import.meta.env.DEV` guards
