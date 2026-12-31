import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  formatVnd,
  generateBusinessCode,
  getEffectivePrice,
  normalizePhone,
} from "@/lib/format";
import { calculateShippingFee } from "@/lib/shipping";
import { buildVietQrUrl } from "@/lib/vietqr";
import { buildOrderAuditEntry } from "@/lib/order-audit";
import { escapeHtml, sendTelegramNotification } from "@/lib/notifications/telegram";
import { sendOptionalAdminEmail } from "@/lib/notifications/email";

interface IncomingOrderItem {
  product_id: string;
  variant_id?: string | null;
  quantity: number;
  is_addon?: boolean;
  main_product_id?: string | null;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const customerName = String(body.customer_name || "").trim();
    const phone = normalizePhone(String(body.phone || "").trim());
    const province = String(body.province || "").trim();
    const district = String(body.district || "").trim();
    const ward = String(body.ward || "").trim();
    const addressDetail = String(body.address_detail || "").trim();
    const note = String(body.note || "").trim() || null;
    const paymentMethod = body.payment_method === "vietqr" ? "vietqr" : "cod";
    const voucherCode = String(body.voucher_code || "").trim().toUpperCase() || null;
    const rawItems: IncomingOrderItem[] = Array.isArray(body.items) ? body.items : [];

