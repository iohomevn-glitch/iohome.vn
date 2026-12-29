export interface DistrictItem {
  name: string;
  wards: string[];
}

export interface ProvinceItem {
  name: string;
  districts: DistrictItem[];
}

export const VIETNAM_PROVINCES: ProvinceItem[] = [
  {
    name: "TP. Hồ Chí Minh",
    districts: [
      {
        name: "Quận 1",
        wards: ["Phường Bến Nghé", "Phường Bến Thành", "Phường Đa Kao", "Phường Tân Định", "Phường Nguyễn Thái Bình", "Phường Phạm Ngũ Lão"],
      },
      {
        name: "Quận 3",
        wards: ["Phường Võ Thị Sáu", "Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 5", "Phường 9", "Phường 10", "Phường 11", "Phường 12", "Phường 13", "Phường 14"],
      },
      {
        name: "Quận 7",
        wards: ["Phường Tân Phong", "Phường Tân Phú", "Phường Tân Hưng", "Phường Tân Kiểng", "Phường Tân Quy", "Phường Phú Mỹ", "Phường Phú Thuận", "Phường Bình Thuận"],
      },
      {
        name: "Quận Bình Thạnh",
        wards: ["Phường 1", "Phường 2", "Phường 3", "Phường 11", "Phường 13", "Phường 17", "Phường 19", "Phường 22", "Phường 25", "Phường 26"],
      },
      {
        name: "Quận Gò Vấp",
        wards: ["Phường 1", "Phường 3", "Phường 5", "Phường 7", "Phường 10", "Phường 11", "Phường 14", "Phường 16", "Phường 17"],
      },
      {
        name: "Quận Tân Bình",
        wards: ["Phường 1", "Phường 2", "Phường 4", "Phường 6", "Phường 10", "Phường 12", "Phường 13", "Phường 14", "Phường 15"],
      },
      {
        name: "Quận Phú Nhuận",
        wards: ["Phường 1", "Phường 2", "Phường 4", "Phường 7", "Phường 8", "Phường 9", "Phường 10", "Phường 15"],
      },
      {
        name: "TP. Thủ Đức",
        wards: ["Phường Thảo Điền", "Phường An Phú", "Phường Hiệp Bình Chánh", "Phường Linh Trung", "Phường Linh Đông", "Phường Long Thạnh Mỹ", "Phường Tăng Nhơn Phú A", "Phường Phước Long B"],
      },
      {
        name: "Quận 10",
        wards: ["Phường 1", "Phường 4", "Phường 8", "Phường 10", "Phường 12", "Phường 14", "Phường 15"],
      },
      {
        name: "Quận 12",
        wards: ["Phường Thạnh Lộc", "Phường Tân Chánh Hiệp", "Phường Hiệp Thành", "Phường Thới An", "Phường Tân Thới Nhất", "Phường Đông Hưng Thuận"],
      },
      {
        name: "Quận Bình Tân",
        wards: ["Phường Bình Hưng Hòa", "Phường Bình Hưng Hòa A", "Phường Bình Trị Đông", "Phường Tân Tạo", "Phường An Lạc"],
      },
      {
        name: "Quận Tân Phú",
        wards: ["Phường Tân Sơn Nhì", "Phường Tây Thạnh", "Phường Sơn Kỳ", "Phường Tân Quý", "Phường Hòa Thạnh", "Phường Phú Thọ Hòa"],
      },
      {
        name: "Huyện Bình Chánh",
        wards: ["Thị trấn Tân Túc", "Xã Bình Hưng", "Xã Vĩnh Lộc A", "Xã Vĩnh Lộc B", "Xã Phong Phú", "Xã Phạm Văn Hai"],
      },
      {
        name: "Huyện Nhà Bè",
        wards: ["Thị trấn Nhà Bè", "Xã Phước Kiển", "Xã Phước Lộc", "Xã Nhơn Đức", "Xã Long Thới"],
      },
    ],
  },
  {
    name: "TP. Hà Nội",
    districts: [
      {
        name: "Quận Hoàn Kiếm",
        wards: ["Phường Hàng Bạc", "Phường Hàng Bông", "Phường Hàng Gai", "Phường Lý Thái Tổ", "Phường Tràng Tiền", "Phường Cửa Nam"],
      },
      {
        name: "Quận Ba Đình",
        wards: ["Phường Điện Biên", "Phường Đội Cấn", "Phường Giảng Võ", "Phường Kim Mã", "Phường Liễu Giai", "Phường Ngọc Khánh"],
      },
      {
        name: "Quận Cầu Giấy",
        wards: ["Phường Dịch Vọng", "Phường Dịch Vọng Hậu", "Phường Mai Dịch", "Phường Nghĩa Đô", "Phường Quan Hoa", "Phường Trung Hòa", "Phường Yên Hòa"],
      },
      {
        name: "Quận Đống Đa",
        wards: ["Phường Cát Linh", "Phường Láng Hạ", "Phường Láng Thượng", "Phường Ô Chợ Dừa", "Phường Trung Liệt", "Phường Thái Hà"],
      },
      {
        name: "Quận Thanh Xuân",
        wards: ["Phường Hạ Đình", "Phường Khương Đình", "Phường Khương Mai", "Phường Khương Trung", "Phường Nhân Chính", "Phường Thanh Xuân Trung"],
      },
      {
        name: "Quận Hoàng Mai",
        wards: ["Phường Đại Kim", "Phường Định Công", "Phường Giáp Bát", "Phường Hoàng Liệt", "Phường Mai Động", "Phường Tân Mai"],
      },
      {
        name: "Quận Nam Từ Liêm",
        wards: ["Phường Mỹ Đình 1", "Phường Mỹ Đình 2", "Phường Mễ Trì", "Phường Phú Đô", "Phường Tây Mỗ", "Phường Trung Văn"],
      },
      {
        name: "Quận Hà Đông",
        wards: ["Phường Hà Cầu", "Phường La Khê", "Phường Mộ Lao", "Phường Phú La", "Phường Quang Trung", "Phường Văn Quán"],
      },
      {
        name: "Quận Long Biên",
        wards: ["Phường Bồ Đề", "Phường Gia Thụy", "Phường Long Biên", "Phường Ngọc Lâm", "Phường Việt Hưng"],
      },
    ],
  },
  {
    name: "TP. Đà Nẵng",
    districts: [
      {
        name: "Quận Hải Châu",
        wards: ["Phường Hải Châu 1", "Phường Hải Châu 2", "Phường Hòa Thuận Đông", "Phường Thạch Thang", "Phường Phước Ninh"],
      },
      {
        name: "Quận Sơn Trà",
        wards: ["Phường An Hải Bắc", "Phường An Hải Đông", "Phường An Hải Tây", "Phường Mân Thái", "Phường Phước Mỹ"],
      },
      {
        name: "Quận Thanh Khê",
        wards: ["Phường Chính Gián", "Phường Tân Chính", "Phường Thạc Gián", "Phường Vĩnh Trung", "Phường Xuân Hà"],
      },
      {
        name: "Quận Ngũ Hành Sơn",
        wards: ["Phường Hòa Hải", "Phường Hòa Quý", "Phường Khuê Mỹ", "Phường Mỹ An"],
      },
    ],
  },
  {
    name: "Bình Dương",
    districts: [
      {
        name: "TP. Thủ Dầu Một",
        wards: ["Phường Chánh Nghĩa", "Phường Hiệp Thành", "Phường Phú Cường", "Phường Phú Hòa", "Phường Phú Lợi"],
      },
      {
        name: "TP. Dĩ An",
        wards: ["Phường An Bình", "Phường Bình An", "Phường Dĩ An", "Phường Đông Hòa", "Phường Tân Đông Hiệp"],
      },
      {
        name: "TP. Thuận An",
        wards: ["Phường An Phú", "Phường Bình Chuẩn", "Phường Bình Hòa", "Phường Lái Thiêu", "Phường Thuận Giao"],
      },
    ],
  },
  {
    name: "Đồng Nai",
    districts: [
      {
        name: "TP. Biên Hòa",
        wards: ["Phường An Bình", "Phường Bửu Long", "Phường Hố Nai", "Phường Long Bình", "Phường Tân Hiệp", "Phường Tân Phong", "Phường Trảng Dài"],
      },
      {
        name: "Huyện Long Thành",
        wards: ["Thị trấn Long Thành", "Xã An Phước", "Xã Long Đức", "Xã Tam An"],
      },
      {
        name: "Huyện Nhơn Trạch",
        wards: ["Thị trấn Hiệp Phước", "Xã Đại Phước", "Xã Long Tân", "Xã Phú Hữu"],
      },
    ],
  },
  {
    name: "TP. Cần Thơ",
    districts: [
      {
        name: "Quận Ninh Kiều",
        wards: ["Phường An Cư", "Phường An Hòa", "Phường An Khánh", "Phường Cái Khế", "Phường Hưng Lợi", "Phường Tân An", "Phường Xuân Khánh"],
      },
      {
        name: "Quận Cái Răng",
        wards: ["Phường Hưng Phú", "Phường Hưng Thạnh", "Phường Lê Bình", "Phường Thường Thạnh"],
      },
    ],
  },
  {
    name: "TP. Hải Phòng",
    districts: [
      {
        name: "Quận Ngô Quyền",
        wards: ["Phường Cầu Đất", "Phường Đằng Giang", "Phường Gia Viên", "Phường Lạc Viên", "Phường Máy Tơ"],
      },
      {
        name: "Quận Lê Chân",
        wards: ["Phường An Biên", "Phường Cát Dài", "Phường Đông Hải", "Phường Kênh Dương", "Phường Nghĩa Xá"],
      },
    ],
  },
  {
    name: "Khánh Hòa",
    districts: [
      {
        name: "TP. Nha Trang",
        wards: ["Phường Lộc Thọ", "Phường Ngọc Hiệp", "Phường Phước Hải", "Phường Phước Hòa", "Phường Tân Lập", "Phường Vĩnh Hải"],
      },
      {
        name: "TP. Cam Ranh",
        wards: ["Phường Ba Ngòi", "Phường Cam Lợi", "Phường Cam Lộc", "Phường Cam Phú"],
      },
    ],
  },
  {
    name: "Bà Rịa - Vũng Tàu",
    districts: [
      {
        name: "TP. Vũng Tàu",
        wards: ["Phường 1", "Phường 2", "Phường 3", "Phường 7", "Phường 8", "Phường Thắng Tam", "Phường Nguyễn An Ninh"],
      },
      {
        name: "TP. Bà Rịa",
        wards: ["Phường Long Hương", "Phường Long Tâm", "Phường Phước Hiệp", "Phường Phước Trung"],
      },
    ],
  },
  {
    name: "Lâm Đồng",
    districts: [
      {
        name: "TP. Đà Lạt",
        wards: ["Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 8", "Phường 9", "Phường 10"],
      },
      {
        name: "TP. Bảo Lộc",
        wards: ["Phường 1", "Phường 2", "Phường B'Lao", "Phường Lộc Phát", "Phường Lộc Sơn"],
      },
    ],
  },
  {
    name: "Long An",
    districts: [
      {
        name: "TP. Tân An",
        wards: ["Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 6"],
      },
      {
        name: "Huyện Bến Lức",
        wards: ["Thị trấn Bến Lức", "Xã An Thạnh", "Xã Mỹ Yên", "Xã Phước Lợi"],
      },
      {
        name: "Huyện Đức Hòa",
        wards: ["Thị trấn Hậu Nghĩa", "Thị trấn Đức Hòa", "Xã Đức Hòa Hạ", "Xã Mỹ Hạnh Nam"],
      },
    ],
  },
  {
    name: "Bắc Ninh",
    districts: [
      {
        name: "TP. Bắc Ninh",
        wards: ["Phường Đại Phúc", "Phường Kinh Bắc", "Phường Ninh Xá", "Phường Suối Hoa", "Phường Tiền An"],
      },
      {
        name: "TP. Từ Sơn",
        wards: ["Phường Châu Khê", "Phường Đình Bảng", "Phường Đông Ngàn", "Phường Đồng Nguyên"],
      },
    ],
  },
  {
    name: "Quảng Ninh",
    districts: [
      {
        name: "TP. Hạ Long",
        wards: ["Phường Bạch Đằng", "Phường Bãi Cháy", "Phường Cao Thắng", "Phường Hồng Gai", "Phường Hồng Hải"],
      },
      {
        name: "TP. Cẩm Phả",
        wards: ["Phường Cẩm Bình", "Phường Cẩm Đông", "Phường Cẩm Sơn", "Phường Cẩm Tây"],
      },
    ],
  },
  {
    name: "Nghệ An",
    districts: [
      {
        name: "TP. Vinh",
        wards: ["Phường Bến Thủy", "Phường Cửa Nam", "Phường Hà Huy Tập", "Phường Hưng Bình", "Phường Lê Lợi", "Phường Trường Thi"],
      },
    ],
  },
  {
    name: "Thanh Hóa",
    districts: [
      {
        name: "TP. Thanh Hóa",
        wards: ["Phường Ba Đình", "Phường Điện Biên", "Phường Đông Hương", "Phường Đông Sơn", "Phường Lam Sơn"],
      },
    ],
  },
  {
    name: "Thừa Thiên Huế",
    districts: [
      {
        name: "TP. Huế",
        wards: ["Phường An Cựu", "Phường Phú Hội", "Phường Phú Nhuận", "Phường Thuận Hòa", "Phường Vĩnh Ninh"],
      },
    ],
  },
];

