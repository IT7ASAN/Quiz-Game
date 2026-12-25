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

## Online multiplayer (1v1)

Real-time cross-device play via **PeerJS** (WebRTC + free public broker —
no backend needed). Flow: Mode select → "العب مع صديقك عن بعد" → host
creates a room and shares the 6-char code → guest joins → host picks
category & question count → both answer the same questions simultaneously
(correct = 10 pts + up to 5 speed bonus). Host is authoritative: it
draws questions, validates answers, and broadcasts reveal/score/end.

Files: `src/net/peer.ts` (session/transport), `OnlineLobby.tsx`
(create/join), `OnlineSetup.tsx` (host category pick / guest waiting),
`OnlineGame.tsx` (shared quiz UI, role-split logic).

## Multiplayer roadmap

`src/net.ts` remains the bus for solo-session events; `src/net/peer.ts`
carries the P2P protocol. To expand rooms (2v2, tournaments), extend
the message protocol in `peer.ts` and fan out `question`/`reveal`
payloads per team.

## Develop / build

```bash
npm install
npm run dev      # local dev
npm run build    # typecheck + production build → dist/
npm run preview  # serve the production build
```

Deployed via GitHub Actions → https://it7asan.github.io/Quiz-Game/
