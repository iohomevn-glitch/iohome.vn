import { NextResponse } from "next/server";
import {
  ALLOWED_UPLOAD_FOLDERS,
  createR2PresignedUpload,
  type UploadFolder,
} from "@/lib/r2/presign";
import { getCurrentUserProfile } from "@/lib/supabase/auth";

const PUBLIC_FOLDERS: UploadFolder[] = ["reviews", "service-requests"];
const TECH_FOLDERS: UploadFolder[] = ["tickets/before", "tickets/after"];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const folder = String(body.folder || "") as UploadFolder;
    const filename = String(body.filename || "image.jpg");
    const contentType = String(body.contentType || "image/jpeg");
    const fileSize = Number(body.fileSize || 0);

    if (!ALLOWED_UPLOAD_FOLDERS.includes(folder)) {
      return NextResponse.json(
        { error: "Thư mục lưu trữ không hợp lệ." },
        { status: 400 }
      );
    }

    // Kiểm tra phân quyền upload theo thư mục
    if (!PUBLIC_FOLDERS.includes(folder)) {
      const session = await getCurrentUserProfile();
      if (!session) {
        return NextResponse.json(
          { error: "Vui lòng đăng nhập để tải ảnh lên." },
          { status: 401 }
        );
      }

      if (
        session.profile.role === "technician" &&
        !TECH_FOLDERS.includes(folder)
      ) {
        return NextResponse.json(
          { error: "Kỹ thuật viên chỉ được tải ảnh hiện trường phiếu dịch vụ." },
          { status: 403 }
        );
      }
    }

    const signed = await createR2PresignedUpload({
      folder,
      filename,
      contentType,
      fileSize,
    });

    return NextResponse.json(signed);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Không thể tạo liên kết upload R2.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
