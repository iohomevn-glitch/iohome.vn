import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const productId = String(body.product_id || "").trim();
    const customerName = String(body.customer_name || "").trim();
    const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 5)));
    const comment = String(body.comment || "").trim();
    const images: string[] = Array.isArray(body.images)
      ? body.images.filter((u: unknown) => typeof u === "string").slice(0, 5)
      : [];

    if (!productId || !customerName || !comment) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên và nội dung đánh giá." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const { error } = await supabase.from("reviews").insert({
      product_id: productId,
      customer_name: customerName,
      rating,
      comment,
      images_json: images,
      is_approved: false,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      message:
        "Cảm ơn bạn đã đánh giá! Đánh giá sẽ hiển thị ngay sau khi IOHOME kiểm duyệt.",
    });
  } catch {
    return NextResponse.json(
      { error: "Không thể gửi đánh giá lúc này." },
      { status: 500 }
    );
  }
}
