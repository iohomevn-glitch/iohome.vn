export const CONNECTION_TYPES = [
  "Wi-Fi",
  "Zigbee",
  "Bluetooth",
  "Matter",
  "Thread",
  "Apple HomeKit",
  "Xiaomi Mi Home",
  "RF 433 / Hồng ngoại IR",
  "LAN / PoE",
  "Khác",
] as const;

export type ConnectionType = (typeof CONNECTION_TYPES)[number] | (string & {});

export interface ConnectionOptionMeta {
  value: (typeof CONNECTION_TYPES)[number];
  adminLabel: string;
  autoHubRule: "always" | "never" | "bluetooth_internet" | "optional";
  adminHint: string;
}

export const CONNECTION_OPTIONS: ConnectionOptionMeta[] = [
  {
    value: "Wi-Fi",
    adminLabel: "Wi-Fi (Không cần Hub)",
    autoHubRule: "never",
    adminHint: "Tự động áp dụng: Dùng trực tiếp Wi-Fi 2.4GHz, không cần Hub.",
  },
  {
    value: "Zigbee",
    adminLabel: "Zigbee (Bắt buộc có Hub)",
    autoHubRule: "always",
    adminHint: "Tự động áp dụng: Bắt buộc phải có Hub Zigbee để hoạt động.",
  },
  {
    value: "Bluetooth",
    adminLabel: "Bluetooth / BLE Mesh (Chỉ cần Hub khi đi Internet)",
    autoHubRule: "bluetooth_internet",
    adminHint:
      "Tự động áp dụng: Dùng gần trực tiếp — Chỉ cần Hub Bluetooth khi điều khiển từ xa qua Internet.",
  },
  {
    value: "Matter",
    adminLabel: "Matter (Apple Home / Google / Alexa / Tuya)",
    autoHubRule: "optional",
    adminHint:
      "Chuẩn chung Matter kết nối đa hệ sinh thái (tích chọn bên cạnh nếu thiết bị dùng Matter over Thread/Bridge cần Hub).",
  },
  {
    value: "Thread",
    adminLabel: "Thread / Matter over Thread (Cần Border Router)",
    autoHubRule: "always",
    adminHint:
      "Tự động áp dụng: Cần Thread Border Router (Apple TV, HomePod, Hub Thread...).",
  },
  {
    value: "Apple HomeKit",
    adminLabel: "Apple HomeKit (Hệ sinh thái Apple Home)",
    autoHubRule: "optional",
    adminHint:
      "Hỗ trợ Apple Home / Siri (tích chọn nếu phiên bản này cần Hub trung tâm HomeKit/Aqara).",
  },
  {
    value: "Xiaomi Mi Home",
    adminLabel: "Xiaomi Mi Home (Hệ sinh thái Xiaomi / Aqara)",
    autoHubRule: "optional",
    adminHint:
      "Dùng trên ứng dụng Mi Home (tích chọn nếu là bản Zigbee/BLE cần Gateway Xiaomi).",
  },
  {
    value: "RF 433 / Hồng ngoại IR",
    adminLabel: "RF 433MHz / Hồng ngoại IR",
    autoHubRule: "optional",
    adminHint:
      "Dùng sóng RF/IR cho cửa cuốn, quạt, TV, máy lạnh (tích chọn nếu cần bộ phát RF/IR trung tâm để ĐK qua app).",
  },
  {
    value: "LAN / PoE",
    adminLabel: "LAN / PoE (Cắm dây mạng trực tiếp)",
    autoHubRule: "never",
    adminHint:
      "Tự động áp dụng: Kết nối trực tiếp qua cáp mạng LAN / PoE (Hub trung tâm, Camera PoE, Switch).",
  },
  {
    value: "Khác",
    adminLabel: "Khác (Không kết nối mạng / Chuẩn riêng)",
    autoHubRule: "optional",
    adminHint: "Tùy chọn có cần Hub trung tâm hay không.",
  },
];

export interface ConnectionBadgeInfo {
  shortLabel: string;
  detailLabel: string;
  detailHint: string;
  tone: "wifi" | "zigbee" | "bluetooth" | "matter" | "apple" | "xiaomi" | "neutral";
}

export function resolveRequiresHub(
  connectionType: ConnectionType,
  manualRequiresHub = false
): boolean {
  if (connectionType === "Zigbee" || connectionType === "Thread") return true;
  if (
    connectionType === "Wi-Fi" ||
    connectionType === "Bluetooth" ||
    connectionType === "LAN / PoE"
  ) {
    return false;
  }
  return manualRequiresHub;
}

