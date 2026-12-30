import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addMonthsToDate, calculateWarrantyRemaining } from "@/lib/warranty";
import { formatDateVN, maskPhone } from "@/lib/format";
import { canonicalizeUid } from "@/lib/uid-cipher";
import {
  findWarrantyByUidFlexible,
  hashWarrantyOtp,
  resolveWarrantyProductsMap,
  safeCompareHex,
} from "@/lib/warranty-service";
import {
  getBrandMeta,
  jsonWithCors,
  optionsWithCors,
} from "@/lib/warranty-cors";
import { sendEmailDirect } from "@/lib/notifications/email";
import {
  escapeHtml,
  sendTelegramNotification,
} from "@/lib/notifications/telegram";
import type { DeviceWarranty } from "@/types/database";

export async function OPTIONS(request: Request) {
  return optionsWithCors(request);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawUid = String(body.uid || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const otp = String(body.otp || "").trim().replace(/\s+/g, "");
    const requestedBrand = String(body.brand || "").trim().toLowerCase();

    if (!rawUid || !email || !/^\d{6}$/.test(otp)) {
      return jsonWithCors(
        request,
        { error: "Vui lòng nhập đầy đủ mã UID, Email và mã OTP gồm 6 chữ số." },
        { status: 400 }
      );
    }

    const uidCanonical = canonicalizeUid(rawUid);
    const warranty = await findWarrantyByUidFlexible(uidCanonical);
    if (!warranty) {
      return jsonWithCors(
        request,
        { error: "Không tìm thấy thiết bị bảo hành tương ứng." },
        { status: 404 }
      );
    }

    if (warranty.status !== "pending") {
      return jsonWithCors(
        request,
        {
          error:
            "Thiết bị này đã được kích hoạt bảo hành trước đó. Vui lòng kiểm tra tại tab Tra cứu bảo hành.",
        },
        { status: 409 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const { data: otpRow } = await supabase
      .from("warranty_activation_otps")
      .select("*")
      .eq("uid", warranty.uid)
      .eq("email", email)
      .is("consumed_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!otpRow) {
      return jsonWithCors(
        request,
        {
          error:
            "Không tìm thấy yêu cầu OTP đang hiệu lực. Vui lòng bấm gửi lại mã OTP.",
        },
        { status: 400 }
      );
    }

    if (new Date(otpRow.expires_at).getTime() <= Date.now()) {
      return jsonWithCors(
        request,
        { error: "Mã OTP đã hết hạn (quá 10 phút). Vui lòng bấm gửi mã mới." },
        { status: 400 }
      );
    }

    if (Number(otpRow.attempts || 0) >= 5) {
      return jsonWithCors(
        request,
        {
          error:
            "Bạn đã nhập sai OTP quá 5 lần. Vui lòng bấm gửi lại mã OTP mới.",
        },
        { status: 429 }
      );
    }

    const candidateHash = hashWarrantyOtp(warranty.uid, email, otp);
    if (!safeCompareHex(candidateHash, otpRow.otp_hash)) {
      const nextAttempts = Number(otpRow.attempts || 0) + 1;
      await supabase
        .from("warranty_activation_otps")
        .update({ attempts: nextAttempts })
        .eq("id", otpRow.id);

      return jsonWithCors(
        request,
        {
          error: `Mã OTP không chính xác (còn ${Math.max(
            0,
            5 - nextAttempts
          )} lần thử).`,
        },
        { status: 400 }
      );
    }

    // OTP hợp lệ -> đánh dấu đã dùng và kích hoạt bảo hành ngay lập tức
    const now = new Date();
    const months = Math.max(1, Number(warranty.warranty_months) || 12);
    const expiresAt = addMonthsToDate(now, months);

    await supabase
      .from("warranty_activation_otps")
      .update({ consumed_at: now.toISOString() })
      .eq("id", otpRow.id);

    const brandMeta = getBrandMeta(requestedBrand || warranty.brand);
    const customerNote = `Khách hàng tự kích hoạt qua Email OTP tại ${brandMeta.name} (${email}).`;
    const mergedNote = warranty.note
      ? `${warranty.note} | ${customerNote}`
      : customerNote;

    const { data: updated, error: updateErr } = await supabase
      .from("device_warranties")
      .update({
        status: "active",
        customer_name: otpRow.customer_name,
        phone: otpRow.phone,
        email: otpRow.email,
        address: otpRow.address || warranty.address,
        activated_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
        activation_source: "customer_otp",
        otp_verified_at: now.toISOString(),
        note: mergedNote,
      })
      .eq("id", warranty.id)
      .eq("status", "pending")
      .select("*")
      .single();

    if (updateErr || !updated) {
      return jsonWithCors(
        request,
        { error: "Không thể hoàn tất kích hoạt bảo hành. Vui lòng thử lại." },
        { status: 500 }
      );
    }

    const updatedTyped = updated as DeviceWarranty;
    const metaMap = await resolveWarrantyProductsMap([updatedTyped]);
    const prodMeta = metaMap.get(updatedTyped.id);

    const lookupLink = `${brandMeta.siteUrl}/tra-cuu?uid=${encodeURIComponent(
      updatedTyped.uid
    )}`;

    Promise.allSettled([
      sendTelegramNotification(
        `🛡️ <b>KÍCH HOẠT BẢO HÀNH ĐIỆN TỬ [${escapeHtml(brandMeta.name)}]</b>\n` +
          `• UID: <code>${escapeHtml(updatedTyped.uid)}</code>\n` +
          `• Sản phẩm: ${escapeHtml(updatedTyped.product_name)} (${months} tháng)\n` +
          `• Khách hàng: <b>${escapeHtml(updatedTyped.customer_name)}</b> — ${escapeHtml(updatedTyped.phone)}\n` +
          `• Email: ${escapeHtml(email)}\n` +
          `• Hết hạn: ${formatDateVN(updatedTyped.expires_at)}`
      ),
      sendEmailDirect({
        to: email,
        subject: `[${brandMeta.name}] Kích hoạt bảo hành thành công — UID ${updatedTyped.uid}`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #d1fae5;border-radius:16px;background:#ffffff;color:#0f172a">
            <div style="font-size:18px;font-weight:800;color:#059669;margin-bottom:8px">✅ KÍCH HOẠT BẢO HÀNH ĐIỆN TỬ THÀNH CÔNG</div>
            <p style="font-size:14px;line-height:1.6">Cảm ơn anh/chị <b>${escapeHtml(updatedTyped.customer_name)}</b> đã tin dùng sản phẩm chính hãng <b>${escapeHtml(brandMeta.name)}</b>!</p>
            <table style="width:100%;border-collapse:collapse;font-size:13px;margin:16px 0">
              <tr><td style="padding:6px 0;color:#64748b">Mã UID:</td><td style="padding:6px 0;font-weight:700;color:${brandMeta.accentHex}">${escapeHtml(updatedTyped.uid)}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b">Sản phẩm:</td><td style="padding:6px 0;font-weight:700">${escapeHtml(updatedTyped.product_name)}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b">Ngày kích hoạt:</td><td style="padding:6px 0">${formatDateVN(updatedTyped.activated_at)}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b">Hạn bảo hành:</td><td style="padding:6px 0;font-weight:700;color:#059669">${formatDateVN(updatedTyped.expires_at)} (${months} tháng)</td></tr>
            </table>
            <a href="${lookupLink}" style="display:inline-block;padding:10px 18px;background:${brandMeta.accentHex};color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:13px">Tra cứu bảo hành trực tuyến</a>
          </div>
        `,
      }),
    ]).catch(() => {});

    return jsonWithCors(request, {
      ok: true,
      message: `Kích hoạt bảo hành điện tử thành công cho mã UID ${updatedTyped.uid}!`,
      warranty: {
        id: updatedTyped.id,
        uid: updatedTyped.uid,
        brand: prodMeta?.brand || updatedTyped.brand || "iohome",
        product_name: updatedTyped.product_name,
        product_description: prodMeta?.product_description || null,
        product_image_url: prodMeta?.product_image_url || null,
        product_slug: prodMeta?.product_slug || null,
        customer_name: updatedTyped.customer_name,
        phone: maskPhone(updatedTyped.phone),
        email: updatedTyped.email,
        warranty_months: updatedTyped.warranty_months,
        activated_at: updatedTyped.activated_at,
        expires_at: updatedTyped.expires_at,
        status: updatedTyped.status,
        remaining: calculateWarrantyRemaining(
          updatedTyped.expires_at,
          updatedTyped.status
        ),
      },
    });
  } catch (err) {
    console.error("[POST /api/warranty-activation/verify-otp]", err);
    return jsonWithCors(
      request,
      { error: "Lỗi xác thực mã OTP, vui lòng thử lại." },
      { status: 500 }
    );
  }
}
