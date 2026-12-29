import { NextResponse } from "next/server";
import { getPublicSettings } from "@/lib/data";
import { calculateShippingFee } from "@/lib/shipping";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const settings = await getPublicSettings();

    const quote = calculateShippingFee({
      province: String(body.province || ""),
      district: String(body.district || ""),
      ward: String(body.ward || ""),
      weightGram: Number(body.weight_gram || 300),
      subtotal: Number(body.subtotal || 0),
      hasFreeshipProduct: Boolean(body.has_freeship_product),
      hasFreeshipVoucher: Boolean(body.has_freeship_voucher),
      flatShippingFee: settings.flat_shipping_fee,
      freeshipThreshold: settings.freeship_threshold,
      carrierDefault: settings.shipping_carrier_default,
    });

    return NextResponse.json(quote);
  } catch {
    return NextResponse.json(
      { error: "Không thể tính phí vận chuyển." },
      { status: 400 }
    );
  }
}
