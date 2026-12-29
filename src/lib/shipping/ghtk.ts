import type { CreateShipmentInput, CreateShipmentResult } from "./types";

/**
 * Adapter sẵn sàng kết nối API Giao Hàng Tiết Kiệm (GHTK).
 */
export async function createGhtkShipment(
  input: CreateShipmentInput,
  config?: { apiToken?: string | null }
): Promise<CreateShipmentResult> {
  const token = config?.apiToken || process.env.GHTK_API_TOKEN;
  const apiUrl =
    process.env.GHTK_API_URL || "https://services.giaohangtietkiem.vn";

  if (!token) {
    return {
      success: false,
      carrier: "GHTK",
      message:
        "Chưa cấu hình Token GHTK trong Cài đặt hoặc .env. Vui lòng nhập mã vận đơn thủ công hoặc bổ sung khóa API GHTK.",
    };
  }

  try {
    const res = await fetch(`${apiUrl}/services/shipment/order`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Token: token,
      },
      body: JSON.stringify({
        order: {
          id: input.orderCode,
          name: input.customerName,
          tel: input.phone,
          address: input.addressDetail,
          province: input.province,
          district: input.district,
          ward: input.ward,
          hamlet: "Khác",
          pick_money: Math.round(input.codAmount),
          note: input.note || "Thiết bị nhà thông minh IOHOME",
          value: Math.round(input.codAmount),
          transport: "road",
        },
        products: [
          {
            name: `Đơn hàng ${input.orderCode}`,
            weight: Math.max(0.2, Number((input.weightGram / 1000).toFixed(2))),
            quantity: 1,
          },
        ],
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        carrier: "GHTK",
        message: data.message || "GHTK từ chối tạo vận đơn.",
      };
    }

    return {
      success: true,
      carrier: "GHTK",
      trackingCode: data.order?.label,
      fee: data.order?.fee,
      message: "Đã đẩy đơn sang GHTK thành công.",
    };
  } catch (err) {
    return {
      success: false,
      carrier: "GHTK",
      message: err instanceof Error ? err.message : "Lỗi kết nối API GHTK.",
    };
  }
}
