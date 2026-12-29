# IOHOME.VN — Website Bán Hàng & Dịch Vụ Nhà Thông Minh Tuya

Hệ thống thương mại điện tử & vận hành dịch vụ kỹ thuật (Lắp đặt, Bảo hành điện tử UID, Phiếu thu 24h) xây dựng trên **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase (PostgreSQL, Auth, RLS) + Cloudflare R2 + VietQR + Telegram Bot API**.

---

## 1. Khởi chạy nhanh trên máy cục bộ

```bash
npm install
cp .env.example .env.local
# Điền đầy đủ thông tin Supabase, Cloudflare R2, Telegram/SMTP trong .env.local
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

---

## 2. Thiết lập Database trên Supabase

1. Tạo project mới tại [supabase.com](https://supabase.com).
2. Vào **SQL Editor** → tạo query mới → dán toàn bộ nội dung file `supabase/schema.sql` và bấm **Run**.
   - Tạo đủ **15 bảng**, view `public_settings`, trigger **cấm xóa cứng** `orders`/`receipts` (bắt buộc soft-void) và toàn bộ **RLS Policies cho 3 vai trò** (`Public`, `technician`, `admin`).
3. Tiếp tục mở **SQL Editor** → dán toàn bộ nội dung file `supabase/seed.sql` và bấm **Run**.
   - Khởi tạo sẵn 8 nhóm danh mục Smarthome chuẩn, 6 sản phẩm Tuya + 1 cặp Mua kèm Deal sốc (Công tắc Zigbee & Hub Zigbee), 2 banner, 3 voucher 1 chạm, 4 trang chính sách, 3 bài blog, đánh giá mẫu, 2 mã UID bảo hành, 1 phiếu dịch vụ, 1 phiếu thu và 1 dòng `settings`.
4. Lấy 3 khóa tại **Project Settings → API** dán vào `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(chỉ dùng trên server, không gắn `NEXT_PUBLIC_`)*

---

## 3. Tạo tài khoản `admin` & `technician`

### Cách tạo Admin đầu tiên
1. Trong Supabase Dashboard, vào **Authentication → Users → Add user → Create new user** (nhập email & mật khẩu, tích chọn **Auto Confirm User**).
2. Chạy câu lệnh sau trong **SQL Editor** để nâng quyền tài khoản vừa tạo thành `admin`:

```sql
UPDATE public.profiles
SET role = 'admin', full_name = 'Chủ Shop IOHOME', phone = '0909686899', is_active = true
WHERE id = (SELECT id FROM auth.users WHERE email = 'admin@iohome.vn');
```

### Tạo tài khoản Thợ / Kỹ thuật viên (`technician`)
- **Cách 1 (Khuyên dùng):** Đăng nhập bằng tài khoản `admin` tại `/admin/login` → vào mục **Nhân sự thợ** (`/admin/staff`) → bấm tạo mới tài khoản `technician`.
- **Cách 2 (Qua SQL):** Tạo user trong Supabase Auth như trên; trigger `on_auth_user_created` tự động tạo dòng trong `profiles` với `role = 'technician'`.

> Khi tài khoản `technician` đăng nhập `/admin`, hệ thống tự động chuyển thẳng vào giao diện mobile `/admin/tickets` và ẩn toàn bộ doanh thu, đơn hàng shop, danh sách khách chung và cài đặt hệ thống (cả ở Middleware lẫn Supabase RLS).

---

## 4. Cấu hình Cloudflare R2 & CORS

1. Vào **Cloudflare Dashboard → R2 Object Storage → Create bucket** (VD: `iohome-media`).
2. Bật **Public Access** (Custom Domain như `https://media.iohome.vn` hoặc R2.dev subdomain) và điền vào `R2_PUBLIC_URL`.
3. Tạo **API Token** (quyền *Object Read & Write* cho bucket) để lấy `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
4. Vào **Bucket → Settings → CORS Policy → Edit CORS policy** và dán cấu hình JSON sau (để trình duyệt / iPhone Safari upload ảnh trực tiếp lên R2 bằng Presigned PUT URL):

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:3000",
      "https://iohome.vn",
      "https://www.iohome.vn"
    ],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

---

## 5. Đường dẫn test nhanh sau khi chạy `seed.sql`

- **Trang chủ Storefront:** `http://localhost:3000/`
- **Danh mục & Bộ lọc thông minh:** `http://localhost:3000/san-pham`
- **Chi tiết SP có Mua kèm Deal sốc (Công tắc Zigbee + Hub):** `http://localhost:3000/san-pham/cong-tac-cam-ung-tuya-zigbee-vien-nhom`
- **Tra cứu Bảo hành UID mẫu:** `http://localhost:3000/tra-cuu?uid=IOH-2026-0001`
- **Tra cứu UID đổi mới 1-1 mẫu:** `http://localhost:3000/tra-cuu?uid=IOH-2026-0002`
- **Phiếu dịch vụ công khai (hạn 24h):** `http://localhost:3000/phieu/DV-2026-0001-demo24hpublictoken0001`
- **Phiếu thu công khai (hạn 24h + VietQR / Lưu ảnh / In PDF):** `http://localhost:3000/phieu-thu/PT-2026-0001-demo24hreceipt0001`
- **Đăng nhập Admin / Kỹ thuật viên:** `http://localhost:3000/admin/login`

---

## 6. Triển khai lên Vercel

1. Đẩy mã nguồn lên GitHub và import repo vào **Vercel**.
2. Khai báo toàn bộ biến môi trường từ `.env.example` trong **Project Settings → Environment Variables** (cập nhật `NEXT_PUBLIC_SITE_URL=https://iohome.vn`).
3. Thêm domain production vào **CORS Policy** của Cloudflare R2.
4. Bấm **Deploy**.
