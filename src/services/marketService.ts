import marketData from '../data/market-data.json';

export type Product = typeof marketData.products[0];

export interface MarketData {
  product: string;
  marketPrice: number;
  dayChange: number;
  dayChangePercent: number;
  monthChangePercent: number;
  yearChangePercent: number;
}

export interface BrokerOffer {
  id: string;
  brokerId?: string;
  brokerName: string;
  price: number;
}

export function getAllProducts(): Product[] {
  return marketData.products;
}

export function getProduct(id: string): Product | undefined {
  return marketData.products.find(p => p.id === id);
}

export function getMarketSummary(productId: string) {
  const p = getProduct(productId);
  if (!p) return null;
  return {
    name: p.name,
    price: p.price,
    trend: p.trend,
    signal: p.signal,
    monthChange: p.changes.month.percent,
    yearChange: p.changes.year.percent,
  };
}