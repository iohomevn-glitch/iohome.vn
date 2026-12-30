import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizePhone } from "@/lib/format";
import { unmask12 } from "@/lib/uid-cipher";
import {
  autoActivateDueWarranties,
  findWarrantyByUidFlexible,
  generateOtp6,
  getWarrantyCipherSettings,
  hashWarrantyOtp,
  resolveWarrantyProductsMap,
} from "@/lib/warranty-service";
import {
  getBrandMeta,
  jsonWithCors,
  optionsWithCors,
} from "@/lib/warranty-cors";
import { sendEmailDirect } from "@/lib/notifications/email";
import { escapeHtml } from "@/lib/notifications/telegram";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function OPTIONS(request: Request) {
  return optionsWithCors(request);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawUid = String(body.uid || "").trim();
    const customerName = String(body.customer_name || "").trim();
    const phone = normalizePhone(String(body.phone || "").trim());
    const email = String(body.email || "").trim().toLowerCase();
    const address = String(body.address || "").trim() || null;
    const requestedBrandRaw = String(body.brand || "").trim().toLowerCase();
    const requestedBrand =
      requestedBrandRaw === "aivision" || requestedBrandRaw === "ai-vision"
        ? "aivision"
        : requestedBrandRaw === "sefort"
        ? "sefort"
        : null;

    if (!rawUid) {
      return jsonWithCors(
        request,
        { error: "Vui lòng nhập hoặc quét mã UID trên tem thiết bị." },
        { status: 400 }
      );
    }
    if (!customerName || customerName.length < 2) {
      return jsonWithCors(
        request,
        { error: "Vui lòng nhập Họ và tên đầy đủ." },
        { status: 400 }
      );
    }
    if (!phone || phone.length < 9) {
      return jsonWithCors(
        request,
        { error: "Vui lòng nhập Số điện thoại hợp lệ." },
        { status: 400 }
      );
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      return jsonWithCors(
        request,
        { error: "Vui lòng nhập địa chỉ Email hợp lệ để nhận mã xác nhận OTP." },
        { status: 400 }
      );
    }

    // 1. Tự kích hoạt nếu thiết bị đã quá hạn 7 ngày
    await autoActivateDueWarranties(rawUid);

    // 2. Xác thực mật mã Mask12 / Unmask12; nếu là mã chưa mã hóa Mask12 do Admin chủ động nhập xuất bán thì vẫn cho kích hoạt
    const { secretKeyHex } = await getWarrantyCipherSettings();
    const decoded = secretKeyHex ? unmask12(rawUid, secretKeyHex) : null;

    let warranty = null;
    let decodedSerialForOtp: string | null = null;

    if (decoded?.ok && decoded.data) {
      decodedSerialForOtp = decoded.data.serial;
      warranty = await findWarrantyByUidFlexible(decoded.data.uidFormatted);
    } else {
      // Thử tra trực tiếp trong device_warranties (chỉ khớp nếu Admin đã chủ động nhập mã cũ/chưa Mask12 này lên hệ thống)
      const legacyMatch = await findWarrantyByUidFlexible(rawUid);
      if (legacyMatch) {
        warranty = legacyMatch;
        decodedSerialForOtp = legacyMatch.decoded_serial || null;
      } else if (!secretKeyHex) {
        return jsonWithCors(
          request,
          {
            error:
              "Hệ thống bảo hành đang bảo trì cấu hình mã hóa. Vui lòng liên hệ kỹ thuật để được hỗ trợ.",
          },
          { status: 503 }
        );
      } else {
        return jsonWithCors(
          request,
          {
            error:
              "Mã UID không hợp lệ hoặc gõ nhầm ký tự. Vui lòng quét lại mã QR trên tem sản phẩm.",
          },
          { status: 400 }
        );
      }
    }

    // 3. Kiểm tra thiết bị đã được scan xuất bán trên hệ thống chưa
    if (!warranty) {
      return jsonWithCors(
        request,
        {
          error:
            "Mã UID này chưa được ghi nhận xuất bán trên hệ thống bảo hành. Vui lòng liên hệ Zalo kỹ thuật kèm ảnh tem để được hỗ trợ ngay.",
        },
        { status: 404 }
      );
    }

    // Nếu gọi từ trang thương hiệu riêng (aivision / sefort), kiểm tra khớp brand
    if (requestedBrand && warranty.brand && warranty.brand !== requestedBrand) {
      const targetBrand = getBrandMeta(warranty.brand);
      return jsonWithCors(
        request,
        {
          error: `Mã UID này thuộc sản phẩm ${targetBrand.name}. Vui lòng kích hoạt tại ${targetBrand.siteUrl} hoặc iohome.vn/tra-cuu.`,
        },
        { status: 403 }
      );
    }

    if (warranty.status !== "pending") {
      const reason =
        warranty.status === "active"
          ? "Mã UID này đã được kích hoạt bảo hành trước đó. Anh/chị có thể kiểm tra hạn bảo hành tại tab Tra cứu bảo hành."
          : `Mã UID này hiện đang ở trạng thái "${warranty.status}", không thể kích hoạt lại.`;
      return jsonWithCors(request, { error: reason }, { status: 409 });
    }

    const supabase = createSupabaseAdminClient();

    // 4. Chống spam: giới hạn 60 giây giữa 2 lần gửi OTP cho cùng UID + Email
    const { data: recentOtp } = await supabase
      .from("warranty_activation_otps")
      .select("id, created_at")
      .eq("uid", warranty.uid)
      .eq("email", email)
      .is("consumed_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentOtp) {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(recentOtp.created_at).getTime()) / 1000
      );
      if (elapsedSec < 60) {
        return jsonWithCors(
          request,
          {
            error: `Vui lòng chờ ${60 - elapsedSec} giây trước khi gửi lại mã OTP mới.`,
          },
          { status: 429 }
        );
      }
    }

    // 5. Sinh OTP 6 chữ số & lưu bản băm SHA-256 (hiệu lực 10 phút)
    const otp = generateOtp6();
    const otpHash = hashWarrantyOtp(warranty.uid, email, otp);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { data: insertedOtp, error: insertErr } = await supabase
      .from("warranty_activation_otps")
      .insert({
        uid: warranty.uid,
        decoded_serial: decodedSerialForOtp,
        customer_name: customerName,
        phone,
        email,
        address,
        otp_hash: otpHash,
        expires_at: expiresAt,
      })
      .select("id")
      .single();

    if (insertErr || !insertedOtp) {
      return jsonWithCors(
        request,
        { error: "Không thể tạo mã xác nhận OTP. Vui lòng thử lại." },
        { status: 500 }
      );
    }

    // Xác định thương hiệu hiển thị trong Email OTP
    const brandMeta = getBrandMeta(requestedBrand || warranty.brand);
    const metaMap = await resolveWarrantyProductsMap([warranty]);
    const prodMeta = metaMap.get(warranty.id);

    // 6. Gửi Email OTP qua SMTP
    const mailRes = await sendEmailDirect({
      to: email,
      subject: `[${brandMeta.name}] Mã OTP kích hoạt bảo hành điện tử: ${otp}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;color:#0f172a">
          <div style="font-size:18px;font-weight:800;color:${brandMeta.accentHex};margin-bottom:8px">${escapeHtml(brandMeta.name)} — Bảo hành điện tử UID</div>
          <p style="font-size:14px;line-height:1.6;margin:0 0 12px">Xin chào <b>${escapeHtml(customerName)}</b>,</p>
          <p style="font-size:14px;line-height:1.6;margin:0 0 16px">
            Anh/chị đang kích hoạt bảo hành điện tử cho thiết bị <b>${escapeHtml(warranty.product_name)}</b> (Mã UID: <code style="background:#eff6ff;color:${brandMeta.accentHex};padding:2px 6px;border-radius:4px;font-weight:700">${escapeHtml(warranty.uid)}</code>).
          </p>
          <div style="text-align:center;margin:20px 0;padding:18px;background:#f8fafc;border:1px dashed #93c5fd;border-radius:12px">
            <div style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">Mã xác nhận OTP của bạn</div>
            <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:${brandMeta.accentHex}">${otp}</div>
            <div style="font-size:12px;color:#64748b;margin-top:8px">Mã có hiệu lực trong <b>10 phút</b>. Không chia sẻ mã này cho người khác.</div>
          </div>
          <p style="font-size:12px;color:#64748b;margin:16px 0 0">
            Trân trọng,<br/>Đội ngũ kỹ thuật ${escapeHtml(brandMeta.name)} — ${escapeHtml(brandMeta.tagline)}
          </p>
        </div>
      `,
    });

    if (!mailRes.ok) {
      await supabase
        .from("warranty_activation_otps")
        .update({ consumed_at: new Date().toISOString() })
        .eq("id", insertedOtp.id);

      return jsonWithCors(
        request,
        {
          error: mailRes.configured
            ? `Không gửi được email OTP (${mailRes.error}). Vui lòng kiểm tra lại địa chỉ email hoặc liên hệ kỹ thuật.`
            : "Hệ thống gửi Email OTP chưa được cấu hình SMTP. Vui lòng báo Admin cấu hình SMTP tại /admin/settings.",
        },
        { status: 503 }
      );
    }

    return jsonWithCors(request, {
      ok: true,
      uid: warranty.uid,
      brand: prodMeta?.brand || warranty.brand || "iohome",
      product_name: warranty.product_name,
      product_description: prodMeta?.product_description || null,
      product_image_url: prodMeta?.product_image_url || null,
      warranty_months: warranty.warranty_months,
      expires_in_seconds: 600,
      message: `Đã gửi mã OTP 6 chữ số tới email ${email}. Vui lòng kiểm tra hộp thư (kể cả mục Spam/Quảng cáo).`,
    });
  } catch (err) {
    console.error("[POST /api/warranty-activation/request-otp]", err);
    return jsonWithCors(
      request,
      { error: "Lỗi gửi mã OTP, vui lòng thử lại." },
      { status: 500 }
    );
  }
}
