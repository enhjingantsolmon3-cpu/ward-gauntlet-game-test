# MED2026: Ward Gauntlet

A retro co-op hospital platformer for up to 10 players, plus spectators. Built with HTML5 Canvas, TypeScript, Vite and a small WebSocket relay.

## Run it

```sh
npm install
npm run dev      # game and relay together, on http://localhost:5173
npm test         # rules, balance and relay tests
```

Phones on the same Wi-Fi can open the "Network" address Vite prints.

**No server needed:** on the title screen pick **Test: bots / local keys**. It adds CPU interns and an optional second player on the same keyboard. Hosting with a code in this mode links tabs of one browser.

## Add your jokes

| File | What to edit |
| --- | --- |
| `src/data/patientDiagnoses.ts` | Patients: label, symptom, discharge note, tool, damage, signature attack |
| `src/data/examQuestions.ts` | The professor's final-exam questions |

The engine reads patient and exam text from these two files only. Blank slots show as "UNCODED CASE".

## Controls

| | Keyboard | Two players on one keyboard | Touch |
| --- | --- | --- | --- |
| Move, jump, climb | Arrows or WASD | P1 WASD, P2 arrows | Pad and Jump |
| Use tool | Space or J | P1 Space, P2 J | Use |
| Swap tool | E or K | P1 E, P2 K | Swap |

Down drops through a grate.

## Rules

- Everyone has 2 hearts. Coffee gives one back.
- At 0 hearts you are in CODE GRAY. A teammate's touch revives you: at once if they have a charge, or in about 2 seconds without one. Closing a case earns a charge.
- Three hits with the right tool close a case, rising to six for a team of ten. The wrong tool does 1 damage.
- Curing the patient starts the final exam. Tools become answers A to D.

## Put it online

The relay and the game run as one Node process:

```sh
npm run build
PORT=8787 npm start
```

On Railway, create a project from this GitHub repository, then use Settings > Networking > Generate Domain. `railway.json` sets the rest.

Any host that runs Node and allows WebSockets works. Use a single instance, because rooms live in memory. To host the page somewhere else, build it with `VITE_RELAY_URL=wss://your-relay.example/ws`.

## How it fits together

- `src/game`: rules, movement and bots. No drawing, no network, no jokes.
- `src/net`: `session.ts` runs a match. `online.ts` and `local.ts` are two interchangeable ways to reach other players.
- `src/render`, `src/audio.ts`, `src/input.ts`: pixels, sound, controls.
- `server/relay.mjs`: rooms, host election, reconnects.

One player's browser is the host and runs the rules. If they leave or lock their phone, the relay picks another player and the match continues. The host is trusted, so this suits friends, not ranked play.
