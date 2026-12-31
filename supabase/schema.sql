-- ============================================================================
-- IOHOME.VN - SUPABASE POSTGRESQL SCHEMA (15 BẢNG + RLS 3 VAI TRÒ + SOFT-VOID)
-- Chạy toàn bộ file này trong Supabase SQL Editor
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. PROFILES (Gắn với auth.users - Phân quyền admin / technician)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'technician' CHECK (role IN ('admin', 'technician')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Helper functions cho RLS (SECURITY DEFINER để tránh đệ quy RLS)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_technician()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'technician' AND is_active = true
  );
$$;

-- Tự động tạo profile khi tạo user mới trong Supabase Auth (mặc định technician)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, role, is_active)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email, ''),
    NEW.raw_user_meta_data ->> 'phone',
    CASE
      WHEN (NEW.raw_user_meta_data ->> 'role') = 'admin' THEN 'admin'
      ELSE 'technician'
    END,
    true
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. CATEGORIES (Cây danh mục đa cấp)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  icon_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  show_on_home BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_categories_parent ON public.categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_categories_sort ON public.categories(sort_order);

-- ----------------------------------------------------------------------------
-- 3. PRODUCTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  brand TEXT NOT NULL DEFAULT 'Tuya',
  connection_type TEXT NOT NULL DEFAULT 'Wi-Fi' CHECK (char_length(trim(connection_type)) > 0),
  requires_hub BOOLEAN NOT NULL DEFAULT false,
  base_price NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (base_price >= 0),
  sale_price NUMERIC(12,0) CHECK (sale_price IS NULL OR sale_price >= 0),
  weight_gram INTEGER NOT NULL DEFAULT 300 CHECK (weight_gram >= 0),
  warranty_months INTEGER NOT NULL DEFAULT 12 CHECK (warranty_months >= 0),
  description TEXT,
  specs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  box_contents TEXT,
  install_notes TEXT,
  youtube_url TEXT,
  images_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  solution_tags TEXT[] NOT NULL DEFAULT '{}',
  is_flash_sale BOOLEAN NOT NULL DEFAULT false,
  is_bestseller BOOLEAN NOT NULL DEFAULT false,
  is_new BOOLEAN NOT NULL DEFAULT false,
  is_freeship BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_brand ON public.products(brand);
CREATE INDEX IF NOT EXISTS idx_products_solution_tags ON public.products USING GIN (solution_tags);
CREATE INDEX IF NOT EXISTS idx_products_active_flags ON public.products(is_active, is_flash_sale, is_bestseller, is_new);

-- ----------------------------------------------------------------------------
-- 4. PRODUCT_VARIANTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_name TEXT NOT NULL,
  sku TEXT,
  price NUMERIC(12,0) NOT NULL CHECK (price >= 0),
  original_price NUMERIC(12,0) CHECK (original_price IS NULL OR original_price >= 0),
  weight_gram INTEGER NOT NULL DEFAULT 300 CHECK (weight_gram >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  image_url TEXT
);
CREATE INDEX IF NOT EXISTS idx_variants_product ON public.product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_variants_stock ON public.product_variants(stock);

-- ----------------------------------------------------------------------------
-- 5. PRODUCT_ADDONS (Mua kèm Deal sốc / Combo)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  main_product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  addon_product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  addon_price NUMERIC(12,0) NOT NULL CHECK (addon_price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (main_product_id, addon_product_id),
  CHECK (main_product_id <> addon_product_id)
);
CREATE INDEX IF NOT EXISTS idx_addons_main ON public.product_addons(main_product_id);

-- ----------------------------------------------------------------------------
-- 6. REVIEWS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  images_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_approved BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON public.reviews(product_id, is_approved);

