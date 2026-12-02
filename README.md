# highfish AI — Firsty eSIM Integration

All-in-one full-stack **Firsty Connect v3** eSIM operations dashboard, public customer storefront (`/shop`), SQLite persistence layer, Telegram Bot, and Model Context Protocol (MCP) server — packaged in a single Node 22 Docker container.

## Features

- **Firsty Connect v3 Dashboard**: Provision eSIM profiles, assign packages, fetch QR / Apple & Android one-tap install links, inspect real-time data usage with consumed vs. total progress bars, manage eSIM lifecycles (`activate`, `suspend`, `reactivate`, `terminate`), and administer webhook endpoints.
- **Public Customer Storefront (Dedicated Port `8112` & `/shop`)**:
  - **Visual Drag-and-Drop Page Editor**: Reorder, show/hide, add custom promo banners, and edit every storefront section directly from the Admin Console — changes publish live immediately to Port `8112`.
  - **"Where do you travel, where do you stay?" Trip Finder & Quick Pick**: Match plans by destination/stay length or one-click trip duration tabs (*Weekend*, *1 Week*, *2 Weeks*, *1 Month*).
  - **5 Switchable Marketing Designs**: *Atlas Editorial*, *Obsidian Velocity*, *Swiss Telco Grid*, *Horizon Bento*, and *Nordic Minimal*.
  - **15 Multi-Continent Demo Tariffs**: Pre-seeded across 7 regions (*Global*, *Europe*, *North America*, *Asia-Pacific*, *Latin America*, *Middle East & Africa*, *Oceania*) with region, data-size, and sort filters.
  - **No-Payment Sandbox Demo & Stripe Checkout**: Instant free sandbox receipts out of the box, plus optional Stripe Checkout (`STRIPE_SECRET_KEY`) for paid orders.
- **SQLite Persistence & Backup**: Built on Node 22's native `node:sqlite` (zero native C++ build dependencies) with full JSON & binary `.sqlite` export/import in the Admin Console.
- **Site-Wide Password Gate**: Protects the operator dashboard and all `/api/firsty/*` and `/api/admin/*` endpoints (`SITE_PASSWORD`), while keeping `/shop`, `/shop/order/:orderToken`, and `/healthz` public.
- **Mobile-First UX & 5 Themes**: Responsive desktop sidebar + mobile bottom tab bar with 5 switchable light/dark themes.
- **Telegram Bot & MCP Server**: Manage eSIMs from authorized Telegram chats (`/api/telegram/webhook`) or connect AI tools like Cursor and Claude Desktop over Streamable HTTP (`POST /mcp`).

