<div align="center">

# 🐟 highfish AI — Firsty eSIM Integration

### 📶 eSIM-Dashboard · 🛒 Kunden-Shop · 🤖 Telegram-Bot · 🧠 MCP-Server — alles in *einem* Container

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

![Ports](https://img.shields.io/badge/Admin-8111-blueviolet?style=flat-square) ![Shop](https://img.shields.io/badge/Shop-8112-ff69b4?style=flat-square) ![Health](https://img.shields.io/badge/healthz-✔-brightgreen?style=flat-square) ![Themes](https://img.shields.io/badge/Themes-5-orange?style=flat-square) ![Designs](https://img.shields.io/badge/Shop%20Designs-5-yellow?style=flat-square) ![Tariffs](https://img.shields.io/badge/Demo%20Tarife-15-teal?style=flat-square)

</div>

---

## 🧭 Inhalt

[✨ Features](#-features) · [🚀 Quick Start](#-quick-start-docker--ghcr) · [💻 Entwicklung](#-lokale-entwicklung) · [🔐 Variablen](#-umgebungsvariablen) · [🔌 Endpoints](#-endpoints) · [⚙️ CI & Pages](#️-github-actions--pages)

---

## ✨ Features

| | Feature | Beschreibung |
| :-: | --- | --- |
| 📡 | **Firsty Connect v3 Dashboard** | eSIMs bestellen, Pakete zuweisen, QR- & Apple/Android-Installlinks, Datenverbrauch mit Fortschrittsbalken, Lifecycle (`activate`, `suspend`, `reactivate`, `terminate`), Webhooks |
| 🛒 | **Öffentlicher Shop** (`:8112` & `/shop`) | Drag-and-Drop Page-Editor, Trip Finder, Quick Pick (Weekend · 1 Woche · 2 Wochen · 1 Monat) |
| 🎨 | **5 Shop-Designs** | *Atlas Editorial*, *Obsidian Velocity*, *Swiss Telco Grid*, *Horizon Bento*, *Nordic Minimal* |
| 🌍 | **15 Demo-Tarife** | 7 Regionen: Global, Europa, Nordamerika, Asien-Pazifik, Lateinamerika, Naher Osten & Afrika, Ozeanien |
| 💳 | **Sandbox & Stripe** | Kostenlose Sandbox-Belege, optional Stripe Checkout (`STRIPE_SECRET_KEY`) |
| 🗄️ | **SQLite + Backup** | Natives `node:sqlite`, JSON- & `.sqlite`-Export/Import in der Admin-Konsole |
| 🔒 | **Passwort-Gate** | Schützt Dashboard, `/api/firsty/*`, `/api/admin/*`; `/shop`, `/healthz` bleiben öffentlich |
| 📱 | **Mobile-First** | Sidebar (Desktop) + Bottom-Tab-Bar (Mobil), 5 Light/Dark-Themes |
| 🤖 | **Telegram & MCP** | Steuerung per Telegram-Chat oder KI-Tools (Cursor, Claude Desktop) über `POST /mcp` |

> [!WARNING]
> **Firsty Test-Netz:** Sandbox-eSIMs (Testplan `SG050GB030DGLN`) sind nur für Integrationstests – nicht auf echten Handys installierbar, ohne Datenvolumen. Für echte `travel_ota`-eSIMs Guthaben bei [Firsty Partner Billing](https://partner-area.test.firsty.app/telco-billing/top-up) aufladen.

---

## 🚀 Quick Start (Docker & GHCR)

Zwei getrennte Ports: **`8111`** 🛠️ Operator-Dashboard, Editor, Firsty-Proxy, Telegram, MCP · **`8112`** 🛍️ öffentlicher Shop ohne Admin-Routen. Netzwerk: **`highfishNetwork`**, Daten in `/app/data/highfish.sqlite`.

### 1️⃣ Netzwerk anlegen (einmalig)

```bash
docker network create highfishNetwork
```

### 2️⃣ Variablen setzen

In der **Portainer-Stack-UI** (ohne `.env`) oder lokal:

```bash
cp .env.example .env
# FIRSTY_CLIENT_ID, FIRSTY_CLIENT_SECRET, SITE_PASSWORD usw. eintragen
```

### 3️⃣ Starten

```bash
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

---

## 💻 Lokale Entwicklung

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

---

## 🔐 Umgebungsvariablen

| Variable | Pflicht | Beschreibung |
| --- | :-: | --- |
| `FIRSTY_CLIENT_ID` | 🔴 Ja | Firsty Connect v3 Client-ID (nur serverseitig) |
| `FIRSTY_CLIENT_SECRET` | 🔴 Ja | Firsty Connect v3 Client-Secret (nur serverseitig) |
| `SITE_PASSWORD` | 🟠 Empfohlen | Schützt Dashboard, `/api/firsty/*`, `/api/admin/*`; ohne Wert: Claim beim ersten Besuch |
| `PORT` | 🟢 Optional | Admin-/API-Port (`3000` Dev, `8111` Docker) |
| `SHOP_PORT` | 🟢 Optional | Öffentlicher Shop-Port (`8112`; `0` = aus) |
| `SHOP_PUBLIC_URL` | 🟢 Optional | Öffentliche Domain, z. B. `https://shop.example.com` (Stripe-Return-URLs) |
| `SQLITE_DB_PATH` | 🟢 Optional | DB-Pfad (Standard `./data/highfish.sqlite`) |
| `STRIPE_SECRET_KEY` | 🟢 Optional | Aktiviert Stripe Checkout |
| `STRIPE_WEBHOOK_SECRET` | 🟢 Optional | Signaturprüfung für `/api/stripe/webhook` |
| `TELEGRAM_BOT_TOKEN` | 🟢 Optional | Token von `@BotFather` |
| `TELEGRAM_WEBHOOK_SECRET` | 🟢 Optional | Secret-Header für `/api/telegram/webhook` |
| `TELEGRAM_ALLOWED_CHAT_IDS` | 🟢 Optional | Erlaubte Chat-IDs (kommagetrennt) |
| `MCP_API_KEY` | 🟢 Optional | Bearer-Token für `POST /mcp` |
| `APP_URL` | 🟢 Optional | Öffentliche Basis-URL (Telegram-Webhook) |

---

## 🔌 Endpoints

| Pfad | Zugriff | Zweck |
| --- | --- | --- |
| `/` | 🔒 Passwort | Operator-Dashboard (Order, Inventory, Catalog, Integrations & MCP, Admin) |
| `/shop` | 🌍 Öffentlich | Shop mit Trip Finder, 5 Designs, Tarif-Browser |
| `/shop/order/:orderToken` | 🎟️ Token | Beleg, QR-Code, Live-Verbrauch |
| `/api/shop/*` | 🌍 Öffentlich | Katalog & Checkout |
| `/api/firsty/*` | 🔒 Auth | Proxy zur Firsty Connect v3 API |
| `/api/admin/*` | 🔒 Auth | Designer, Tarif-CRUD, Seeder, SQLite-Export/Import, Lifecycle, Webhooks |
| `/mcp` | 🔑 Bearer `MCP_API_KEY` | Streamable-HTTP MCP-Server |
| `/api/telegram/webhook` | 🔑 `TELEGRAM_WEBHOOK_SECRET` | Telegram-Webhook |
| `/api/stripe/webhook` | 🔑 `STRIPE_WEBHOOK_SECRET` | Stripe-Webhook |
| `/healthz` | 🌍 Öffentlich | Liveness/Readiness |

---

## ⚙️ GitHub Actions & Pages

- 🐳 **GHCR Multi-Arch Build:** `.github/workflows/docker-publish.yml` baut `linux/amd64` + `linux/arm64` und pusht `ghcr.io/<owner>/<repo>:latest` bei jedem Push auf `main`.
- 🌐 **GitHub Pages (`/docs/index.html`):** *Settings → Pages → Deploy from a branch → `main` + `/docs` → Save.*

<div align="center">

Made with ❤️ & 🐟 by [jbkunama1](https://github.com/jbkunama1)

</div>
