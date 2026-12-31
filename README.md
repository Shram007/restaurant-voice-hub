# Restaurant Voice Hub

A voice agent takes phone orders for a restaurant, and this dashboard shows what it did: orders, calls, and the menu it sells from.

**[Open the demo](https://restaurant-voice-hub.vercel.app/)** and press **Play a sample call**, or be the caller yourself.

![A finished sample call beside the tools the agent used](docs/overview.png)

## What's real in the demo

The public demo opens on **sample data**, so it works with no server, no account and no key.

| In the demo | In a real setup |
| --- | --- |
| A rule-based agent in your browser. No AI model. | An ElevenLabs agent, on a voice call |
| The five tools, working on made-up data in your tab | The same five tools on the FastAPI server |
| Changes last until you close the tab | Supabase Postgres |

[`shared/tool-cases.json`](shared/tool-cases.json) describes what the five tools must do. The tests run it against the server's tools over HTTP, against the MCP server, and against the demo's copy, so the three can't drift apart.

## How it works

```
caller ── ElevenLabs agent ── 5 webhook tools ── FastAPI ── Supabase Postgres
                                                    │
                                          React dashboard
```

| Tool | What it does |
| --- | --- |
| `menu_search` | Finds menu items and FAQs. An empty search lists the menu. |
| `order_create_or_update` | Starts a draft order, or changes one. Works out tax and total. |
| `get_eta` | 30 minutes, plus 2 for each order confirmed in the last hour, up to 30 more. |
| `order_confirm` | Places the order, once it has a name, a phone number and items. |
| `handoff_to_human` | Leaves a note for the staff in Call Logs. It doesn't transfer the call. |

Uploading a menu CSV replaces the restaurant's rows in Postgres. The agent looks the menu up on every question, so its next answer uses the new menu, with nothing to redeploy. A file with a bad row is refused whole.

## Run it

The dashboard on its own, with sample data (Node 22):

```bash
cd frontend
npm install
npm run dev
```

The server (Python 3.9 or later), from the top folder:

```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --port 8001
```

Then choose **Live server** in the dashboard's Settings.

### Server settings

| Variable | |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | Required. Create the tables with [`supabase_schema.sql`](supabase_schema.sql). The service key stays on the server. |
| `API_KEY` | **Set this before using real orders.** Without it, anyone with the server's address can read customers' names and phone numbers, and change the menu. Send it as `X-API-Key` from ElevenLabs, and enter it in the dashboard's Settings. |
| `ALLOWED_ORIGINS` | The dashboard's address. Any site can call the server until it's set. |
| `RESTAURANT_TIMEZONE` | When "today" starts, such as `America/New_York`. UTC if unset. |
| `BASE_ETA_MINUTES` | 30 if unset. |

### Dashboard settings

| Variable | |
| --- | --- |
| `VITE_API_URL` | The server's address. `http://localhost:8001` if unset. |
| `VITE_DATA_SOURCE` | `live` to open on the server's data instead of sample data. |

## Connect a real voice agent

See [docs/voice-agent.md](docs/voice-agent.md) for the ElevenLabs prompt and tools. The same tools are also an [MCP](https://modelcontextprotocol.io/) server over stdio, for hosts such as Claude Desktop:

```bash
python backend/mcp_server.py
```

## Deploy

- **Dashboard:** import the repository into [Vercel](https://vercel.com/) and set `VITE_API_URL`.
- **Server:** [`render.yaml`](render.yaml) sets it up on [Render](https://render.com/). A free service sleeps when idle and takes about a minute to wake, which is too slow for a phone call.
- **Database:** a free [Supabase](https://supabase.com/) project [pauses after about a week with little use](https://supabase.com/docs/guides/platform/free-project-pausing), and its owner has to resume it. The dashboard then says the database can't be reached.

## Test it

```bash
pip install -r backend/requirements-dev.txt && ruff check . && python -m pytest backend
cd frontend && npm run typecheck && npm run lint && npm test
npm run build && npx playwright install chromium webkit && npm run e2e
```

GitHub Actions runs all of this on every pull request. The browser tests cover a laptop, an Android phone and an iPhone.

## Not built yet

- Sending orders to a till system (Square, Clover, Shift4)
- Payment links. Every order is paid at pickup.
- Transferring a call to a person
- Transcripts and lengths for real calls. The server logs a call when it places an order or leaves a note.
- Sign-in. `API_KEY` is one shared key.