-- ----------------------------------------------------------------------------
-- 7. ORDERS (Cấm xóa cứng - chỉ soft-void)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  province TEXT NOT NULL,
  district TEXT NOT NULL,
  ward TEXT NOT NULL,
  address_detail TEXT NOT NULL,
  note TEXT,
  payment_method TEXT NOT NULL DEFAULT 'cod' CHECK (payment_method IN ('cod', 'vietqr')),
  subtotal NUMERIC(12,0) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12,0) NOT NULL DEFAULT 0,
  shipping_fee NUMERIC(12,0) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,0) NOT NULL DEFAULT 0,
  voucher_code TEXT,
  shipping_carrier TEXT,
  tracking_code TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'shipping', 'delivered', 'completed', 'cancelled', 'void')),
  status_history_json JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(status_history_json) = 'array'),
  void_at TIMESTAMPTZ,
  void_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON public.orders(phone);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON public.orders(created_at DESC);

-- ----------------------------------------------------------------------------
-- 8. ORDER_ITEMS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  variant_name TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,0) NOT NULL CHECK (unit_price >= 0),
  is_addon BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

-- ----------------------------------------------------------------------------
-- 9. BANNERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  image_url TEXT NOT NULL,
  link_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- ----------------------------------------------------------------------------
-- 10. POSTS (Blog hướng dẫn & Trang chính sách)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL DEFAULT 'blog' CHECK (type IN ('blog', 'policy')),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  thumbnail_url TEXT,
  excerpt TEXT,
  content TEXT NOT NULL DEFAULT '',
  related_product_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_posts_type ON public.posts(type, is_published);

-- ----------------------------------------------------------------------------
-- 11. VOUCHERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed', 'freeship')),
  discount_value NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  min_order NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (min_order >= 0),
  max_uses INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  show_on_product BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- ----------------------------------------------------------------------------
-- 12. DEVICE_WARRANTIES (Bảo hành UID + Đổi mới 1-1 Swap UID)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.device_warranties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uid TEXT NOT NULL UNIQUE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  product_description TEXT,
  product_image_url TEXT,
  brand TEXT NOT NULL DEFAULT 'iohome' CHECK (brand IN ('iohome', 'aivision', 'sefort')),
  serial_sku TEXT,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT,
  warranty_months INTEGER NOT NULL DEFAULT 12 CHECK (warranty_months > 0),
  sold_at TIMESTAMPTZ,
  auto_activate_at TIMESTAMPTZ,
  activated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  decoded_serial TEXT,
  activation_source TEXT NOT NULL DEFAULT 'staff' CHECK (activation_source IN ('staff', 'customer_otp', 'auto_7d', 'install_ticket', 'swap')),
  otp_verified_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'expired', 'swapped', 'void')),
  replaced_by_uid TEXT,
  replaced_from_uid TEXT,
  cost_price NUMERIC(12,0) CHECK (cost_price IS NULL OR cost_price >= 0),
  hardware_mainboard TEXT,
  hardware_lens TEXT,
  hardware_shell_material TEXT,
  hardware_note TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_warranties_phone ON public.device_warranties(phone);