export const OTHER_PROVINCE_NAMES = [
  "An Giang", "Bắc Giang", "Bắc Kạn", "Bạc Liêu", "Bến Tre", "Bình Định",
  "Bình Phước", "Bình Thuận", "Cà Mau", "Cao Bằng", "Đắk Lắk", "Đắk Nông",
  "Điện Biên", "Đồng Tháp", "Gia Lai", "Hà Giang", "Hà Nam", "Hà Tĩnh",
  "Hải Dương", "Hậu Giang", "Hòa Bình", "Hưng Yên", "Kiên Giang", "Kon Tum",
  "Lai Châu", "Lạng Sơn", "Lào Cai", "Nam Định", "Ninh Bình", "Ninh Thuận",
  "Phú Thọ", "Phú Yên", "Quảng Bình", "Quảng Nam", "Quảng Ngãi", "Quảng Trị",
  "Sóc Trăng", "Sơn La", "Tây Ninh", "Thái Bình", "Thái Nguyên", "Tiền Giang",
  "Trà Vinh", "Tuyên Quang", "Vĩnh Long", "Vĩnh Phúc", "Yên Bái",
];

export const ALL_PROVINCE_NAMES: string[] = [
  ...VIETNAM_PROVINCES.map((p) => p.name),
  ...OTHER_PROVINCE_NAMES,
];
