# Set it up in five minutes

You do not need to write any code. Pick one way.

## A. Just look (no install)

Open the website. A whole practice home runs in your browser, and what you change is saved on your device only.

## B. Run it on your computer with Docker (easiest)

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and start it.
2. Download this project (green **Code** button, then **Download ZIP**) and unzip it. Or: `git clone <repo-url>`.
3. In that folder run:

   ```
   docker compose up
   ```

4. Open <http://localhost:3001>.

Stop it with `Ctrl+C`. Your receipts and your home are kept in a Docker volume between runs. To start fresh: `docker compose down -v`.

## C. Run it with Node (if you already use Node)

Needs Node 22 or newer.

```
npm install
npm run demo
```

Open <http://localhost:3001>. For live reloading while you edit the code, use `npm run dev` instead and open <http://localhost:5173>.

## See something unexplained in 60 seconds

1. Open the app and say **"lights off"**. A receipt prints and the grow lights are fenced off.
2. Press the menu (three dots), choose **Playground**, then **Summon a ghost**.
3. Ask **"any ghosts?"** and then **"why did it turn on?"**. The answer comes only from the record, and says "I can't tell" when it cannot.

If you do not see the Playground, the server was started without demo mode. `docker compose up` and `npm run demo` both turn it on.

## Make the assistant smarter (optional)

Without any key, plain commands such as "lights off" and "undo" work. For free-form sentences, copy `.env.example` to `.env` and fill in three lines. Any OpenAI-compatible service works: OpenAI, Groq, OpenRouter, or a model on your own computer (Ollama, LM Studio).

```
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=your-key
LLM_MODEL=gpt-4o-mini
```

Restart afterwards (`docker compose up` again, or stop and rerun `npm run demo`). The key stays on the server; it is never sent to the browser.

## Use your own home

Open the app, menu, **Set up my home**. Build rooms and devices by hand, or choose **Connect Home Assistant**.

- No Home Assistant yet? Run `npm run mock-ha` in a second terminal. It pretends to be one. Use `http://127.0.0.1:8123` and the token it prints.
- A real home starts in **Preview**: Receipts plans and records everything but never touches a device. To allow real control, set `LIVE=1` in `.env`, restart, and type the confirmation sentence the app asks for. Unlocking a door always needs a hold-to-confirm.

Put the address and token in `.env` as `HA_URL` and `HA_TOKEN`. The token stays on the server.

## Connect another assistant (MCP)

Receipts is an MCP server (Streamable HTTP, spec 2025-11-25). Point any MCP client at:

```
http://localhost:3001/mcp
```

Check it from the command line:

```
npx @modelcontextprotocol/inspector --cli http://localhost:3001/mcp --transport http --method tools/list
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `docker compose up` says the port is busy | Stop whatever uses port 3001, or change the left `3001` in `docker-compose.yml`. |
| The page loads but says the server is unreachable | Use `http://localhost:3001`, not another hostname. For another name, add it to `ALLOWED_HOSTS` in `.env`. |
| No sound | Click anywhere once; browsers keep sound off until you do. Use the speaker button to mute. |
| The 3D house is missing | Your browser needs WebGL2. The 2D plan works everywhere (menu, **Switch to 2D plan**). |
| Replies are not read aloud | Menu, **Replies read aloud**. Some browsers have no speech voices installed. |
