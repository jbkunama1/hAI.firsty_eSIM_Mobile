<div align="center">

# 🐟 highfish AI — Firsty eSIM Integration

### 📶 eSIM · 🛒 Shop · 🤖 Telegram · 🧠 MCP — 🇩🇪 🇬🇧

[![Docker Build](https://img.shields.io/github/actions/workflow/status/jbkunama1/hAI.firsty_eSIM_Mobile/docker-publish.yml?style=for-the-badge&logo=github&label=GHCR%20Build&color=2ea44f)](https://github.com/jbkunama1/hAI.firsty_eSIM_Mobile/actions)
[![Docker](https://img.shields.io/badge/Docker-multi--arch-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://github.com/jbkunama1/hAI.firsty_eSIM_Mobile/pkgs/container/hai.firsty_esim_mobile)
[![Node](https://img.shields.io/badge/Node-22-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-⚡-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev)
[![SQLite](https://img.shields.io/badge/SQLite-node:sqlite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![Telegram](https://img.shields.io/badge/Telegram-Bot-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://core.telegram.org/bots)
[![Stripe](https://img.shields.io/badge/Stripe-Checkout-635BFF?style=for-the-badge&logo=stripe&logoColor=white)](https://stripe.com)
[![MCP](https://img.shields.io/badge/MCP-Streamable%20HTTP-FF6F00?style=for-the-badge)](https://modelcontextprotocol.io)
[![Pages](https://img.shields.io/badge/GitHub-Pages-222?style=for-the-badge&logo=githubpages&logoColor=white)](https://jbkunama1.github.io/hAI.firsty_eSIM_Mobile/)

![Admin](https://img.shields.io/badge/Admin-8111-blueviolet?style=flat-square) ![Shop](https://img.shields.io/badge/Shop-8112-ff69b4?style=flat-square) ![Health](https://img.shields.io/badge/healthz-✔-brightgreen?style=flat-square) ![Themes](https://img.shields.io/badge/Themes-5-orange?style=flat-square) ![Designs](https://img.shields.io/badge/Shop%20Designs-5-yellow?style=flat-square) ![Tariffs](https://img.shields.io/badge/Demo%20Tariffs-15-teal?style=flat-square)

**[🇩🇪 Deutsch](#-deutsch) · [🇬🇧 English](#-english)**

</div>

---

<a id="-deutsch"></a>
## 🇩🇪 Deutsch

All-in-one **Firsty Connect v3** eSIM-Dashboard, öffentlicher Kunden-Shop (`/shop`), SQLite-Persistenz, Telegram-Bot und Model-Context-Protocol-(MCP)-Server — in einem Node-22-Docker-Container.

### ✨ Features

| | Feature | Beschreibung |
| :-: | --- | --- |
| 📡 | **Firsty Connect v3 Dashboard** | eSIMs bestellen, Pakete zuweisen, QR- & Apple/Android-Installlinks, Datenverbrauch mit Fortschrittsbalken, Lifecycle (`activate`, `suspend`, `reactivate`, `terminate`), Webhooks |
| 🛒 | **Öffentlicher Shop** (`:8112` & `/shop`) | Drag-and-Drop Page-Editor, Trip Finder, Quick Pick (Weekend · 1 Woche · 2 Wochen · 1 Monat) |
| 🎨 | **5 Shop-Designs** | *Atlas Editorial*, *Obsidian Velocity*, *Swiss Telco Grid*, *Horizon Bento*, *Nordic Minimal* |
| 🌍 | **15 Demo-Tarife** | 7 Regionen: Global, Europa, Nordamerika, Asien-Pazifik, Lateinamerika, Naher Osten & Afrika, Ozeanien |
| 💳 | **Sandbox & Stripe** | Kostenlose Sandbox-Belege, optional Stripe Checkout |
| 🗄️ | **SQLite + Backup** | Natives `node:sqlite`, JSON- & `.sqlite`-Export/Import |
| 🔒 | **Passwort-Gate** | Schützt Dashboard, `/api/firsty/*`, `/api/admin/*`; `/shop`, `/healthz` bleiben öffentlich |
| 📱 | **Mobile-First** | Sidebar (Desktop) + Bottom-Tab-Bar (Mobil), 5 Light/Dark-Themes |
| 🤖 | **Telegram & MCP** | Steuerung per Telegram-Chat oder KI-Tools (Cursor, Claude Desktop) über `POST /mcp` |

> [!WARNING]
> **Firsty Test-Netz:** Sandbox-eSIMs (Testplan `SG050GB030DGLN`) sind nur für Integrationstests – nicht auf echten Handys installierbar, ohne Datenvolumen. Für echte `travel_ota`-eSIMs Guthaben bei [Firsty Partner Billing](https://partner-area.test.firsty.app/telco-billing/top-up) aufladen.

### 🚀 Quick Start (Docker & GHCR)

Zwei getrennte Ports: **`8111`** 🛠️ Operator-Dashboard, Editor, Firsty-Proxy, Telegram, MCP · **`8112`** 🛍️ öffentlicher Shop ohne Admin-Routen. Netzwerk: **`highfishNetwork`**, Daten in `/app/data/highfish.sqlite`.

```bash
# 1️⃣ Netzwerk (einmalig)
docker network create highfishNetwork

# 2️⃣ Variablen (oder in der Portainer-Stack-UI setzen)
cp .env.example .env   # FIRSTY_CLIENT_ID, FIRSTY_CLIENT_SECRET, SITE_PASSWORD ...

# 3️⃣ Starten
docker compose pull
docker compose up -d
```

> [!TIP]
> Ist das GHCR-Paket privat: Sichtbarkeit auf **Public** stellen oder in **Portainer → Registries** `ghcr.io` mit PAT (`read:packages`) hinzufügen.

| 🌐 Dienst | URL |
| --- | --- |
| 🛍️ Live-Shop (öffentlich) | `http://localhost:8112/` |
| 🛠️ Operator-Dashboard & Editor | `http://localhost:8111/` |
| 👀 Shop-Vorschau (Admin) | `http://localhost:8111/shop` |
| ❤️ Healthcheck | `http://localhost:8111/healthz` · `http://localhost:8112/healthz` |

### 💻 Lokale Entwicklung

Benötigt **Node.js 22+**.

```bash
npm install
cp .env.example .env
npm run dev
```

- 🧪 Dev-Server: Port `3000` (Docker: `8111`)
- 🔍 Typecheck: `npm run lint`
- 📦 Build: `npm run build`
- ▶️ Produktion: `NODE_ENV=production PORT=8111 npm start`

### 🔐 Umgebungsvariablen

| Variable | Pflicht | Beschreibung |
| --- | :-: | --- |
| `FIRSTY_CLIENT_ID` | 🔴 Ja | Firsty Connect v3 Client-ID (nur serverseitig) |
| `FIRSTY_CLIENT_SECRET` | 🔴 Ja | Firsty Connect v3 Client-Secret (nur serverseitig) |
| `SITE_PASSWORD` | 🟠 Empfohlen | Schützt Dashboard und Admin-APIs; ohne Wert: Claim beim ersten Besuch |
| `PORT` | 🟢 Optional | Admin-/API-Port (`3000` Dev, `8111` Docker) |
| `SHOP_PORT` | 🟢 Optional | Öffentlicher Shop-Port (`8112`; `0` = aus) |
| `SHOP_PUBLIC_URL` | 🟢 Optional | Öffentliche Domain (Stripe-Return-URLs) |
| `SQLITE_DB_PATH` | 🟢 Optional | DB-Pfad (Standard `./data/highfish.sqlite`) |
| `STRIPE_SECRET_KEY` | 🟢 Optional | Aktiviert Stripe Checkout |
| `STRIPE_WEBHOOK_SECRET` | 🟢 Optional | Signaturprüfung für `/api/stripe/webhook` |
| `TELEGRAM_BOT_TOKEN` | 🟢 Optional | Token von `@BotFather` |
| `TELEGRAM_WEBHOOK_SECRET` | 🟢 Optional | Secret-Header für `/api/telegram/webhook` |
| `TELEGRAM_ALLOWED_CHAT_IDS` | 🟢 Optional | Erlaubte Chat-IDs (kommagetrennt) |
| `MCP_API_KEY` | 🟢 Optional | Bearer-Token für `POST /mcp` |
| `APP_URL` | 🟢 Optional | Öffentliche Basis-URL (Telegram-Webhook) |

### 🔌 Endpoints

| Pfad | Zugriff | Zweck |
| --- | --- | --- |
| `/` | 🔒 Passwort | Operator-Dashboard |
| `/shop` | 🌍 Öffentlich | Shop mit Trip Finder, 5 Designs, Tarif-Browser |
| `/shop/order/:orderToken` | 🎟️ Token | Beleg, QR-Code, Live-Verbrauch |
| `/api/shop/*` | 🌍 Öffentlich | Katalog & Checkout |
| `/api/firsty/*` | 🔒 Auth | Proxy zur Firsty Connect v3 API |
| `/api/admin/*` | 🔒 Auth | Designer, Tarif-CRUD, Seeder, Export/Import, Lifecycle, Webhooks |
| `/mcp` | 🔑 Bearer `MCP_API_KEY` | Streamable-HTTP MCP-Server |
| `/api/telegram/webhook` | 🔑 `TELEGRAM_WEBHOOK_SECRET` | Telegram-Webhook |
| `/api/stripe/webhook` | 🔑 `STRIPE_WEBHOOK_SECRET` | Stripe-Webhook |
| `/healthz` | 🌍 Öffentlich | Liveness/Readiness |

### ⚙️ GitHub Actions & Pages

- 🐳 `.github/workflows/docker-publish.yml` baut `linux/amd64` + `linux/arm64` und pusht `ghcr.io/<owner>/<repo>:latest` bei jedem Push auf `main`.
- 🌐 Pages: *Settings → Pages → Deploy from a branch → `main` + `/docs` → Save.*

⬆️ [Nach oben / Back to top](#-highfish-ai--firsty-esim-integration)

---

<a id="-english"></a>
## 🇬🇧 English

All-in-one **Firsty Connect v3** eSIM operations dashboard, public customer storefront (`/shop`), SQLite persistence, Telegram bot and Model Context Protocol (MCP) server — packaged in a single Node 22 Docker container.

### ✨ Features

| | Feature | Description |
| :-: | --- | --- |
| 📡 | **Firsty Connect v3 Dashboard** | Provision eSIMs, assign packages, QR & Apple/Android one-tap install links, usage progress bars, lifecycle (`activate`, `suspend`, `reactivate`, `terminate`), webhooks |
| 🛒 | **Public Storefront** (`:8112` & `/shop`) | Drag-and-drop page editor, Trip Finder, Quick Pick (Weekend · 1 Week · 2 Weeks · 1 Month) |
| 🎨 | **5 Marketing Designs** | *Atlas Editorial*, *Obsidian Velocity*, *Swiss Telco Grid*, *Horizon Bento*, *Nordic Minimal* |
| 🌍 | **15 Demo Tariffs** | 7 regions: Global, Europe, North America, Asia-Pacific, Latin America, Middle East & Africa, Oceania |
| 💳 | **Sandbox & Stripe** | Free sandbox receipts, optional Stripe Checkout |
| 🗄️ | **SQLite + Backup** | Native `node:sqlite`, JSON & `.sqlite` export/import |
| 🔒 | **Password Gate** | Protects dashboard, `/api/firsty/*`, `/api/admin/*`; `/shop`, `/healthz` stay public |
| 📱 | **Mobile-First** | Desktop sidebar + mobile bottom tab bar, 5 light/dark themes |
| 🤖 | **Telegram & MCP** | Control via Telegram chats or AI tools (Cursor, Claude Desktop) over `POST /mcp` |

> [!WARNING]
> **Firsty Test Network:** Sandbox eSIMs (test plan `SG050GB030DGLN`) are for integration testing only — not installable on real phones, no cellular data. For real `travel_ota` eSIMs, add credit at [Firsty Partner Billing](https://partner-area.test.firsty.app/telco-billing/top-up).

### 🚀 Quick Start (Docker & GHCR)

Two isolated ports: **`8111`** 🛠️ operator dashboard, editor, Firsty proxy, Telegram, MCP · **`8112`** 🛍️ public storefront with no admin routes. Network: **`highfishNetwork`**, data in `/app/data/highfish.sqlite`.

```bash
# 1️⃣ Network (one-time)
docker network create highfishNetwork

# 2️⃣ Variables (or set them in the Portainer stack UI)
cp .env.example .env   # FIRSTY_CLIENT_ID, FIRSTY_CLIENT_SECRET, SITE_PASSWORD ...

# 3️⃣ Run
docker compose pull
docker compose up -d
```

> [!TIP]
> If the GHCR package is private, set its visibility to **Public** or add `ghcr.io` with a PAT (`read:packages`) under **Portainer → Registries**.

| 🌐 Service | URL |
| --- | --- |
| 🛍️ Live storefront (public) | `http://localhost:8112/` |
| 🛠️ Operator dashboard & editor | `http://localhost:8111/` |
| 👀 Admin storefront preview | `http://localhost:8111/shop` |
| ❤️ Healthcheck | `http://localhost:8111/healthz` · `http://localhost:8112/healthz` |

### 💻 Local Development

Requires **Node.js 22+**.

```bash
npm install
cp .env.example .env
npm run dev
```

- 🧪 Dev server: port `3000` (Docker: `8111`)
- 🔍 Type-check: `npm run lint`
- 📦 Build: `npm run build`
- ▶️ Production: `NODE_ENV=production PORT=8111 npm start`

### 🔐 Environment Variables

| Variable | Required | Description |
| --- | :-: | --- |
| `FIRSTY_CLIENT_ID` | 🔴 Yes | Firsty Connect v3 client ID (server-side only) |
| `FIRSTY_CLIENT_SECRET` | 🔴 Yes | Firsty Connect v3 client secret (server-side only) |
| `SITE_PASSWORD` | 🟠 Recommended | Protects dashboard and admin APIs; if unset, claim on first visit |
| `PORT` | 🟢 Optional | Admin & API port (`3000` dev, `8111` Docker) |
| `SHOP_PORT` | 🟢 Optional | Public storefront port (`8112`; `0` disables) |
| `SHOP_PUBLIC_URL` | 🟢 Optional | Public domain (Stripe return URLs) |
| `SQLITE_DB_PATH` | 🟢 Optional | DB path (default `./data/highfish.sqlite`) |
| `STRIPE_SECRET_KEY` | 🟢 Optional | Enables Stripe Checkout |
| `STRIPE_WEBHOOK_SECRET` | 🟢 Optional | Verifies signatures on `/api/stripe/webhook` |
| `TELEGRAM_BOT_TOKEN` | 🟢 Optional | Token from `@BotFather` |
| `TELEGRAM_WEBHOOK_SECRET` | 🟢 Optional | Secret header for `/api/telegram/webhook` |
| `TELEGRAM_ALLOWED_CHAT_IDS` | 🟢 Optional | Allowed chat IDs (comma-separated) |
| `MCP_API_KEY` | 🟢 Optional | Bearer token for `POST /mcp` |
| `APP_URL` | 🟢 Optional | Public base URL (Telegram webhook) |

### 🔌 Endpoints

| Path | Access | Purpose |
| --- | --- | --- |
| `/` | 🔒 Password | Operator dashboard |
| `/shop` | 🌍 Public | Storefront with Trip Finder, 5 designs, tariff browser |
| `/shop/order/:orderToken` | 🎟️ Token | Receipt, QR code, live usage tracker |
| `/api/shop/*` | 🌍 Public | Catalog & checkout |
| `/api/firsty/*` | 🔒 Auth | Proxy to Firsty Connect v3 API |
| `/api/admin/*` | 🔒 Auth | Designer, tariff CRUD, seeder, export/import, lifecycle, webhooks |
| `/mcp` | 🔑 Bearer `MCP_API_KEY` | Streamable HTTP MCP server |
| `/api/telegram/webhook` | 🔑 `TELEGRAM_WEBHOOK_SECRET` | Telegram webhook |
| `/api/stripe/webhook` | 🔑 `STRIPE_WEBHOOK_SECRET` | Stripe webhook |
| `/healthz` | 🌍 Public | Liveness & readiness probe |

### ⚙️ GitHub Actions & Pages

- 🐳 `.github/workflows/docker-publish.yml` builds `linux/amd64` + `linux/arm64` and pushes `ghcr.io/<owner>/<repo>:latest` on every push to `main`.
- 🌐 Pages: *Settings → Pages → Deploy from a branch → `main` + `/docs` → Save.*

⬆️ [Back to top](#-highfish-ai--firsty-esim-integration)

---

<div align="center">

Made with ❤️ & 🐟 by [jbkunama1](https://github.com/jbkunama1)

</div>
