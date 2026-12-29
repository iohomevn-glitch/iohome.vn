import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import crypto from "crypto";

export const ALLOWED_UPLOAD_FOLDERS = [
  "products",
  "reviews",
  "tickets/before",
  "tickets/after",
  "banners",
  "posts",
  "categories",
  "service-requests",
] as const;

export type UploadFolder = (typeof ALLOWED_UPLOAD_FOLDERS)[number];

const ALLOWED_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/avif",
]);

function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Chưa cấu hình Cloudflare R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)."
    );
  }

  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

function extensionFromMime(mime: string, fallbackName: string): string {
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "image/heif": "heif",
    "image/avif": "avif",
  };
  if (map[mime]) return map[mime];
  const ext = fallbackName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "");
  return ext || "jpg";
}

export async function createR2PresignedUpload(params: {
  folder: UploadFolder;
  filename: string;
  contentType: string;
  fileSize?: number;
}) {
  const bucket = process.env.R2_BUCKET_NAME;
  const publicBase = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");

  if (!bucket || !publicBase) {
    throw new Error("Chưa cấu hình R2_BUCKET_NAME hoặc R2_PUBLIC_URL.");
  }

  const normalizedType = params.contentType.toLowerCase();
  if (!ALLOWED_CONTENT_TYPES.has(normalizedType)) {
    throw new Error("Chỉ hỗ trợ tải lên định dạng ảnh (JPG, PNG, WEBP, HEIC).");
  }

  if (params.fileSize && params.fileSize > 12 * 1024 * 1024) {
    throw new Error("Dung lượng mỗi ảnh tối đa 12MB.");
  }

  const now = new Date();
  const ym = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}`;
  const rand = crypto.randomBytes(6).toString("hex");
  const ext = extensionFromMime(normalizedType, params.filename);
  const key = `${params.folder}/${ym}/${Date.now()}-${rand}.${ext}`;

  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: normalizedType,
    CacheControl: "public, max-age=31536000, immutable",
  });

  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 300 });
  const publicUrl = `${publicBase}/${key}`;

  return { uploadUrl, publicUrl, key };
}
