# GlobalNews v3.0 — The Duality of Now and Next

A clean, Cloudflare-native overhaul of `world.news` hosted at **globalnews.antonolsson.se**.

## Architecture
- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 (Vite)
- **Backend**: Cloudflare Workers (Hono API + Workers Static Assets + Cron Triggers)
- **Database**: Cloudflare D1 (`globalnews-db`, WEUR)
- **Live News Ingestion**: Scheduled RSS wire sync across 9 regional silos (BBC, Guardian, NPR, SVT, DW, France 24, NHK) with optional Gemini 2.5 Flash enrichment when `GEMINI_API_KEY` is set.

## Core Features
- **Duality Toggle**: Filter by `All Time`, `Now`, `Next` (forecasts/plans), and `Archive`
- **Emotional Resonance**: `Joy`, `Fear`, and `Conflict` tagging & filtering
- **Regional Silos**: Global, US, Sweden, UK, Germany, France, Japan, Brazil, India + favorites
- **Reading Modes**: Editorial Grid, Swipe Deck (`←` / `→` keys), Custom Feeds builder, Global Pulse analytics
- **Citizen Tip Studio**: Public tip submission + editorial review/promotion in Admin
- **Generational Themes**: `Millennial`, `Zoomer`, and `Boomer`
- **Gated Newsroom Admin** (`/admin`): Protected by `ADMIN_PASSCODE` Worker secret

## Local Development
```bash
cp .dev.vars.example .dev.vars
npm install
npm run db:migrate:local
npm run dev
```

## Production Deployment (Cloudflare Workers)
1. Authenticate Wrangler once:
   ```bash
   npx wrangler login
   ```
2. Set production secrets:
   ```bash
   npx wrangler secret put ADMIN_PASSCODE
   # Optional — enables Gemini AI summaries & classification:
   npx wrangler secret put GEMINI_API_KEY
   ```
3. Deploy Worker + Static Assets + Custom Domain (`globalnews.antonolsson.se`):
   ```bash
   npm run deploy
   ```
4. Trigger your first live wire sync from `https://globalnews.antonolsson.se/admin` (or wait for the 2-hour Cron Trigger).
