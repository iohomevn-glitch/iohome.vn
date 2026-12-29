export interface ShippingQuoteInput {
  province: string;
  district: string;
  ward: string;
  weightGram: number;
  subtotal: number;
  hasFreeshipProduct?: boolean;
  hasFreeshipVoucher?: boolean;
  flatShippingFee: number;
  freeshipThreshold: number;
  carrierDefault?: string;
}

export interface ShippingQuoteResult {
  carrier: string;
  fee: number;
  isFreeship: boolean;
  reason: string;
  estimatedDays: string;
}

export interface CreateShipmentInput {
  orderCode: string;
  customerName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  addressDetail: string;
  weightGram: number;
  codAmount: number;
  note?: string;
}

export interface CreateShipmentResult {
  success: boolean;
  carrier: string;
  trackingCode?: string;
  fee?: number;
  message: string;
}