CREATE INDEX IF NOT EXISTS idx_warranties_uid ON public.device_warranties(uid);
CREATE INDEX IF NOT EXISTS idx_warranties_pending_auto_activate ON public.device_warranties(auto_activate_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_warranties_order ON public.device_warranties(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_warranties_brand ON public.device_warranties(brand);
CREATE INDEX IF NOT EXISTS idx_warranties_serial_sku ON public.device_warranties(serial_sku) WHERE serial_sku IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.uid_sku_catalog (
  serial_sku TEXT PRIMARY KEY,
  product_name TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  warranty_months INTEGER NOT NULL DEFAULT 12 CHECK (warranty_months > 0),
  brand TEXT NOT NULL DEFAULT 'iohome' CHECK (brand IN ('iohome', 'aivision', 'sefort')),
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  default_mainboard TEXT,
  default_lens TEXT,
  default_shell_material TEXT,
  hardware_batches_json JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(hardware_batches_json) = 'array'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_uid_sku_catalog_brand ON public.uid_sku_catalog(brand);
CREATE INDEX IF NOT EXISTS idx_uid_sku_catalog_product ON public.uid_sku_catalog(product_id) WHERE product_id IS NOT NULL;
ALTER TABLE public.uid_sku_catalog ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.warranty_activation_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uid TEXT NOT NULL,
  decoded_serial TEXT,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  address TEXT,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_warranty_otps_uid_email ON public.warranty_activation_otps(uid, email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_warranty_otps_active ON public.warranty_activation_otps(expires_at) WHERE consumed_at IS NULL;
ALTER TABLE public.warranty_activation_otps ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 13. SERVICE_TICKETS (Phiếu Lắp đặt / Bảo hành / Sửa chữa + Link 24h)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.service_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code TEXT NOT NULL UNIQUE,
  public_token TEXT NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', ''),
  link_expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  type TEXT NOT NULL DEFAULT 'warranty' CHECK (type IN ('install', 'warranty', 'repair')),
  uids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT,
  issue_description TEXT,
  resolution_note TEXT,
  internal_note TEXT,
  technician_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  technician_name TEXT,
  technician_phone TEXT,
  scheduled_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  fee_amount NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'waiting_parts', 'completed', 'cancelled')),
  before_images_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  after_images_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tickets_tech ON public.service_tickets(technician_id);
CREATE INDEX IF NOT EXISTS idx_tickets_phone ON public.service_tickets(phone);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON public.service_tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_uids_gin ON public.service_tickets USING GIN (uids_json);

-- ----------------------------------------------------------------------------
-- 14. RECEIPTS (Phiếu thu - Cấm xóa cứng, chỉ soft-void + Link 24h)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_code TEXT NOT NULL UNIQUE,
  public_token TEXT NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', ''),
  link_expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  order_id UUID REFERENCES public.orders(id) ON DELETE RESTRICT,
  ticket_id UUID REFERENCES public.service_tickets(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount NUMERIC(12,0) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'vietqr' CHECK (payment_method IN ('cash', 'vietqr')),
  account_type TEXT NOT NULL DEFAULT 'personal' CHECK (account_type IN ('personal', 'company')),
  buyer_company_name TEXT,
  buyer_tax_code TEXT,
  buyer_invoice_email TEXT,
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'cash_reported', 'paid', 'void')),
  paid_at TIMESTAMPTZ,
  void_at TIMESTAMPTZ,
  void_note TEXT,
  note TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_receipts_order ON public.receipts(order_id);
CREATE INDEX IF NOT EXISTS idx_receipts_ticket ON public.receipts(ticket_id);
CREATE INDEX IF NOT EXISTS idx_receipts_status ON public.receipts(status);
CREATE INDEX IF NOT EXISTS idx_receipts_account_type ON public.receipts(account_type);

-- ----------------------------------------------------------------------------
-- 15. SETTINGS (Cài đặt chung - Singleton id = 1)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  hotline TEXT NOT NULL DEFAULT '0909 000 888',
  zalo_url TEXT NOT NULL DEFAULT 'https://zalo.me/0909000888',
  address TEXT NOT NULL DEFAULT 'TP. Hồ Chí Minh',
  flat_shipping_fee NUMERIC(12,0) NOT NULL DEFAULT 30000,
  freeship_threshold NUMERIC(12,0) NOT NULL DEFAULT 1000000,
  flash_sale_end_at TIMESTAMPTZ,
  bank_bin TEXT NOT NULL DEFAULT '970422',
  bank_account TEXT NOT NULL DEFAULT '0909000888',
  bank_owner TEXT NOT NULL DEFAULT 'CONG TY TNHH IOHOME',
  company_legal_name TEXT NOT NULL DEFAULT '',
  company_tax_code TEXT NOT NULL DEFAULT '',
  company_bank_bin TEXT NOT NULL DEFAULT '970422',
  company_bank_account TEXT NOT NULL DEFAULT '',
  company_bank_owner TEXT NOT NULL DEFAULT '',
  telegram_bot_token TEXT,
  telegram_chat_id TEXT,
  shipping_carrier_default TEXT NOT NULL DEFAULT 'manual',
  shipping_api_token TEXT,
  shipping_shop_id TEXT,
  uid_secret_key_hex TEXT DEFAULT '9f4c2b8e17a0d634f5e91b2c8a47d0e3',
  uid_auto_activate_days INTEGER NOT NULL DEFAULT 7 CHECK (uid_auto_activate_days BETWEEN 1 AND 90),
  smtp_host TEXT,
  smtp_port INTEGER DEFAULT 465,
  smtp_user TEXT,
  smtp_pass TEXT,
  smtp_from TEXT,
  cors_allowed_origins TEXT DEFAULT 'https://iohome.vn, https://www.iohome.vn, https://iohome-vn.vercel.app, https://aivision.io.vn, https://www.aivision.io.vn, https://sefort.io.vn, https://www.sefort.io.vn',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Public View chỉ lộ các trường cấu hình công khai (ẩn toàn bộ API token)
CREATE OR REPLACE VIEW public.public_settings AS
SELECT
  id,
  hotline,
  zalo_url,
  address,
  flat_shipping_fee,
  freeship_threshold,
  flash_sale_end_at,
  bank_bin,
  bank_account,
  bank_owner,
  shipping_carrier_default,
  updated_at,
  company_legal_name,
  company_tax_code,
  company_bank_bin,
  company_bank_account,
  company_bank_owner
FROM public.settings;

GRANT SELECT ON public.public_settings TO anon, authenticated;

-- ============================================================================
-- TRIGGERS BẢO VỆ AN TOÀN TÀI CHÍNH & PHÂN QUYỀN CHẶT
-- ============================================================================

-- 1. Cấm tuyệt đối xóa cứng (DELETE) trên orders và receipts
CREATE OR REPLACE FUNCTION public.prevent_hard_delete_financial()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Không được phép xóa cứng dữ liệu tài chính (%). Hãy sử dụng soft-void (status = void, void_at, void_note).', TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_delete_orders ON public.orders;
CREATE TRIGGER trg_prevent_delete_orders
  BEFORE DELETE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete_financial();

DROP TRIGGER IF EXISTS trg_prevent_delete_receipts ON public.receipts;
CREATE TRIGGER trg_prevent_delete_receipts
  BEFORE DELETE ON public.receipts
  FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete_financial();

-- 2. Ràng buộc Thợ cập nhật phiếu thu: chỉ được bật VietQR hoặc báo đã thu tiền mặt (unpaid -> cash_reported)
CREATE OR REPLACE FUNCTION public.guard_technician_receipt_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF public.is_active_technician() THEN
    IF OLD.status IN ('paid', 'void') THEN
      RAISE EXCEPTION 'Kỹ thuật viên không được chỉnh sửa phiếu thu đã thanh toán hoặc đã hủy.';
    END IF;
    IF NEW.status NOT IN ('unpaid', 'cash_reported') THEN
      RAISE EXCEPTION 'Kỹ thuật viên chỉ được báo đã thu tiền mặt (cash_reported), không được tự xác nhận paid hoặc void.';
    END IF;
    IF NEW.total_amount <> OLD.total_amount
       OR NEW.items_json <> OLD.items_json
       OR NEW.void_at IS DISTINCT FROM OLD.void_at
       OR NEW.void_note IS DISTINCT FROM OLD.void_note
       OR NEW.paid_at IS DISTINCT FROM OLD.paid_at THEN
      RAISE EXCEPTION 'Kỹ thuật viên không được chỉnh sửa số tiền hoặc thông tin tài chính của phiếu thu.';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_tech_receipt_update ON public.receipts;
CREATE TRIGGER trg_guard_tech_receipt_update
  BEFORE UPDATE ON public.receipts
  FOR EACH ROW EXECUTE FUNCTION public.guard_technician_receipt_update();

-- 3. Ràng buộc Thợ không tự đổi phân công kỹ thuật viên của phiếu dịch vụ
CREATE OR REPLACE FUNCTION public.guard_technician_ticket_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF public.is_active_technician() THEN
    IF NEW.technician_id IS DISTINCT FROM OLD.technician_id THEN
      RAISE EXCEPTION 'Kỹ thuật viên không được tự chuyển phân công phiếu.';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_tech_ticket_update ON public.service_tickets;
CREATE TRIGGER trg_guard_tech_ticket_update
  BEFORE UPDATE ON public.service_tickets
  FOR EACH ROW EXECUTE FUNCTION public.guard_technician_ticket_update();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) CHO TOÀN BỘ 15 BẢNG
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_warranties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- 1. profiles
DROP POLICY IF EXISTS "profiles_select_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_self_or_admin" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "profiles_admin_all" ON public.profiles;
CREATE POLICY "profiles_admin_all" ON public.profiles
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 2. categories
DROP POLICY IF EXISTS "categories_public_read" ON public.categories;
CREATE POLICY "categories_public_read" ON public.categories
  FOR SELECT USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "categories_admin_write" ON public.categories;
