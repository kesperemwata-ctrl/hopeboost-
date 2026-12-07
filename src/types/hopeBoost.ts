export type SocialPlatformId =
  | 'instagram'
  | 'tiktok'
  | 'facebook'
  | 'youtube'
  | 'telegram';

export type ServiceCategoryKey =
  | 'abonnes'
  | 'followers'
  | 'likes'
  | 'vues'
  | 'commentaires'
  | 'partages'
  | 'membres'
  | 'reactions';

export type CurrencyCode = 'USD' | 'CDF';

export type OrderStatus =
  | 'en_attente_de_paiement'
  | 'paye'
  | 'en_traitement'
  | 'termine'
  | 'annule';

export type PaymentMethod = 'orange_money' | 'whatsapp_assisted';

export type PaymentChannel =
  | 'orange_money_api'
  | 'orange_money_manual'
  | 'whatsapp_assisted';

export type FulfillmentMode = 'manual' | 'provider_api';

export interface PlatformOverview {
  id: SocialPlatformId;
  name: string;
  tagline: string;
  summary: string;
  image: string;
  imageAlt: string;
  deliverables: string[];
  typicalStart: string;
  accentHex: string;
}

export interface ServicePackage {
  id: string;
  platform: SocialPlatformId;
  categoryKey: ServiceCategoryKey;
  name: string;
  description: string;
  image: string;
  unitLabel: string;
  defaultQuantity: number;
  minQty: number;
  maxQty: number;
  stepQty: number;
  pricePer1000Usd: number;
  pricePer1000Cdf: number;
  deliverySpeed: string;
  providerServiceId: string;
  active: boolean;
  sortOrder: number;
}

export interface StorePricingSettings {
  usdToCdfRate: number;
  orangeMoneyNumber: string;
  accountHolder: string;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  preferredCurrency: CurrencyCode;
  notes: string;
  blocked: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface Promotion {
  id: string;
  code: string;
  title: string;
  discountType: 'percent' | 'fixed_usd';
  discountValue: number;
  minOrderUsd: number;
  active: boolean;
  expiresAt: string;
  updatedAtIso: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  ownerUid: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  platform: SocialPlatformId;
  serviceId: string;
  serviceName: string;
  unitLabel: string;
  quantity: number;
  targetLink: string;
  currency: CurrencyCode;
  exchangeRate: number;
  totalUsd: number;
  totalCdf: number;
  promoCode: string;
  discountUsd: number;
  discountCdf: number;
  paymentMethod: PaymentMethod;
  paymentChannel: PaymentChannel;
  transactionRef: string;
  proofImageUrl: string;
  proofFileName: string;
  paymentSubmittedAt: string;
  paymentVerifiedBy: string;
  payToken: string;
  providerOrderId: string;
  fulfillmentMode: FulfillmentMode;
  status: OrderStatus;
  adminNote: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}
