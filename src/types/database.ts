export type UserRole = "admin" | "technician";

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  icon_url: string | null;
  sort_order: number;
  show_on_home: boolean;
  is_active: boolean;
  created_at: string;
}

export interface CategoryNode extends Category {
  children: Category[];
}

export interface SpecItem {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  category_id: string | null;
  sku: string;
  name: string;
  slug: string;
  brand: string;
  connection_type: string;
  requires_hub: boolean;
  base_price: number;
  sale_price: number | null;
  weight_gram: number;
  warranty_months: number;
  description: string | null;
  specs_json: SpecItem[];
  box_contents: string | null;
  install_notes: string | null;
  youtube_url: string | null;
  images_json: string[];
  solution_tags: string[];
  is_flash_sale: boolean;
  is_bestseller: boolean;
  is_new: boolean;
  is_freeship: boolean;
  is_active: boolean;
  created_at: string;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  variant_name: string;
  sku: string | null;
  price: number;
  original_price: number | null;
  weight_gram: number;
  stock: number;
  image_url: string | null;
}

export interface ProductAddon {
  id: string;
  main_product_id: string;
  addon_product_id: string;
  addon_price: number;
  is_active: boolean;
  addon_product?: Product;
}

export interface ProductWithDetails extends Product {
  category?: Category | null;
  variants: ProductVariant[];
  addons?: ProductAddon[];
}

export interface Review {
  id: string;
  product_id: string;
  customer_name: string;
  rating: number;
  comment: string | null;
  images_json: string[];
  is_approved: boolean;
  created_at: string;
  product?: { name: string; slug: string } | null;
}

export type OrderStatus =
  | "new"
  | "confirmed"
  | "shipping"
  | "delivered"
  | "completed"
  | "cancelled"
  | "void";

export interface OrderAuditLogEntry {
  at: string;
  actor_id: string | null;
  actor_name: string;
  actor_email: string | null;
  action: string;
  from: OrderStatus | null;
  to: OrderStatus;
  note?: string | null;
}

export interface Order {
  id: string;
  order_code: string;
  customer_name: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  address_detail: string;
  note: string | null;
  payment_method: "cod" | "vietqr";
  subtotal: number;
  discount_amount: number;
  shipping_fee: number;
  total_amount: number;
  voucher_code: string | null;
  shipping_carrier: string | null;
  tracking_code: string | null;
  status: OrderStatus;
  status_history_json?: OrderAuditLogEntry[];
  void_at: string | null;
  void_note: string | null;
  created_at: string;
  items?: OrderItem[];
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  variant_name: string | null;
  quantity: number;
  unit_price: number;
  is_addon: boolean;
}

