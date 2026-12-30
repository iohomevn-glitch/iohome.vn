import type {
  CreateShipmentInput,
  CreateShipmentResult,
  ShippingQuoteInput,
  ShippingQuoteResult,
} from "./types";
import { createGhnShipment } from "./ghn";
import { createGhtkShipment } from "./ghtk";
import { formatVnd } from "@/lib/format";

export type {
  CreateShipmentInput,
  CreateShipmentResult,
  ShippingQuoteInput,
  ShippingQuoteResult,
};

export function calculateShippingFee(
  input: ShippingQuoteInput
): ShippingQuoteResult {
  const carrier = (input.carrierDefault || "manual").toUpperCase();
  const isMetro =
    input.province.includes("Hồ Chí Minh") || input.province.includes("Hà Nội");
  const estimatedDays = isMetro ? "Giao nhanh 1 - 2 ngày" : "Giao toàn quốc 2 - 4 ngày";

  if (input.hasFreeshipVoucher) {
    return {
      carrier,
      fee: 0,
      isFreeship: true,
      reason: "Áp dụng mã Freeship",
      estimatedDays,
    };
  }

  if (input.hasFreeshipProduct) {
    return {
      carrier,
      fee: 0,
      isFreeship: true,
      reason: "Sản phẩm hỗ trợ Freeship",
      estimatedDays,
    };
  }

  if (
    input.freeshipThreshold > 0 &&
    input.subtotal >= input.freeshipThreshold
  ) {
    return {
      carrier,
      fee: 0,
      isFreeship: true,
      reason: `Miễn phí vận chuyển cho đơn từ ${formatVnd(
        input.freeshipThreshold
      )}`,
      estimatedDays,
    };
  }

  return {
    carrier,
    fee: Math.max(0, Number(input.flatShippingFee || 0)),
    isFreeship: false,
    reason: "Phí giao hàng tiêu chuẩn toàn quốc",
    estimatedDays,
  };
}

export async function dispatchCarrierShipment(
  carrier: "ghn" | "ghtk",
  input: CreateShipmentInput,
  config?: { apiToken?: string | null; shopId?: string | null }
): Promise<CreateShipmentResult> {
  if (carrier === "ghn") {
    return createGhnShipment(input, config);
  }
  return createGhtkShipment(input, config);
}
