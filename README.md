# Quiz Game — تحدي المعلومات

Bilingual (AR/EN RTL) trivia game. Single-file origins, now a modular ES-module codebase ready for remote multiplayer.

## Structure

```
index.html          Markup only — sections, buttons, inline onclick hooks
styles.css          All CSS (base theme + professional polish layer)
js/
  main.js           Bootstrap: exposes game API on window, starts app
  state.js          Central mutable gameState (future replicated snapshot)
  data/questions.js questionsDB — 8 categories, reshuffled for endless mode
  audio.js          Web-Audio sound effects (start/correct/wrong/timeout/win/reset)
  net.js            Session transport layer — local loopback today,
                    WebSocket/realtime-ready for remote multiplayer
  game.js           Game engine + UI logic (screens, quiz flow, timer, results)
```

## Multiplayer roadmap

Game events already flow through `net.emit()` in `js/net.js`:

- `game:started` — mode, category, question count, player name
- `question:shown` — category + question index + text
- `answer:result` — selected vs correct answer, per question
- `game:ended` — final scores for all players/teams

To go remote: implement a `RemoteTransport` (WebSocket / Firebase /
Supabase Realtime) that broadcasts `net.emit()` payloads to peers and
feeds incoming messages back via `net.receive(type, payload)`.

## Run locally

ES modules require HTTP (not `file://`):

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Deployed via GitHub Pages: https://it7asan.github.io/Quiz-Game/