export interface Banner {
  id: string;
  title: string;
  image_url: string;
  link_url: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface Post {
  id: string;
  type: "blog" | "policy";
  title: string;
  slug: string;
  thumbnail_url: string | null;
  excerpt: string | null;
  content: string;
  related_product_ids_json: string[];
  is_published: boolean;
  created_at: string;
}

export interface Voucher {
  id: string;
  code: string;
  title: string;
  discount_type: "percent" | "fixed" | "freeship";
  discount_value: number;
  min_order: number;
  max_uses: number | null;
  used_count: number;
  show_on_product: boolean;
  expires_at: string | null;
  is_active: boolean;
}

export type WarrantyBrand = "iohome" | "aivision" | "sefort";

export interface SkuHardwareBatch {
  id: string;
  label?: string | null;
  mfg_code?: string | null;
  from_date?: string | null; // YYYY-MM-DD
  to_date?: string | null;   // YYYY-MM-DD (bỏ trống = áp dụng từ from_date trở về sau)
  mainboard?: string | null;
  lens?: string | null;
  shell_material?: string | null;
  note?: string | null;
}

export type ComponentRole =
  | "mainboard"
  | "lens"
  | "shell"
  | "poe"
  | "cable"
  | "power"
  | "box"
  | "other";

export interface SkuBomLine {
  sku_code: string;
  item_name: string;
  qty_per_unit: number;
  component_role?: ComponentRole | null;
}

export interface UidSkuCatalogItem {
  serial_sku: string;
  product_name: string;
  description: string | null;
  image_url: string | null;
  warranty_months: number;
  brand: WarrantyBrand;
  product_id: string | null;
  default_mainboard?: string | null;
  default_lens?: string | null;
  default_shell_material?: string | null;
  hardware_batches_json?: SkuHardwareBatch[];
  bom_items_json?: SkuBomLine[];
  created_at: string;
  updated_at: string;
  product?: {
    id: string;
    sku: string;
    slug: string;
    name: string;
    images_json?: string[];
  } | null;
}

export type WarrantyStatus = "pending" | "active" | "expired" | "swapped" | "void";
export type WarrantyActivationSource =
  | "staff"
  | "customer_otp"
  | "auto_7d"
  | "install_ticket"
  | "swap";

export interface DeviceWarranty {
  id: string;
  uid: string;
  product_id: string | null;
  product_name: string;
  order_id: string | null;
  customer_name: string;
  phone: string;
  email?: string | null;
  address: string | null;
  warranty_months: number;
  activated_at: string;
  expires_at: string;
  sold_at?: string | null;
  auto_activate_at?: string | null;
  decoded_serial?: string | null;
  serial_sku?: string | null;
  brand?: WarrantyBrand;
  product_description?: string | null;
  product_image_url?: string | null;
  activation_source?: WarrantyActivationSource;
  otp_verified_at?: string | null;
  status: WarrantyStatus;
  replaced_by_uid: string | null;
  replaced_from_uid: string | null;
  cost_price?: number | null;
  hardware_mainboard?: string | null;
  hardware_lens?: string | null;
  hardware_shell_material?: string | null;
  hardware_note?: string | null;
  note: string | null;
  created_at: string;
}

export type InventoryUidStatus =
  | "in_stock"
  | "sold"
  | "rma_defective"
  | "scrapped";

export type InventoryMovementType =
  | "inbound"
  | "outbound_sale"
  | "outbound_untracked"
  | "return_restock"
  | "rma_in"
  | "rma_repaired"
  | "rma_scrap"
  | "adjust"
  | "assembly_consume"
  | "assembly_output";

export interface InventoryUidHistoryEntry {
  at: string;
  actor_id: string | null;
  actor_name: string;
  actor_email: string | null;
  action: string;
  from_status: InventoryUidStatus | null;
  to_status: InventoryUidStatus;
  note?: string | null;
}

export interface InventoryBatch {
  id: string;
  batch_code: string;
  batch_type?: "inbound" | "assembly";
  supplier_name: string;
  received_at: string;
  total_items: number;
  total_cost: number;
  labor_cost_per_unit?: number;
  note: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_by_email: string | null;
  created_at: string;
}

export interface InventoryUidItem {
  id: string;
  uid: string;
  decoded_serial: string | null;
  serial_sku: string | null;
  product_id: string | null;
  product_name: string;
  brand: WarrantyBrand;
  batch_id: string | null;
  cost_price: number;
  hardware_mainboard: string | null;
  hardware_lens: string | null;
  hardware_shell_material: string | null;
  hardware_note: string | null;
  stock_status: InventoryUidStatus;
  sold_order_id: string | null;
  warranty_id: string | null;
  received_at: string;
  sold_at: string | null;
  note: string | null;
  history_json: InventoryUidHistoryEntry[];
  created_at: string;
  updated_at: string;
}

export interface InventoryStockSku {
  id: string;
  sku_code: string;
  item_name: string;
  unit: string;
  item_category?: "component" | "accessory";
  component_role?: ComponentRole | null;
  product_id: string | null;
  quantity_on_hand: number;
  low_stock_threshold: number;
  avg_cost_price: number;
  sync_to_web: boolean;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryMovement {
  id: string;
  movement_type: InventoryMovementType;
  tracking_mode: "uid" | "quantity";
  uid: string | null;
  serial_sku: string | null;
  sku_code: string | null;
  product_id: string | null;
  item_name: string;
  qty_delta: number;
  unit_cost: number;
  ref_batch_id: string | null;
  ref_order_id: string | null;
  ref_warranty_id: string | null;
  actor_id: string | null;
  actor_name: string;
  actor_email: string | null;
  note: string | null;
  created_at: string;
}

export type TicketType = "install" | "warranty" | "repair";
export type TicketStatus =
  | "new"
  | "in_progress"
  | "waiting_parts"
  | "completed"
  | "cancelled";

export interface ServiceTicket {
  id: string;
  ticket_code: string;
  public_token: string;
  link_expires_at: string;
  type: TicketType;
  uids_json: string[];
  customer_name: string;
  phone: string;
  address: string | null;
  issue_description: string | null;
  resolution_note: string | null;
  internal_note: string | null;
  technician_id: string | null;
  technician_name: string | null;
  technician_phone: string | null;
  scheduled_at: string | null;
  completed_at: string | null;
  fee_amount: number;
  status: TicketStatus;
  before_images_json: string[];
  after_images_json: string[];
  created_at: string;
}

export interface ReceiptItem {
  name: string;
  qty: number;
  unit_price: number;
}

export type ReceiptStatus = "unpaid" | "cash_reported" | "paid" | "void";
export type ReceiptAccountType = "personal" | "company";

export interface Receipt {
  id: string;
  receipt_code: string;
  public_token: string;
  link_expires_at: string;
  order_id: string | null;
  ticket_id: string | null;
  customer_name: string;
  phone: string;
  address: string | null;
  items_json: ReceiptItem[];
  total_amount: number;
  payment_method: "cash" | "vietqr";
  account_type?: ReceiptAccountType;
  buyer_company_name?: string | null;
  buyer_tax_code?: string | null;
  buyer_invoice_email?: string | null;
  status: ReceiptStatus;
  paid_at: string | null;
  void_at: string | null;
  void_note: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export interface PublicSettings {
  id: number;
  hotline: string;
  zalo_url: string;
  address: string;
  flat_shipping_fee: number;
  freeship_threshold: number;
  flash_sale_end_at: string | null;
  bank_bin: string;
  bank_account: string;
  bank_owner: string;
  company_legal_name?: string;
  company_tax_code?: string;
  company_bank_bin?: string;
  company_bank_account?: string;
  company_bank_owner?: string;
  shipping_carrier_default: string;
  updated_at: string;
}

export interface Settings extends PublicSettings {
  telegram_bot_token: string | null;
  telegram_chat_id: string | null;
  shipping_api_token: string | null;
  shipping_shop_id: string | null;
  uid_secret_key_hex?: string | null;
  uid_auto_activate_days?: number | null;
  smtp_host?: string | null;
  smtp_port?: number | null;
  smtp_user?: string | null;
  smtp_pass?: string | null;
  smtp_from?: string | null;
  cors_allowed_origins?: string | null;
}

export interface CartItem {
  key: string; // `${productId}__${variantId || 'base'}__${isAddon ? 'addon' : 'main'}`
  product_id: string;
  variant_id: string | null;
  slug: string;
  product_name: string;
  variant_name: string | null;
  image_url: string;
  unit_price: number;
  original_price: number;
  weight_gram: number;
  quantity: number;
  is_addon: boolean;
  is_freeship?: boolean;
}
