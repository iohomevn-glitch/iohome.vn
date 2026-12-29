import type { CreateShipmentInput, CreateShipmentResult } from "./types";

/**
 * Adapter sẵn sàng kết nối API Giao Hàng Nhanh (GHN).
 * Khi cấu hình GHN_API_TOKEN & GHN_SHOP_ID trong .env hoặc bảng settings,
 * hàm này sẽ gửi yêu cầu tạo vận đơn trực tiếp lên GHN.
 */
export async function createGhnShipment(
  input: CreateShipmentInput,
  config?: { apiToken?: string | null; shopId?: string | null }
): Promise<CreateShipmentResult> {
  const token = config?.apiToken || process.env.GHN_API_TOKEN;
  const shopId = config?.shopId || process.env.GHN_SHOP_ID;
  const apiUrl =
    process.env.GHN_API_URL || "https://online-gateway.ghn.vn/shiip/public-api";

  if (!token || !shopId) {
    return {
      success: false,
      carrier: "GHN",
      message:
        "Chưa cấu hình Token / Shop ID của GHN trong Cài đặt hoặc .env. Vui lòng nhập mã vận đơn thủ công hoặc bổ sung khóa API GHN.",
    };
  }

  try {
    const res = await fetch(`${apiUrl}/v2/shipping-order/create`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Token: token,
        ShopId: shopId,
      },
      body: JSON.stringify({
        payment_type_id: input.codAmount > 0 ? 2 : 1,
        note: input.note || "Cho xem hàng, không thử điện",
        required_note: "CHOXEMHANGKHONGTHU",
        to_name: input.customerName,
        to_phone: input.phone,
        to_address: `${input.addressDetail}, ${input.ward}, ${input.district}, ${input.province}`,
        cod_amount: Math.round(input.codAmount),
        weight: Math.max(200, Math.round(input.weightGram)),
        length: 20,
        width: 15,
        height: 10,
        service_type_id: 2,
        client_order_code: input.orderCode,
      }),
    });

    const data = await res.json();
    if (!res.ok || data.code !== 200) {
      return {
        success: false,
        carrier: "GHN",
        message: data.message || "GHN từ chối tạo vận đơn. Kiểm tra lại cấu hình địa chỉ/mã quận.",
      };
    }

    return {
      success: true,
      carrier: "GHN",
      trackingCode: data.data?.order_code,
      fee: data.data?.total_fee,
      message: "Đã đẩy đơn sang GHN thành công.",
    };
  } catch (err) {
    return {
      success: false,
      carrier: "GHN",
      message: err instanceof Error ? err.message : "Lỗi kết nối API GHN.",
    };
  }
}
