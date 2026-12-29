import type { UploadFolder } from "./presign";

export async function uploadImageToR2(
  file: File,
  folder: UploadFolder
): Promise<string> {
  const res = await fetch("/api/upload/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      folder,
      filename: file.name,
      contentType: file.type || "image/jpeg",
      fileSize: file.size,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Không thể tạo liên kết tải ảnh lên R2.");
  }

  const putRes = await fetch(data.uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type || "image/jpeg",
    },
    body: file,
  });

  if (!putRes.ok) {
    throw new Error(
      "Tải ảnh trực tiếp lên Cloudflare R2 thất bại. Kiểm tra lại cấu hình CORS trên Bucket R2."
    );
  }

  return data.publicUrl as string;
}