CREATE POLICY "categories_admin_write" ON public.categories
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 3. products
DROP POLICY IF EXISTS "products_public_read" ON public.products;
CREATE POLICY "products_public_read" ON public.products
  FOR SELECT USING (is_active = true OR public.is_admin() OR public.is_active_technician());

DROP POLICY IF EXISTS "products_admin_write" ON public.products;
CREATE POLICY "products_admin_write" ON public.products
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 4. product_variants
DROP POLICY IF EXISTS "variants_public_read" ON public.product_variants;
CREATE POLICY "variants_public_read" ON public.product_variants
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.is_active = true)
  );

DROP POLICY IF EXISTS "variants_admin_write" ON public.product_variants;
CREATE POLICY "variants_admin_write" ON public.product_variants
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 5. product_addons
DROP POLICY IF EXISTS "addons_public_read" ON public.product_addons;
CREATE POLICY "addons_public_read" ON public.product_addons
  FOR SELECT USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "addons_admin_write" ON public.product_addons;
CREATE POLICY "addons_admin_write" ON public.product_addons
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 6. reviews
DROP POLICY IF EXISTS "reviews_public_read_approved" ON public.reviews;
CREATE POLICY "reviews_public_read_approved" ON public.reviews
  FOR SELECT USING (is_approved = true OR public.is_admin());

