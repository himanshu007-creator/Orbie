# Friction log: building for Alexa+

Only the Alexa+ and MCP side. What got in the way, what I did about it, and what I could not verify.

## Could not test against real Alexa+

Alexa+ integration tooling is partner-only, so there is no public sandbox, simulator or test harness for an MCP integration. Everything here was tested with the official MCP client SDK, the MCP Inspector and the `basic-host` for MCP Apps. Nothing in this repo has talked to a real Alexa+. The web app is a simulated assistant, and it says so on every screen.

## The hackathon rules page could not be fetched

The Devpost rules page answered automated requests with 403, so I worked from the track text I was given plus search results quoting the rules. The MCP spec version (2025-11-25 or later) and Streamable HTTP are the parts I relied on. Check the official rules before submitting.

## Self-hosted versus "judges can click a link"

The track asks for a **self-hosted** MCP server, which cannot be a static page. I built both: the real server (`docker compose up`, `npm run demo`) and a frontend-only mode that runs the same engine in the browser so a hosted link works. The hosted link therefore shows the simulated experience, not a public MCP endpoint, and the README says so.

## MCP transport details that bit me

- **`GET /mcp` returns 405.** The server is stateless and offers no SSE stream, which the spec allows. The official client still opens that GET and the browser logs it as a console error. My tests filter that one URL.
- **DNS-rebinding protection needs hostnames, not `host:port`.** Binding to loopback is fine, but in a container (`HOST=0.0.0.0`) the helper rejects every request unless `allowedHosts` lists the names people use. The option takes bare hostnames (`localhost,127.0.0.1`). I found this in the type docs, not the guide.
- **The v2 SDK packages are new** (`server`, `node`, `express`, `client`, `ext-apps`). The stateless `createMcpHandler` pattern needs a fresh `McpServer` per request; all state had to move into the engine.
- **MCP Apps views are one single-file HTML per `ui://` resource.** Four separate Vite builds, each verified in `basic-host`.

## Designing for a voice assistant, with no standard for the hard parts

- **No standard way to confirm a risky action.** A tool call has no "ask the user first" step. I added a `confirm_token` returned by `home_plan` that `home_act` requires. When a language model drives the tools, the token is never shown to it, so only a human gesture (hold to confirm) can approve.
- **No caller context.** A tool call carries no room, user or device. I pass `room` as an optional argument and default it to the speaker's room.
- **Speech and screen need different payloads.** Every tool returns a `speakable` sentence for voice and structured data for the UI.
- **"Why did it turn on?" invites a false premise.** An assistant tends to explain a change that never happened. I added an optional `claimed_change` argument so the answer can say "I have no record of it turning on".
- **Explaining honestly needs evidence, and a plain assistant has none.** Receipts record an evidence grade (A, B, C or `?`) per change. In the simulated home the source of every change is known, so the interesting case, a real home where it is not, is only exercised through a mock Home Assistant hub.

## Not done

- A public hosted MCP endpoint.
- Authentication on `/mcp`. The spec says servers SHOULD authenticate; Orbie relies on loopback binding and Host/Origin checks.
- An Agent Skill file. The submission is the MCP server.
