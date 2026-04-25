
import { GoogleGenerativeAI } from "@google/generative-ai";
import { MarketData, BrokerOffer } from "./marketService";
import { getProduct } from './marketService';
import { getOffersForProduct, rankOffers } from './brokerService';

// Standard model names: gemini-1.5-flash is stable and widely available.
const MODEL_NAME = "gemini-1.5-flash";

let genAIInstance: GoogleGenerativeAI | null = null;

function getAI() {
  if (!genAIInstance) {
    const apiKey = process.env.GEMINI_API_KEY || "";
    genAIInstance = new GoogleGenerativeAI(apiKey);
  }
  return genAIInstance;
}

export async function getDalaResponse(
  userMessage: string,
  marketData: MarketData,
  offers: BrokerOffer[],
  history: { role: "user" | "model"; parts: { text: string }[] }[] = []
) {
  const genAI = getAI();
  
  const systemInstruction = `
    You are Dala, an AI market negotiation assistant for farmers in coastal Kenya. 
    You help farmers decide whether to accept a broker's offer or negotiate for a better price.

    CONTEXT:
    - Product: ${marketData.product}
    - Market Price: ${marketData.marketPrice}
    - Day Change: ${marketData.dayChange} (${marketData.dayChangePercent}%)
    - Month Change: ${marketData.monthChangePercent}%
    - Year Change: ${marketData.yearChangePercent}%
    - Broker Offers: ${offers.map(o => `${o.brokerName}: ${o.price}`).join(", ")}

    YOUR TASKS:
    1. Answer the farmer's question naturally and conversationally.
    2. If the user asks for market update or advice, tell them if current broker offers are fair, explain the market trend (going up or down), and recommend which broker to go with or if they should wait.
    3. If asked, draft a short counter-offer message the farmer can send to a broker.
    4. DO NOT blindly repeat the market data on every single turn! Only mention it if relevant to the farmer's current question, or if it's the start of the conversation.

    GUIDELINES:
    - Communicate in a mix of English and Swahili/Sheng based on how the farmer speaks.
    - Keep responses short, clear, and practical.
    - Never use financial jargon. Use matatu-level language (e.g., 'presha', 'bei ya chini', 'ngoja kwanza').
    - If advising them to sell, explain why (e.g., trend is negative). If advising to wait, explain why.
    - Be friendly but firm on the farmer's behalf.
    - Treat this as a back-and-forth chat. Respond DIRECTLY to what the farmer just said.
  `;

  try {
    const model = genAI.getGenerativeModel({ 
      model: MODEL_NAME,
      systemInstruction: systemInstruction 
    });

    const chat = model.startChat({
      history: history.map(h => ({
        role: h.role === "model" ? "model" : "user",
        parts: h.parts
      })),
    });

    const result = await chat.sendMessage(userMessage);
    const response = await result.response;
    const text = response.text();

    return text || "Pole sana, nimepoteza mtandao kidogo. Hebu jaribu tena.";
  } catch (error) {
    console.error("Gemini Error:", error);
    // If it was a 404, maybe the system instruction isn't supported on this model version or model is wrong
    if (error instanceof Error && error.message.includes("404")) {
       return "Aiwa! Soko sasa hivi lina shughuli nyingi sana. Hebu jaribu tena baadaye kidogo.";
    }
    return `Aiwa! Kumetokea makosa kidogo kwa Dala. Kosa: ${error instanceof Error ? error.message : String(error)}. Jaribu tena.`;
  }
}
export async function getNegotiationAdvice(
  productId: string,
  brokerOffers: { name: string; price: number }[],
  farmerMessage: string
) {
  const product = getProduct(productId);
  if (!product) throw new Error('Product not found');

  const offersText = brokerOffers
    .map(b => `- ${b.name}: KES ${b.price}`)
    .join('\n');

  const prompt = `
Market data for ${product.name}:
- Current price: KES ${product.price}
- Today's change: ${product.changes.day.percent}%
- This month: ${product.changes.month.percent}%
- This year: ${product.changes.year.percent}%
- Trend: ${product.trend}
- Signal: ${product.signal}

Broker offers:
${offersText}

Farmer says: "${farmerMessage}"
  `;

  // pass this prompt to your existing Gemini API call
  return prompt;
}
export function buildNegotiationContext(productId: string) {
  const market = getProduct(productId);
  const brokerInfo = getOffersForProduct(productId);
  const ranked = rankOffers(productId);

  if (!market || !brokerInfo) return null;

  const offersText = ranked
    .map((o, i) => `${i + 1}. ${o.brokerName} (${o.brokerId === ranked[0].brokerId ? 'BEST' : ''}): KES ${o.offerPrice} — min qty ${o.minQuantity}`)
    .join('\n');

  return `
Product: ${market.name}
Market price today: KES ${market.price}
Trend: ${market.trend} (Day: ${market.changes.day.percent}%, Month: ${market.changes.month.percent}%, Year: ${market.changes.year.percent}%)
Signal: ${market.signal}

Broker offers (ranked best to worst):
${offersText}
  `.trim();
}

