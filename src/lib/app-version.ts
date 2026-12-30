/**
 * Phiên bản phần mềm IOHOME Admin theo chuẩn YYYY.DDMM.N
 * (VD: 2026.3112.1 = ngày 31/12/2026 bản số 1; cập nhật nhiều lần trong ngày tăng .2, .3 ... .20).
 * Lưu độc lập khỏi package.json để tránh lỗi semver khi ngày 01-09 có số 0 đứng đầu.
 */
export const APP_VERSION = "2026.3112.1";
export const APP_BUILD_SHA = process.env.NEXT_PUBLIC_BUILD_SHA || "";
export const APP_VERSION_LABEL = `v${APP_VERSION}`;
