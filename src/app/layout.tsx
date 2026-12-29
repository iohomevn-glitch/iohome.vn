import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/hooks/useCart";

const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-be-vietnam",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://iohome.vn"),
  title: {
    default: "IOHOME.VN — Nhà Thông Minh Tuya, Khóa Vân Tay & Camera AI Chính Hãng",
    template: "%s | IOHOME.VN",
  },
  description:
    "Chuyên cung cấp thiết bị Nhà Thông Minh Tuya (Công tắc Wi-Fi/Zigbee, Khóa cửa vân tay, Camera AI VISION, Rèm động cơ, CB thông minh) & dịch vụ lắp đặt, bảo hành điện tử UID tận nơi.",
  keywords: [
    "nhà thông minh Tuya",
    "công tắc thông minh",
    "công tắc Zigbee",
    "khóa cửa vân tay",
    "camera AI VISION",
    "IOHOME",
    "smarthome Việt Nam",
  ],
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "IOHOME.VN",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#1d4ed8",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={beVietnam.variable}>
      <body className="font-sans min-h-screen flex flex-col">
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
