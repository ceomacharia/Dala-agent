import brokerData from '../data/brokerData.json';

export interface Broker {
  id: string;
  name: string;
  location: string;
  phone: string;
  rating: number;
  verified: boolean;
}

export interface Offer {
  brokerId: string;
  brokerName: string;
  offerPrice: number;
  unit: string;
  minQuantity: number;
  validUntil: string;
}

export interface ProductOffers {
  productId: string;
  productName: string;
  marketPrice: number;
  offers: Offer[];
}

export function getAllBrokers(): Broker[] {
  return (brokerData as any).brokers || [];
}

export function getOffersForProduct(productId: string): ProductOffers | undefined {
  return (brokerData as any).offers?.find((o: any) => o.productId === productId);
}

export function rankOffers(productId: string): Offer[] {
  const productOffers = getOffersForProduct(productId);
  if (!productOffers) return [];
  
  // Rank by price (descending since it's a selling price for the farmer)
  // Higher is better for the farmer
  return [...productOffers.offers].sort((a, b) => b.offerPrice - a.offerPrice);
}