DROP POLICY IF EXISTS "reviews_public_insert" ON public.reviews;
CREATE POLICY "reviews_public_insert" ON public.reviews
  FOR INSERT WITH CHECK (is_approved = false);

DROP POLICY IF EXISTS "reviews_admin_write" ON public.reviews;
CREATE POLICY "reviews_admin_write" ON public.reviews
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 7. orders (Chỉ Admin xem/sửa; không policy DELETE; khách tạo/tra cứu qua API server)
DROP POLICY IF EXISTS "orders_admin_select" ON public.orders;
CREATE POLICY "orders_admin_select" ON public.orders
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "orders_admin_insert" ON public.orders;
CREATE POLICY "orders_admin_insert" ON public.orders
  FOR INSERT WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "orders_admin_update" ON public.orders;
CREATE POLICY "orders_admin_update" ON public.orders
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 8. order_items (Chỉ Admin)
DROP POLICY IF EXISTS "order_items_admin_select" ON public.order_items;
CREATE POLICY "order_items_admin_select" ON public.order_items
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "order_items_admin_insert" ON public.order_items;
CREATE POLICY "order_items_admin_insert" ON public.order_items
  FOR INSERT WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "order_items_admin_update" ON public.order_items;
CREATE POLICY "order_items_admin_update" ON public.order_items
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 9. banners
DROP POLICY IF EXISTS "banners_public_read" ON public.banners;
CREATE POLICY "banners_public_read" ON public.banners
  FOR SELECT USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "banners_admin_write" ON public.banners;
CREATE POLICY "banners_admin_write" ON public.banners
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 10. posts
DROP POLICY IF EXISTS "posts_public_read" ON public.posts;
CREATE POLICY "posts_public_read" ON public.posts
  FOR SELECT USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "posts_admin_write" ON public.posts;
CREATE POLICY "posts_admin_write" ON public.posts
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 11. vouchers
DROP POLICY IF EXISTS "vouchers_public_read" ON public.vouchers;
CREATE POLICY "vouchers_public_read" ON public.vouchers
  FOR SELECT USING (
    public.is_admin()
    OR (is_active = true AND (expires_at IS NULL OR expires_at > now()))
  );

DROP POLICY IF EXISTS "vouchers_admin_write" ON public.vouchers;
CREATE POLICY "vouchers_admin_write" ON public.vouchers
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 12. device_warranties (Admin full; Thợ chỉ được đọc & kích hoạt mới, không sửa ngày hết hạn/xóa)
DROP POLICY IF EXISTS "warranties_admin_all" ON public.device_warranties;
CREATE POLICY "warranties_admin_all" ON public.device_warranties
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "warranties_tech_select" ON public.device_warranties;
CREATE POLICY "warranties_tech_select" ON public.device_warranties
  FOR SELECT USING (public.is_active_technician());

