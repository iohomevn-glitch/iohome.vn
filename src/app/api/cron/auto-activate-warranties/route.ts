import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { autoActivateDueWarranties } from "@/lib/warranty-service";

async function isAuthorized(request: Request): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization") || "";
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  const admin = await requireAdmin();
  return Boolean(admin);
}

export async function GET(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await autoActivateDueWarranties();
  return NextResponse.json({ ok: true, ...result });
}

export async function POST(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await autoActivateDueWarranties();
  return NextResponse.json({
    ok: true,
    ...result,
    message:
      result.activatedCount > 0
        ? `Đã tự động kích hoạt bảo hành cho ${result.activatedCount} thiết bị quá hạn 7 ngày.`
        : "Không có thiết bị nào quá hạn chờ kích hoạt tại thời điểm hiện tại.",
  });
}
