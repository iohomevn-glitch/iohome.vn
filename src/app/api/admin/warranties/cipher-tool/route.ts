import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { mask12, unmask12 } from "@/lib/uid-cipher";
import { getWarrantyCipherSettings } from "@/lib/warranty-service";

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền sử dụng công cụ mã hóa UID." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const action = body.action === "mask" ? "mask" : "unmask";
    const input = String(body.input || "").trim();

    if (!input) {
      return NextResponse.json(
        { error: "Vui lòng nhập chuỗi cần xử lý." },
        { status: 400 }
      );
    }

    const { secretKeyHex } = await getWarrantyCipherSettings();
    if (!secretKeyHex) {
      return NextResponse.json(
        {
          error:
            "Chưa cấu hình Secret Key UID (32 ký tự Hex) trong /admin/settings.",
        },
        { status: 400 }
      );
    }

    if (action === "mask") {
      const res = mask12(input, secretKeyHex, true);
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        action: "mask",
        codeRaw: res.code?.replace(/-/g, ""),
        codeFormatted: res.codeFormatted,
      });
    }

    const res = unmask12(input, secretKeyHex);
    if (!res.ok || !res.data) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      action: "unmask",
      data: res.data,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi giải mã / mã hóa." },
      { status: 500 }
    );
  }
}