> **Firsty Test Network Sandbox Notice:** Free `sandbox` eSIMs (using test plan `SG050GB030DGLN`) are for integration and storefront testing only — they cannot be installed on a real phone and carry no cellular data. To provision real `travel_ota` eSIMs, add credit at [Firsty Partner Billing](https://partner-area.test.firsty.app/telco-billing/top-up).

---

## Quick Start (Docker & GHCR)

The container exposes two isolated ports — **`8111`** (Operator Dashboard, Admin Page Editor, Firsty API proxy, Telegram Bot, MCP) and **`8112`** (Dedicated Public Live Customer Storefront with zero admin routes exposed) — attaches to external network **`highfishNetwork`**, and persists SQLite data in `/app/data/highfish.sqlite`.

### 1. Create the Docker network (one-time)

```bash
docker network create highfishNetwork
```

### 2. Configure environment variables

Either add the variables in your **Portainer Stack Environment Variables** UI (no `.env` file required) or create a local `.env` file:

```bash
cp .env.example .env
# Edit .env and set FIRSTY_CLIENT_ID, FIRSTY_CLIENT_SECRET, SITE_PASSWORD, etc.
```

### 3. Run with Docker Compose

Pull and start the prebuilt multi-arch image (`ghcr.io/jbkunama1/hai.firsty_esim_mobile:latest`):

```bash
docker compose pull
docker compose up -d
```

If your GHCR package is private, either set its visibility to **Public** on GitHub or add `ghcr.io` with a GitHub PAT (`read:packages`) under **Portainer → Registries**.

The app will be available at:
- **Live End-Customer Storefront (Public, Isolated)**: `http://localhost:8112/`
- Operator Dashboard & Storefront Page Editor: `http://localhost:8111/`
- Admin Storefront Preview: `http://localhost:8111/shop`
- Healthcheck: `http://localhost:8111/healthz` and `http://localhost:8112/healthz`

---

## Local Development

Requires **Node.js 22+**.

```bash
npm install
cp .env.example .env
npm run dev
```

- Dev server runs on port `3000` (`PORT=3000` by default in dev, `PORT=8111` in Docker).
- Type-check: `npm run lint`
- Production build: `npm run build`
- Production start: `NODE_ENV=production PORT=8111 npm start`

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `FIRSTY_CLIENT_ID` | Yes | Firsty Connect v3 API client ID (server-side only). |
| `FIRSTY_CLIENT_SECRET` | Yes | Firsty Connect v3 API client secret (server-side only). |
| `SITE_PASSWORD` | Recommended | Password protecting the dashboard and `/api/firsty/*` + `/api/admin/*`. If unset, claim on first visit. |
| `PORT` | Optional | Admin & API HTTP port (`3000` in dev, `8111` in Docker). |
| `SHOP_PORT` | Optional | Dedicated public end-customer live storefront port (`8112` in Docker/production; `0` disables). |
| `SHOP_PUBLIC_URL` | Optional | Public customer-facing domain (e.g. `https://shop.example.com`) used for Stripe Checkout return URLs. |
| `SQLITE_DB_PATH` | Optional | SQLite database path (default `./data/highfish.sqlite`; Docker `/app/data/highfish.sqlite`). |
| `STRIPE_SECRET_KEY` | Optional | Enables Stripe Checkout on Port `8112` / `/shop`. Leave blank for No-Payment Sandbox Demo only. |
| `STRIPE_WEBHOOK_SECRET` | Optional | Verifies Stripe webhook signatures on `/api/stripe/webhook`. |
| `TELEGRAM_BOT_TOKEN` | Optional | Telegram Bot token from `@BotFather`. |
| `TELEGRAM_WEBHOOK_SECRET` | Optional | Secret header verifying `/api/telegram/webhook` requests. |
| `TELEGRAM_ALLOWED_CHAT_IDS` | Optional | Comma-separated numeric Telegram chat IDs allowed to execute bot commands. |
| `MCP_API_KEY` | Optional | Bearer token protecting the Streamable HTTP MCP endpoint (`POST /mcp`). |
| `APP_URL` | Optional | Public base URL for the admin server and Telegram webhook registration. |

---

## Key Endpoints

| Path | Access | Purpose |
| --- | --- | --- |
| `/` | Password-gated | Operator dashboard (Order eSIM, Inventory, Catalog, Integrations & MCP, Admin Console). |
| `/shop` | Public | Customer storefront with Trip Finder, 5 designs, and multi-continent tariff browser. |
| `/shop/order/:orderToken` | Public (unguessable token) | Customer order receipt, QR install code, and real-time usage tracker. |
| `/api/shop/*` | Public | Public storefront catalog and checkout endpoints. |
| `/api/firsty/*` | Authenticated | Server-side proxy to Firsty Connect v3 API. |
| `/api/admin/*` | Authenticated | Storefront Designer, tariff CRUD, demo catalog seeder, SQLite export/import, eSIM lifecycle, webhooks. |
| `/mcp` | `Bearer MCP_API_KEY` | Streamable HTTP Model Context Protocol server. |
| `/api/telegram/webhook` | `TELEGRAM_WEBHOOK_SECRET` | Incoming Telegram Bot webhook handler. |
| `/api/stripe/webhook` | `STRIPE_WEBHOOK_SECRET` | Stripe Checkout completion webhook handler. |
| `/healthz` | Public | Container liveness & readiness probe. |

---

## GitHub Actions & GitHub Pages

- **GHCR Multi-Arch Docker Build**: `.github/workflows/docker-publish.yml` automatically builds and pushes `linux/amd64` and `linux/arm64` images to `ghcr.io/<owner>/<repo>:latest` on every push to `main`.
- **GitHub Pages Project Site (`/docs/index.html`)**:
  1. Open your GitHub repository **Settings → Pages**.
  2. Under **Build and deployment → Source**, choose **Deploy from a branch**.
  3. Select branch **`main`** and folder **`/docs`**, then click **Save**.