export function getConnectionBadgeInfo(
  connectionType: ConnectionType,
  requiresHub: boolean
): ConnectionBadgeInfo {
  switch (connectionType) {
    case "Zigbee":
      return {
        shortLabel: "Zigbee • Cần Hub",
        detailLabel: "Zigbee 3.0 — Bắt buộc có Hub Zigbee",
        detailHint:
          "Thiết bị dùng sóng Zigbee siêu ổn định, phản hồi tức thì; bắt buộc có Bộ điều khiển trung tâm (Hub Zigbee) để kết nối.",
        tone: "zigbee",
      };
    case "Wi-Fi":
      return {
        shortLabel: "Wi-Fi (Không cần Hub)",
        detailLabel: "Dùng trực tiếp Wi-Fi — Không cần Hub",
        detailHint:
          "Kết nối thẳng vào Wi-Fi 2.4GHz sẵn có trong nhà, điều khiển từ xa qua Internet không cần mua thêm bộ trung tâm.",
        tone: "wifi",
      };
    case "Bluetooth":
      return {
        shortLabel: "Bluetooth (Hub khi đi xa)",
        detailLabel: "Bluetooth — Chỉ cần Hub khi kết nối đi Internet",
        detailHint:
          "Điều khiển trực tiếp với điện thoại khi ở gần. Chỉ cần lắp thêm Hub Bluetooth / Multi-mode khi muốn điều khiển từ xa qua Internet.",
        tone: "bluetooth",
      };
    case "Matter":
      return {
        shortLabel: requiresHub ? "Matter • Cần Hub" : "Chuẩn Matter",
        detailLabel: requiresHub
          ? "Chuẩn Matter — Cần Hub / Border Router"
          : "Chuẩn Matter — Kết nối đa hệ sinh thái",
        detailHint:
          "Tương thích linh hoạt với Apple Home, Google Home, Amazon Alexa và hệ sinh thái Tuya / Smart Life.",
        tone: "matter",
      };
    case "Thread":
      return {
        shortLabel: "Thread • Cần Hub",
        detailLabel: "Thread — Cần Thread Border Router",
        detailHint:
          "Mạng lưới Thread tiết kiệm pin, độ trễ cực thấp; cần Apple TV 4K, HomePod Mini hoặc Hub hỗ trợ Thread.",
        tone: "matter",
      };
    case "Apple HomeKit":
      return {
        shortLabel: requiresHub ? "Apple HomeKit • Cần Hub" : "Apple HomeKit",
        detailLabel: requiresHub
          ? "Apple HomeKit — Cần Hub tương thích"
          : "Apple HomeKit — Hỗ trợ trực tiếp Apple Home & Siri",
        detailHint:
          "Điều khiển trực tiếp bằng ứng dụng Nhà (Home) trên iPhone, iPad, Apple Watch và giọng nói Siri.",
        tone: "apple",
      };
    case "Xiaomi Mi Home":
      return {
        shortLabel: requiresHub ? "Xiaomi • Cần Hub" : "Xiaomi Mi Home",
        detailLabel: requiresHub
          ? "Xiaomi Mi Home — Cần Gateway Xiaomi"
          : "Xiaomi Mi Home — Dùng trực tiếp app Mi Home",
        detailHint:
          "Hoạt động mượt mà trong hệ sinh thái nhà thông minh Xiaomi / Aqara trên ứng dụng Mi Home.",
        tone: "xiaomi",
      };
    case "LAN / PoE":
      return {
        shortLabel: "Cắm dây LAN / PoE",
        detailLabel: "Kết nối mạng LAN / PoE ổn định 24/7",
        detailHint:
          "Kết nối dây mạng trực tiếp cho độ ổn định tối đa, không phụ thuộc sóng Wi-Fi.",
        tone: "wifi",
      };
    case "RF 433 / Hồng ngoại IR":
      return {
        shortLabel: "RF 433 / Hồng ngoại IR",
        detailLabel: requiresHub
          ? "RF 433 / IR — Cần bộ trung tâm RF/IR để ĐK qua app"
          : "Điều khiển sóng RF 433MHz / Hồng ngoại IR",
        detailHint:
          "Phù hợp điều khiển cửa cuốn, quạt, TV, điều hòa hoặc nút bấm không dây.",
        tone: "neutral",
      };
    default:
      return {
        shortLabel: requiresHub ? `${connectionType} • Cần Hub` : connectionType || "Smarthome",
        detailLabel: requiresHub
          ? `${connectionType || "Thiết bị"} — Cần Hub trung tâm`
          : `Chuẩn kết nối: ${connectionType || "Khác"}`,
        detailHint: "Liên hệ kỹ thuật IOHOME để được tư vấn tương thích chi tiết.",
        tone: "neutral",
      };
  }
}
