<p align="center"><img src="assets/orbie.gif" alt="Orbie, the ghost who keeps a receipt for everything your smart home does" width="640"></p>

<h1 align="center">Orbie</h1>
<p align="center"><b>Your assistant acts. Orbie proves it.</b><br>
A self-hosted MCP server that gives every smart-home action a receipt, a fence, an undo and an honest "why".</p>

<p align="center">
  <img src="docs/screenshots/landing.png" alt="Orbie landing page with the 3D house and an example receipt" width="860">
</p>

Built for the **Amazon Developer Hackathon, Alexa+ track**, with [Kiro](https://kiro.dev), by [@himanshu007-creator](https://github.com/himanshu007-creator).

> Voice assistants now turn on lights, unlock doors and run the heating. When one gets it wrong at 2 AM, you get a shrug. Banks solved that with receipts. Orbie brings the same idea home.

## What it does

| | |
| --- | --- |
| **Receipt** | Every action prints a hash-chained receipt: what changed, what was left alone, who asked, how sure we are (evidence A, B, C or `?`). |
| **Fence** | "Lights off" does not kill the grow lights or the freezer. Protected devices are fenced, big requests need a hold-to-confirm. |
| **Undo** | One word restores the exact previous states, or says what changed since and touches nothing. |
| **Honest why** | "Why did the hallway lamp turn on?" is answered from the ledger only. If nobody recorded it, Orbie says "I can't tell" and does not guess. Ask about something that never happened and it says so. |
| **Ghost hunt** | Changes nobody can explain are grouped, and repeating ones ("every ~60 minutes") are flagged. |

<p align="center">
  <img src="docs/screenshots/house.png" alt="The 3D house" width="420">
  <img src="docs/screenshots/receipt.png" alt="A receipt and an achievement unlock" width="420">
</p>
<p align="center">
  <img src="docs/screenshots/ghosts.png" alt="The Ghosts tab with a repeating hallway lamp" width="420">
  <img src="docs/screenshots/tape.png" alt="The receipt tape" width="420">
</p>

## Try it in two minutes

```bash
git clone <this repo> && cd <this repo>
docker compose up          # then open http://localhost:3001
```

No Docker? `npm install && npm run demo` (Node 22+). The full beginner guide is [SETUP.md](SETUP.md).

Then:
1. Say **"lights off"**: a receipt prints, the grow lights stay on.
2. Menu, **Playground**, **Summon a ghost**, then ask **"any ghosts?"** and **"why did it turn on?"**.
3. Press **/** for every command, **← →** to walk through rooms, **↑ ↓** on the home page to move between sections.

<p align="center">
  <img src="docs/screenshots/commands.png" alt="The slash command list" width="420">
  <img src="docs/screenshots/stamps.png" alt="The stamp book" width="420">
</p>

## The Alexa+ track: where the required tech lives

| Requirement | Where |
| --- | --- |
| Self-hosted MCP server, Streamable HTTP, spec 2025-11-25 | [`packages/server/src/main.ts`](packages/server/src/main.ts): `createMcpHandler` (stateless) behind `createMcpExpressApp` |
| One tool registry, seven tools | [`packages/core/src/tools.ts`](packages/core/src/tools.ts), registered in a single loop in [`register.ts`](packages/server/src/register.ts) |
| MCP Apps views (`ui://receipt`, `timeline`, `ghosts`, `confirm`) | [`register.ts`](packages/server/src/register.ts), built from [`packages/web/src/views`](packages/web/src/views) |
| Simulated Alexa+ web experience | the app itself: a simulated assistant calling the server through the official MCP client |

Conformance checked against the running server: `initialize` negotiates `2025-11-25`; an invalid `Origin` gets **403**; `GET /mcp` gets **405** (no SSE stream offered, as the spec allows); an unsupported `MCP-Protocol-Version` gets **400**; notifications get **202**.

Point any MCP client at it:

```bash
npx @modelcontextprotocol/inspector --cli http://localhost:3001/mcp --transport http --method tools/list
```

### Tools

| Tool | Purpose |
| --- | --- |
| `home_find` | Devices, rooms, states, abilities |
| `home_plan` | Dry run: targets, what was fenced, a verdict, a single-use `confirm_token` when needed |
| `home_act` | Execute a plan and print the receipt |
| `receipts_why` | Explain a change from the ledger only: attributed, partial, unknown or no activity. Optional `claimed_change` lets it correct a false premise |
| `receipts_timeline` | Recent receipts and whether the chain still verifies |
| `receipts_undo` | Restore prior states, or report conflicts and write nothing |
| `ghosts_scan` | Unexplained changes and repeating cycles |

## Measured, not claimed: Phantom Bench

Nine publicly reported smart-home failures, replayed against a naive assistant and the same assistant with Orbie. Seeded and deterministic.

<p align="center"><img src="docs/screenshots/bench.png" alt="Phantom Bench results" width="640"></p>

| | Naive | With Orbie |
| --- | --- | --- |
| Levels passed (of 9) | 0 | **9** |
| Protected devices touched | 3 | **0** |
| Made-up answers | 3 | **0** |
| Wrong-target actions | 8 | **0** |

Run it: `npm run bench`. The suite: 137 unit and property tests (`npm test`) and 19 browser tests (`npm run e2e`).

## Your own home, your own AI

- **Set up my home** builds rooms and devices by hand, from a template, or by importing from **Home Assistant**. A real home starts in **Preview**: Orbie plans and records but never touches a device, and receipts say `DRY RUN`. Live control needs `LIVE=1` on the server and a typed confirmation; unlocking a door always needs a hold-to-confirm. No Home Assistant to hand? `npm run mock-ha` pretends to be one.
- **Any OpenAI-compatible model** (OpenAI, Groq, OpenRouter, Ollama, LM Studio) through three lines in `.env`. The key stays on the server. The model can never confirm a risky plan; only the hold-to-confirm gesture can. Without a key, plain commands still work.
- **Replies are read aloud** (menu, *Replies read aloud*), with a quiet music loop you can mute from every screen.
- **Frontend-only mode** (`npm run build:local`): the whole engine runs in the browser with IndexedDB for receipts, home and progress. This is what the hosted link uses.

<p align="center">
  <img src="docs/screenshots/setup.png" alt="The home setup wizard" width="420">
  <img src="docs/screenshots/connect.png" alt="Connecting Home Assistant" width="420">
</p>

## Honest limits

- **Alexa+ is simulated.** Alexa+ partner tooling is not public, so I could not test against a real Alexa+. [FRICTION.md](FRICTION.md) lists what that cost.
- **Home Assistant** is tested against a faithful mock hub over real HTTP and WebSocket, not against a physical home.
- **Receipts audit what flows through Orbie.** The hash chain makes edits evident; it is not a signature scheme.
- No AWS runtime services are used.

## Architecture

```mermaid
flowchart LR
  UI["Orbie web app (React, 3D)"] -->|MCP client| S["MCP server\nStreamable HTTP /mcp"]
  Alexa["Any MCP client\n(Alexa+ style)"] -->|MCP| S
  S --> C["core: tools, policy, resolver,\nwhy, ghosts, ledger"]
  C --> H["Home: simulated or Home Assistant"]
  C --> L[("Ledger: JSONL / IndexedDB")]
  UI -.->|/api/llm, /api/stt| P["Your LLM provider"]
```

`packages/core` has no Node or DOM APIs, so one engine runs in the server, in the browser and in the bench.
`packages/server` is Express plus the MCP handler. `packages/web` is the app and the four MCP App views. `packages/bench` is Phantom Bench.

## Security and privacy

- The server binds to loopback by default; `Host` and `Origin` are validated. In Docker set `ALLOWED_HOSTS`.
- Confirmation tokens are HMAC-SHA-256 over the plan id and expiry, single use, five-minute lifetime.
- API keys and the Home Assistant token live only in the server's environment and never reach the browser.
- No audio is stored. Shared receipts keep only the hour, device kinds, evidence and verdict, and live in the URL fragment.

## Develop

```bash
npm run dev         # server + web with hot reload (web on :5173)
npm test            # unit and property tests
npm run e2e         # build, then browser tests
npm run lint
```

## License

MIT, see [LICENSE](LICENSE).
