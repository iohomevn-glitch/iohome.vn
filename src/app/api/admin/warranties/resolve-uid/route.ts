import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/supabase/auth";
import { unmask12 } from "@/lib/uid-cipher";
import {
  getWarrantyCipherSettings,
  resolveCatalogBySerialSku,
} from "@/lib/warranty-service";

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const rawUid = String(body.uid || "").trim();
    if (!rawUid) {
      return NextResponse.json(
        { error: "Vui lòng nhập hoặc quét mã UID." },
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

    const decoded = unmask12(rawUid, secretKeyHex);
    if (!decoded.ok || !decoded.data) {
      return NextResponse.json(
        {
          error:
            decoded.error ||
            "Mã UID không đúng chuẩn mã hóa IOHOME (Mask12).",
        },
        { status: 400 }
      );
    }

    const catalog = await resolveCatalogBySerialSku(decoded.data.serialSku);

    return NextResponse.json({
      ok: true,
      decoded: decoded.data,
      catalog,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi giải mã UID." },
      { status: 500 }
    );
  }
}
