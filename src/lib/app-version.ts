/**
 * Phiên bản phần mềm IOHOME Admin.
 * Nguồn gốc duy nhất từ trường "version" trong package.json (nạp qua next.config.ts),
 * kèm mã commit ngắn từ Vercel (VERCEL_GIT_COMMIT_SHA) để đối chiếu bản deploy mới nhất.
 */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "1.1.0";
export const APP_BUILD_SHA = process.env.NEXT_PUBLIC_BUILD_SHA || "";
export const APP_VERSION_LABEL = APP_BUILD_SHA
  ? `v${APP_VERSION} (${APP_BUILD_SHA})`
  : `v${APP_VERSION}`;