DROP POLICY IF EXISTS "warranties_tech_insert" ON public.device_warranties;
CREATE POLICY "warranties_tech_insert" ON public.device_warranties
  FOR INSERT WITH CHECK (public.is_active_technician() AND status = 'active');

-- 13. service_tickets (Admin full; Thợ chỉ thấy & cập nhật phiếu phân công cho mình)
DROP POLICY IF EXISTS "tickets_admin_all" ON public.service_tickets;
CREATE POLICY "tickets_admin_all" ON public.service_tickets
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "tickets_tech_select_own" ON public.service_tickets;
CREATE POLICY "tickets_tech_select_own" ON public.service_tickets
  FOR SELECT USING (public.is_active_technician() AND technician_id = auth.uid());

DROP POLICY IF EXISTS "tickets_tech_update_own" ON public.service_tickets;
CREATE POLICY "tickets_tech_update_own" ON public.service_tickets
  FOR UPDATE
  USING (public.is_active_technician() AND technician_id = auth.uid())
  WITH CHECK (public.is_active_technician() AND technician_id = auth.uid());

-- 14. receipts (Admin SELECT/INSERT/UPDATE - cấm DELETE; Thợ chỉ thấy & báo thu tiền mặt phiếu của mình)
DROP POLICY IF EXISTS "receipts_admin_select" ON public.receipts;
CREATE POLICY "receipts_admin_select" ON public.receipts
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "receipts_admin_insert" ON public.receipts;
CREATE POLICY "receipts_admin_insert" ON public.receipts
  FOR INSERT WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "receipts_admin_update" ON public.receipts;
CREATE POLICY "receipts_admin_update" ON public.receipts
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "receipts_tech_select_own" ON public.receipts;
CREATE POLICY "receipts_tech_select_own" ON public.receipts
  FOR SELECT USING (
    public.is_active_technician()
    AND (
      created_by = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.service_tickets st
        WHERE st.id = ticket_id AND st.technician_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "receipts_tech_update_own" ON public.receipts;
CREATE POLICY "receipts_tech_update_own" ON public.receipts
  FOR UPDATE
  USING (
    public.is_active_technician()
    AND (
      created_by = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.service_tickets st
        WHERE st.id = ticket_id AND st.technician_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_active_technician()
    AND status IN ('unpaid', 'cash_reported')
  );

-- 15. settings (Chỉ Admin đọc/ghi đầy đủ; storefront & thợ đọc public_settings view)
DROP POLICY IF EXISTS "settings_admin_all" ON public.settings;
CREATE POLICY "settings_admin_all" ON public.settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());


-- ============================================================================
-- CẤP QUYỀN BẢNG THEO VAI TRÒ (POSTGRES 17 + SUPABASE RLS)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_active_technician() TO anon, authenticated, service_role;

GRANT SELECT ON
  public.categories,
  public.products,
  public.product_variants,
  public.product_addons,
  public.banners,
  public.posts,
  public.vouchers,
  public.reviews,
  public.public_settings
TO anon;

GRANT INSERT ON public.reviews TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.profiles,
  public.categories,
  public.products,
  public.product_variants,
  public.product_addons,
  public.reviews,
  public.banners,
  public.posts,
  public.vouchers,
  public.device_warranties,
  public.service_tickets,
  public.settings
TO authenticated;

GRANT SELECT, INSERT, UPDATE ON
  public.orders,
  public.order_items,
  public.receipts
TO authenticated;

GRANT SELECT ON public.public_settings TO authenticated;

GRANT ALL ON
  public.profiles,
  public.categories,
  public.products,
  public.product_variants,
  public.product_addons,
  public.reviews,
  public.banners,
  public.posts,
  public.vouchers,
  public.device_warranties,
  public.service_tickets,
  public.settings,
  public.public_settings
TO service_role;

GRANT SELECT, INSERT, UPDATE ON
  public.orders,
  public.receipts
TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.order_items
TO service_role;
