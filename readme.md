# Dala — AI Market Negotiation Assistant for Farmers

> *"Dala" means home/village in coastal Kenyan slang. Because every farmer deserves a smart friend from the village who has their back at the market.*

[![Built with Gemini](https://img.shields.io/badge/Built%20with-Gemini%20Flash-4285F4?style=flat&logo=google)](https://ai.google.dev/)
[![Deployed on Cloud Run](https://img.shields.io/badge/Deployed%20on-Cloud%20Run-34A853?style=flat&logo=google-cloud)](https://cloud.google.com/run)
[![Track](https://img.shields.io/badge/Track-AI%20for%20Agriculture-orange?style=flat)]()
[![Event](https://img.shields.io/badge/Event-Build%20with%20AI%20Pwani%202026-blue?style=flat)]()

---

## The Problem

Farmers in coastal Kenya — from Kilifi to Kwale — sell their produce through brokers. The problem is brutal and simple: **farmers don't know the market price, and brokers do.** This information gap costs farmers millions of shillings every season. A farmer growing coffee in Malindi has no easy way to know whether a broker's offer of KES 270 is fair, low, or an outright steal — especially when the market price is KES 294.90 and trending downward.

Existing solutions are either too technical, too expensive, or designed for people who already have market access. Dala is built for the farmer who has a phone, speaks Swahili or Sheng, and just wants to know: *"Uniambie ukweli — niuze leo ama nisubiri?"* (Tell me the truth — do I sell today or wait?)

---

## What Dala Does

Dala is an AI-powered market negotiation assistant that sits between the farmer and the broker. It gives farmers:

- **Real-time price comparison** — see what brokers are offering versus actual market prices across 17 agricultural commodities
- **AI negotiation advice** — Gemini analyzes market trends (daily, monthly, yearly) and tells the farmer whether an offer is fair, low, or worth negotiating
- **Broker ranking** — automatically surfaces the best offer from verified Pwani-area brokers
- **Counter-offer drafting** — Dala writes a negotiation message the farmer can send directly to a broker
- **Swahili/English/Sheng communication** — farmers interact naturally in the language they're comfortable with

---

## Demo

**Live App:** `[Cloud Run URL — deploying]`

### Example interaction

> **Farmer:** *"Kahawa yangu — Coastal Agri anatoa 285, Bahari anatoa 270. Nifanye nini?"*
>
> **Dala:** *"Sawa mkubwa. Market price ya kahawa leo ni KES 294.90, lakini imeshuka 6.71% mwaka huu — trend ni mbaya. Coastal Agri wanakupa KES 285 — hiyo ni nzuri zaidi, tofauti ni KES 9.90 tu na market price. Usisubiri sana. Negotiate na Coastal Agri uwaombie KES 290, kama hawakubali, kaa na KES 285 — bora uuze sasa kuliko kesho."*

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    Dala Frontend                     │
│              React + TypeScript + Tailwind           │
│                                                      │
│  ┌─────────────────┐    ┌────────────────────────┐  │
│  │  Market Dashboard│    │   Dala Chat Interface  │  │
│  │  (17 products)   │    │  (Swahili/Sheng/EN)    │  │
│  └────────┬─────────┘    └──────────┬─────────────┘  │
└───────────┼──────────────────────────┼───────────────┘
            │                          │
            ▼                          ▼
┌───────────────────────┐   ┌──────────────────────────┐
│    marketService.ts   │   │    geminiService.ts       │
│  (local market data)  │   │  (builds context prompt) │
└───────────────────────┘   └──────────┬───────────────┘
                                        │
┌───────────────────────┐              │
│    brokerService.ts   │──────────────┘
│  (5 Pwani brokers,    │
│   17 products)        │
└───────────────────────┘
            │
            ▼
┌───────────────────────────────────────────────────────┐
│              Google Gemini 2.0 Flash API              │
│                                                       │
│  System prompt: Dala persona + negotiation rules      │
│  User context: product data + broker offers + query   │
│  Output: advice in Swahili/Sheng/English              │
└───────────────────────────────────────────────────────┘
            │
            ▼
┌───────────────────────────────────────────────────────┐
│                  Google Cloud Run                     │
│              Containerized deployment                 │
│              Auto-scaling, HTTPS                      │
└───────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Tailwind CSS |
| AI Model | Gemini 2.0 Flash (via Google AI Studio) |
| Deployment | Google Cloud Run |
| Data | Local JSON (market prices + broker offers) |
| Build Tool | Vite |
| Styling | Tailwind CSS + Lucide Icons |

---

## Market Data

Dala is seeded with real commodity price data for 17 agricultural products:

| Product | Market Price (KES) | Trend |
|---|---|---|
| Coffee | 294.90 | Falling ↓ |
| Corn | 455.00 | Stable → |
| Rice | 10.80 | Falling ↓ |
| Wheat | 608.25 | Stable → |
| Sugar | 14.11 | Stable → |
| Soybeans | 1,163.75 | Stable → |
| Cotton | 79.36 | Stable → |
| Cocoa | 3,431.00 | Rising ↑ |
| Palm Oil | 4,597.00 | Stable → |
| Rubber | 210.20 | Rising ↑ |
| Canola | 742.20 | Rising ↑ |
| Milk | 16.84 | Stable → |
| Oat | 322.75 | Stable → |
| Lumber | 582.50 | Stable → |
| Wool | 1,895.00 | Stable → |
| Orange Juice | 162.00 | Falling ↓ |
| Cheese | 1.70 | Stable → |

Each product includes day, month, and year percentage change — all fed into Gemini's context for nuanced advice.

---

## Brokers

Dala ships with 5 simulated Pwani-area brokers for demo purposes. A production version would connect to a live broker registration backend.

| Broker | Location | Verified |
|---|---|---|
| Coastal Agri Ltd | Mombasa, Likoni | ✅ |
| Pwani Buyers Co-op | Kilifi Town | ✅ |
| Mkoba Merchants | Kwale | ✅ |
| Bahari Traders | Malindi | ⚠️ Unverified |
| Savanna Trade House | Mombasa, Tudor | ⚠️ Unverified |

---

## The AI — How Dala Thinks

Dala's intelligence is powered by a carefully crafted Gemini system prompt that gives it a specific persona and decision-making framework:

```
You are Dala, an AI market negotiation assistant for farmers in coastal Kenya.
You help farmers decide whether to accept a broker's offer or negotiate for better.

You communicate in a mix of English, Swahili, and Sheng based on how the
farmer speaks to you. Keep responses short, clear, and practical.

When a farmer asks about a product:
1. Tell them if the broker offers are fair, low, or good vs. market price
2. Explain the trend in simple terms — is the price going up or down?
3. Recommend which broker to go with, or whether to wait
4. If asked, draft a counter-offer message the farmer can send directly

Signal logic:
- sell_now → price is falling, advise farmer to sell soon
- wait     → price is rising, advise patience or higher ask
- neutral  → stable, negotiate normally
```

Gemini receives a structured context block per query containing live market data, trend signals, and ranked broker offers — then responds conversationally in the farmer's language.

---

## Getting Started

### Prerequisites

- Node.js 18+
- A Google Gemini API key ([Get one free at ai.google.dev](https://ai.google.dev))
- Google Cloud SDK (for deployment)

### Local development

```bash
# Clone the repo
git clone https://github.com/YOUR_USERNAME/dala-app.git
cd dala-app

# Install dependencies
npm install

# Set your Gemini API key
cp .env.example .env
# Edit .env and add: VITE_GEMINI_API_KEY=your_key_here

# Start the dev server
npm run dev
```

App runs at `http://localhost:5173`

### Environment variables

```env
VITE_GEMINI_API_KEY=your_gemini_api_key_here
```

---

## Deployment — Google Cloud Run

```bash
# Build the container
docker build -t dala-app .

# Tag for Google Artifact Registry
docker tag dala-app gcr.io/YOUR_PROJECT_ID/dala-app

# Push
docker push gcr.io/YOUR_PROJECT_ID/dala-app

# Deploy to Cloud Run
gcloud run deploy dala-app \
  --image gcr.io/YOUR_PROJECT_ID/dala-app \
  --platform managed \
  --region africa-south1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=your_key_here
```

---

## Project Structure

```
dala-app/
├── src/
│   ├── data/
│   │   ├── marketData.json      # 17 commodity prices + trends
│   │   └── brokerData.json      # 5 Pwani brokers + offers per product
│   ├── services/
│   │   ├── marketService.ts     # Product lookup + trend helpers
│   │   ├── brokerService.ts     # Offer ranking + broker data
│   │   └── geminiService.ts     # Gemini API calls + prompt builder
│   ├── App.tsx                  # Main app shell
│   └── index.css
├── public/
├── Dockerfile
├── .env.example
└── README.md
```

---

## Roadmap

A one-day buildathon gets you the foundation. Here is where Dala goes next:

- **Live broker portal** — real brokers log in and post live offers
- **KAMIS integration** — pull live Kenyan market prices from the Kenya Agricultural Market Information System
- **WhatsApp bot** — farmers interact with Dala directly on WhatsApp via Twilio
- **Voice interface** — Swahili speech-to-text so farmers don't need to type
- **SMS fallback** — for farmers without smartphones or reliable data
- **Price alerts** — notify farmers when a watched product hits a target price

---

## Built at Build with AI Pwani 2026

This project was built during the Build with AI Pwani 2026 Buildathon — a one-day intensive sprint focused on delivering production-ready AI solutions using Google's Gemini stack to address local challenges in coastal Kenya.

**Track:** AI for Agriculture
**Challenge:** Help farmers protect their livelihoods through predictive pricing and market intelligence

---

## License

MIT — use it, fork it, build on it. If you make it better for Kenyan farmers, let us know.