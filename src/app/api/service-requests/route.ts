import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateBusinessCode, normalizePhone } from "@/lib/format";
import { escapeHtml, sendTelegramNotification } from "@/lib/notifications/telegram";
import { sendOptionalAdminEmail } from "@/lib/notifications/email";

const TYPE_LABEL: Record<string, string> = {
  install: "Lắp đặt Smarthome",
  warranty: "Bảo hành thiết bị",
  repair: "Sửa chữa / Bảo dưỡng",
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const type = ["install", "warranty", "repair"].includes(body.type)
      ? body.type
      : "warranty";
    const customerName = String(body.customer_name || "").trim();
    const phone = normalizePhone(String(body.phone || "").trim());
    const address = String(body.address || "").trim() || null;
    const uidInput = String(body.uid || "").trim().toUpperCase();
    const issueDescription = String(body.issue_description || "").trim();
    const images: string[] = Array.isArray(body.images)
      ? body.images.filter((u: unknown) => typeof u === "string").slice(0, 6)
      : [];

    if (!customerName || phone.length < 9 || !issueDescription) {
      return NextResponse.json(
        { error: "Vui lòng điền họ tên, số điện thoại và mô tả yêu cầu." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const ticketCode = generateBusinessCode("DV");
    const uidsJson = uidInput ? [uidInput] : [];

    const { data, error } = await supabase
      .from("service_tickets")
      .insert({
        ticket_code: ticketCode,
        type,
        uids_json: uidsJson,
        customer_name: customerName,
        phone,
        address,
        issue_description: issueDescription,
        before_images_json: images,
        status: "new",
      })
      .select("id, ticket_code, type, created_at")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Không thể gửi yêu cầu dịch vụ." },
        { status: 500 }
      );
    }

    const tgMsg = [
      `🛠 <b>YÊU CẦU DỊCH VỤ MỚI ${ticketCode}</b>`,
      `📌 Loại: <b>${TYPE_LABEL[type] || type}</b>`,
      `👤 Khách: <b>${escapeHtml(customerName)}</b> — <code>${escapeHtml(phone)}</code>`,
      address ? `📍 Địa chỉ: ${escapeHtml(address)}` : "",
      uidInput ? `🏷 Mã UID: <code>${escapeHtml(uidInput)}</code>` : "",
      `📝 Nội dung: ${escapeHtml(issueDescription)}`,
      images.length > 0 ? `📷 Ảnh đính kèm: ${images.length} ảnh` : "",
    ]
      .filter(Boolean)
      .join("\n");

    await Promise.allSettled([
      sendTelegramNotification(tgMsg),
      sendOptionalAdminEmail({
        subject: `[IOHOME.VN] Yêu cầu ${TYPE_LABEL[type]} ${ticketCode}`,
        html: `<pre style="font-family:sans-serif;white-space:pre-wrap">${tgMsg.replace(
          /<[^>]+>/g,
          ""
        )}</pre>`,
      }),
    ]);

    return NextResponse.json({
      ticket: data,
      message: "Đã tiếp nhận yêu cầu thành công! Kỹ thuật IOHOME sẽ liên hệ sớm nhất.",
    });
  } catch (err) {
    console.error("[POST /api/service-requests]", err);
    return NextResponse.json(
      { error: "Lỗi hệ thống khi gửi yêu cầu." },
      { status: 500 }
    );
  }
}