    if (!customerName || phone.length < 9) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ họ tên và số điện thoại hợp lệ." },
        { status: 400 }
      );
    }
    if (!province || !district || !ward || !addressDetail) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ địa chỉ giao hàng (Tỉnh/Huyện/Xã và số nhà)." },
        { status: 400 }
      );
    }
    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "Giỏ hàng đang trống." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

    // Tải sản phẩm, biến thể, addon và settings từ DB để tính giá phía server (tránh sửa giá từ client)
    const productIds = Array.from(new Set(rawItems.map((i) => i.product_id)));
    const [productsRes, variantsRes, addonsRes, settingsRes] = await Promise.all([
      supabase.from("products").select("*").in("id", productIds),
      supabase.from("product_variants").select("*").in("product_id", productIds),
      supabase
        .from("product_addons")
        .select("*")
        .eq("is_active", true)
        .in("addon_product_id", productIds),
      supabase.from("settings").select("*").eq("id", 1).single(),
    ]);

    const productsMap = new Map((productsRes.data || []).map((p) => [p.id, p]));
    const variantsMap = new Map((variantsRes.data || []).map((v) => [v.id, v]));
    const addonsList = addonsRes.data || [];

    const verifiedItems: {
      product_id: string;
      variant_id: string | null;
      product_name: string;
      variant_name: string | null;
      quantity: number;
      unit_price: number;
      is_addon: boolean;
      weight_gram: number;
    }[] = [];

    let subtotal = 0;
    let totalWeight = 0;
    let hasFreeshipProduct = false;

    for (const item of rawItems) {
      const qty = Math.max(1, Math.min(99, Math.round(Number(item.quantity) || 1)));
      const product = productsMap.get(item.product_id);
      if (!product || !product.is_active) {
        return NextResponse.json(
          { error: "Có sản phẩm đã ngừng kinh doanh, vui lòng kiểm tra lại giỏ hàng." },
          { status: 400 }
        );
      }
      if (product.is_freeship) hasFreeshipProduct = true;

      const variant = item.variant_id ? variantsMap.get(item.variant_id) : null;
      let unitPrice = variant
        ? Number(variant.price)
        : getEffectivePrice(Number(product.base_price), product.sale_price ? Number(product.sale_price) : null);

      let isAddon = Boolean(item.is_addon);
      if (isAddon) {
        const matchedAddon = addonsList.find(
          (a) =>
            a.addon_product_id === product.id &&
            (!item.main_product_id || a.main_product_id === item.main_product_id)
        );
        if (matchedAddon) {
          unitPrice = Number(matchedAddon.addon_price);
        } else {
          isAddon = false;
        }
      }

      const weight = variant ? Number(variant.weight_gram || 300) : Number(product.weight_gram || 300);
      subtotal += unitPrice * qty;
      totalWeight += weight * qty;

      verifiedItems.push({
        product_id: product.id,
        variant_id: variant ? variant.id : null,
        product_name: product.name,
        variant_name: variant ? variant.variant_name : null,
        quantity: qty,
        unit_price: unitPrice,
        is_addon: isAddon,
        weight_gram: weight,
      });
    }

    // Kiểm tra Voucher
    let discountAmount = 0;
    let hasFreeshipVoucher = false;
    let appliedVoucherId: string | null = null;
    let appliedVoucherUsedCount = 0;
    let appliedVoucherCode: string | null = null;

    if (voucherCode) {
      const { data: v } = await supabase
        .from("vouchers")
        .select("*")
        .eq("code", voucherCode)
        .eq("is_active", true)
        .single();

      if (v) {
        const notExpired = !v.expires_at || new Date(v.expires_at).getTime() > Date.now();
        const hasQuota = v.max_uses === null || v.used_count < v.max_uses;
        const meetsMin = subtotal >= Number(v.min_order || 0);

        if (notExpired && hasQuota && meetsMin) {
          appliedVoucherId = v.id;
          appliedVoucherUsedCount = Number(v.used_count || 0);
          appliedVoucherCode = v.code;
          if (v.discount_type === "freeship") {
            hasFreeshipVoucher = true;
          } else if (v.discount_type === "fixed") {
            discountAmount = Math.min(subtotal, Number(v.discount_value || 0));
          } else if (v.discount_type === "percent") {
            discountAmount = Math.round((subtotal * Number(v.discount_value || 0)) / 100);
          }
        }
      }
    }

    const settings = settingsRes.data;
    const shipQuote = calculateShippingFee({
      province,
      district,
      ward,
      weightGram: totalWeight,
      subtotal,
      hasFreeshipProduct,
      hasFreeshipVoucher,
      flatShippingFee: Number(settings?.flat_shipping_fee ?? 30000),
      freeshipThreshold: Number(settings?.freeship_threshold ?? 1000000),
      carrierDefault: settings?.shipping_carrier_default || "manual",
    });

    const totalAmount = Math.max(0, subtotal - discountAmount + shipQuote.fee);
    const orderCode = generateBusinessCode("DH");

    const { data: createdOrder, error: orderErr } = await supabase
      .from("orders")
      .insert({
        order_code: orderCode,
        customer_name: customerName,
        phone,
        province,
        district,
        ward,
        address_detail: addressDetail,
        note,
        payment_method: paymentMethod,
        subtotal,
        discount_amount: discountAmount,
        shipping_fee: shipQuote.fee,
        total_amount: totalAmount,
        voucher_code: appliedVoucherCode,
        shipping_carrier: settings?.shipping_carrier_default || "manual",
        status: "new",
        status_history_json: [
          buildOrderAuditEntry({
            actor: {
              userId: null,
              email: null,
              fullName: `Khách web (${customerName})`,
            },
            action: "Đặt đơn hàng mới trên web",
            from: null,
            to: "new",
            note: `${verifiedItems.length} sản phẩm • Tổng ${formatVnd(totalAmount)}`,
          }),
        ],
      })
      .select("*")
      .single();

    if (orderErr || !createdOrder) {
      return NextResponse.json(
        { error: orderErr?.message || "Không thể tạo đơn hàng." },
        { status: 500 }
      );
    }

    const itemsPayload = verifiedItems.map((i) => ({
      order_id: createdOrder.id,
      product_id: i.product_id,
      variant_id: i.variant_id,
      product_name: i.product_name,
      variant_name: i.variant_name,
      quantity: i.quantity,
      unit_price: i.unit_price,
      is_addon: i.is_addon,
    }));

    await supabase.from("order_items").insert(itemsPayload);

    // Cập nhật lượt dùng voucher và trừ kho phân loại
    if (appliedVoucherId) {
      await supabase
        .from("vouchers")
        .update({ used_count: appliedVoucherUsedCount + 1 })
        .eq("id", appliedVoucherId);
    }

    for (const item of verifiedItems) {
      if (item.variant_id) {
        const currentVar = variantsMap.get(item.variant_id);
        if (currentVar && typeof currentVar.stock === "number") {
          await supabase
            .from("product_variants")
            .update({ stock: Math.max(0, currentVar.stock - item.quantity) })
            .eq("id", item.variant_id);
        }
      }
    }

    const vietQrUrl =
      paymentMethod === "vietqr" && settings?.bank_account
        ? buildVietQrUrl({
            bankBin: settings.bank_bin || "970422",
            accountNo: settings.bank_account,
            accountName: settings.bank_owner || "IOHOME",
            amount: totalAmount,
            addInfo: orderCode,
          })
        : null;

    // Thông báo Telegram + tùy chọn Email SMTP (không chặn phản hồi khách)
    const itemsLines = verifiedItems
      .map(
        (i) =>
          `• ${escapeHtml(i.product_name)}${
            i.variant_name ? ` (${escapeHtml(i.variant_name)})` : ""
          }${i.is_addon ? " [Deal sốc]" : ""} x${i.quantity} — ${formatVnd(
            i.unit_price * i.quantity
          )}`
      )
      .join("\n");

    const tgMsg = [
      `🛒 <b>ĐƠN HÀNG MỚI ${orderCode}</b>`,
      `👤 Khách: <b>${escapeHtml(customerName)}</b> — <code>${escapeHtml(phone)}</code>`,
      `📍 Địa chỉ: ${escapeHtml(`${addressDetail}, ${ward}, ${district}, ${province}`)}`,
      `💳 Thanh toán: <b>${paymentMethod === "vietqr" ? "Chuyển khoản VietQR" : "COD khi nhận hàng"}</b>`,
      note ? `📝 Ghi chú: ${escapeHtml(note)}` : "",
      `\n<b>Sản phẩm:</b>\n${itemsLines}`,
      appliedVoucherCode ? `🎟 Voucher: ${appliedVoucherCode} (-${formatVnd(discountAmount)})` : "",
      `🚚 Phí ship: ${shipQuote.fee === 0 ? "Miễn phí" : formatVnd(shipQuote.fee)}`,
      `💰 <b>TỔNG THU: ${formatVnd(totalAmount)}</b>`,
    ]
      .filter(Boolean)
      .join("\n");

    await Promise.allSettled([
      sendTelegramNotification(tgMsg),
      sendOptionalAdminEmail({
        subject: `[IOHOME.VN] Đơn hàng mới ${orderCode} - ${formatVnd(totalAmount)}`,
        html: `<pre style="font-family:sans-serif;white-space:pre-wrap">${tgMsg.replace(
          /<[^>]+>/g,
          ""
        )}</pre>`,
      }),
    ]);

    return NextResponse.json({
      order: createdOrder,
      items: verifiedItems,
      vietqr_url: vietQrUrl,
      bank_info:
        paymentMethod === "vietqr"
          ? {
              bank_bin: settings?.bank_bin || "970422",
              bank_account: settings?.bank_account || "",
              bank_owner: settings?.bank_owner || "IOHOME",
            }
          : null,
    });
  } catch (err) {
    console.error("[POST /api/orders]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý đặt hàng." },
      { status: 500 }
    );
  }
}
