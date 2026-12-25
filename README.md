# Quiz Game — تحدي المعلومات

Bilingual (AR/EN RTL) trivia game — **React 19 + TypeScript + Vite**,
game-show visual style, deployed to GitHub Pages.

## Structure

```
index.html            Vite entry (AR/RTL, fonts, favicon)
src/
  main.tsx            React bootstrap
  App.tsx             Screen router + game setup state
  types.ts            Shared types (GameMode, Question, TeamStats, ...)
  index.css           Game-show theme (dark arena, neon gradients, glow)
  audio.ts            Web-Audio sound effects
  net.ts              Session transport — local loopback today,
                      WebSocket/realtime-ready for remote multiplayer
  data/questions.ts   questionsDB — 8 categories, cloned+reshuffled
                      for endless mode
  game/engine.ts      Deck drawing, shuffling, limits, constants
  components/
    ModeSelect.tsx    Single / dual mode picker
    NameInput.tsx     Player or team names
    CategorySelect.tsx Category grid + question count + endless toggle
    QuizScreen.tsx    HUD, timer, question card, options, scoring
    ResultsScreen.tsx Verdict banner, team cards, confetti, actions
```

## Features

- Single-player and alternating dual-team modes
- 8 knowledge categories; question count stepper (mode-aware limits)
- **Endless mode (∞)** — deck reshuffles forever, progress bar shows live accuracy
- 30s per-question timer (pausable), +10 pts per correct answer
- Early finish (🏁), theme (dark/light), sound & timer toggles
- Game-show UI: animated gradient titles, glowing question border,
  staggered option entrances, confetti, team color coding
- Session events via `net.emit()`: `game:started`, `question:shown`,
  `answer:result`, `game:ended`

## Multiplayer roadmap

`src/net.ts` is the single integration point. Implement a remote
transport (WebSocket / Firebase / Supabase Realtime) that broadcasts
`net.emit()` payloads to peers and feeds incoming messages back via
`net.receive(type, payload)` — game logic stays untouched.

## Develop / build

```bash
npm install
npm run dev      # local dev
npm run build    # typecheck + production build → dist/
npm run preview  # serve the production build
```

Deployed via GitHub Actions → https://it7asan.github.io/Quiz-Game/
