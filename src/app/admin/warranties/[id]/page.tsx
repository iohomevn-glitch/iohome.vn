import React from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  Calendar,
  Cpu,
  ExternalLink,
  Mail,
  MapPin,
  Package,
  Phone,
  Receipt as ReceiptIcon,
  ShieldCheck,
  ShoppingBag,
  User,
  Wrench,
} from "lucide-react";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  autoActivateDueWarranties,
  resolveWarrantyProductsMap,
} from "@/lib/warranty-service";
import { calculateWarrantyRemaining } from "@/lib/warranty";
import { parseIohomeSerialSpecs } from "@/lib/uid-cipher";
import { resolveDeviceHardwareProfile } from "@/lib/hardware-specs";
import { formatDateTimeVN, formatDateVN, formatVnd } from "@/lib/format";
import { WarrantyHardwareOverrideEditor } from "@/components/admin/WarrantyHardwareOverrideEditor";
import type {
  DeviceWarranty,
  Order,
  Receipt,
  ServiceTicket,
  UidSkuCatalogItem,
  WarrantyBrand,
} from "@/types/database";

export const dynamic = "force-dynamic";

const BRAND_LABEL: Record<WarrantyBrand, { label: string; cls: string }> = {
  iohome: { label: "IOHOME.VN", cls: "bg-brand-100 text-brand-800" },
  aivision: { label: "AI VISION", cls: "bg-sky-100 text-sky-800" },
  sefort: { label: "SEFORT", cls: "bg-slate-900 text-white" },
};

const SOURCE_LABEL: Record<string, string> = {
  customer_otp: "Khách tự kích hoạt qua Email OTP",
  auto_7d: "Hệ thống tự kích hoạt sau 7 ngày",
  staff: "Nhân viên / Admin kích hoạt trực tiếp",
  install_ticket: "Kích hoạt từ phiếu lắp đặt",
  swap: "Đổi mới 1-1 bảo hành",
};

const ORDER_STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  new: { label: "Mới đặt", cls: "bg-blue-100 text-blue-800" },
  confirmed: { label: "Đã xác nhận", cls: "bg-indigo-100 text-indigo-800" },
  shipping: { label: "Đang giao", cls: "bg-amber-100 text-amber-800" },
  delivered: { label: "Đã giao (Chờ thu)", cls: "bg-orange-100 text-orange-800" },
  completed: { label: "Hoàn thành", cls: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Đã hủy", cls: "bg-slate-200 text-slate-700" },
  void: { label: "Soft-Void", cls: "bg-red-100 text-red-700" },
};

const TICKET_STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  new: { label: "Mới tiếp nhận", cls: "bg-blue-100 text-blue-800" },
  in_progress: { label: "Đang xử lý", cls: "bg-amber-100 text-amber-900" },
  waiting_parts: { label: "Chờ linh kiện", cls: "bg-purple-100 text-purple-800" },
  completed: { label: "Hoàn thành", cls: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Đã hủy", cls: "bg-slate-200 text-slate-600" },
};

const TICKET_TYPE_LABEL: Record<string, string> = {
  install: "Lắp đặt",
  warranty: "Bảo hành",
  repair: "Sửa chữa",
};

const PO_CODE_RE = /^(PO|DH|SO|HD)[-_A-Z0-9]{2,}$/i;

export default async function AdminWarrantyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getCurrentUserProfile();
  if (!session) redirect("/admin/login");
  const isAdmin = session.profile.role === "admin";

  const { id } = await params;
  const supabase = createSupabaseAdminClient();

  const { data: warrantyRow } = await supabase
    .from("device_warranties")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!warrantyRow) notFound();

  await autoActivateDueWarranties(warrantyRow.uid);

  const { data: freshRow } = await supabase
    .from("device_warranties")
    .select("*")
    .eq("id", id)
    .single();

  const warranty = (freshRow || warrantyRow) as DeviceWarranty;
  const metaMap = await resolveWarrantyProductsMap([warranty]);
  const prodMeta = metaMap.get(warranty.id);

  // Tìm link sản phẩm trên sàn/web (qua product_id, catalog product_slug, hoặc [SKU] trong tên SP)
  let productSlug = prodMeta?.product_slug || null;
  let storeProductPrice: number | null = null;
  if (!productSlug) {
    const skuMatch = warranty.product_name.match(/\[([A-Za-z0-9._-]+)\]/);
    if (skuMatch) {
      const { data: prodBySku } = await supabase
        .from("products")
        .select("slug, base_price, sale_price")
        .ilike("sku", skuMatch[1])
        .maybeSingle();
      if (prodBySku) {
        productSlug = prodBySku.slug;
        storeProductPrice = Number(
          prodBySku.sale_price ?? prodBySku.base_price ?? 0
        );
      }
    }
  } else if (warranty.product_id) {
    const { data: prodById } = await supabase
      .from("products")
      .select("base_price, sale_price")
      .eq("id", warranty.product_id)
      .maybeSingle();
    if (prodById) {
      storeProductPrice = Number(
        prodById.sale_price ?? prodById.base_price ?? 0
      );
    }
  }

  // Tìm mã PO / Đơn hàng liên quan (qua order_id HOẶC mã PO ở đầu cột note)
  const firstNoteSegment = String(warranty.note || "")
    .split(" | ")[0]
    .trim();
  const detectedPoCode = PO_CODE_RE.test(firstNoteSegment)
    ? firstNoteSegment.toUpperCase()
    : null;

  let linkedOrder: Order | null = null;
  if (warranty.order_id) {
    const { data } = await supabase
      .from("orders")
      .select("*, items:order_items(*)")
      .eq("id", warranty.order_id)
      .maybeSingle();
    if (data) linkedOrder = data as Order;
  } else if (detectedPoCode) {
    const { data } = await supabase
      .from("orders")
      .select("*, items:order_items(*)")
      .ilike("order_code", detectedPoCode)
      .maybeSingle();
    if (data) linkedOrder = data as Order;
  }

  // Lấy song song: phiếu thu của đơn, các UID cùng lô PO, chuỗi đổi 1-1, và lịch sử bảo hành/sửa chữa
  const swapUids = [warranty.replaced_from_uid, warranty.replaced_by_uid].filter(
    (x): x is string => Boolean(x)
  );
  const uidsToCheckTickets = [
    warranty.uid,
    warranty.uid.replace(/-/g, ""),
    ...(warranty.replaced_from_uid
      ? [
          warranty.replaced_from_uid,
          warranty.replaced_from_uid.replace(/-/g, ""),
        ]
      : []),
  ];

  const [orderReceiptsRes, siblingPoRes, swapLinksRes, ticketsRes] =
    await Promise.all([
      linkedOrder && isAdmin
        ? supabase
            .from("receipts")
            .select("*")
            .eq("order_id", linkedOrder.id)
            .neq("status", "void")
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] as Receipt[] }),
      detectedPoCode
        ? supabase
            .from("device_warranties")
            .select("id, uid, product_name, status")
            .or(
              `note.ilike.${detectedPoCode},note.ilike.${detectedPoCode} |%`
            )
            .neq("id", warranty.id)
            .neq("status", "void")
            .limit(50)
        : linkedOrder
        ? supabase
            .from("device_warranties")
            .select("id, uid, product_name, status")
            .eq("order_id", linkedOrder.id)
            .neq("id", warranty.id)
            .neq("status", "void")
            .limit(50)
        : Promise.resolve({ data: [] }),
      swapUids.length > 0
        ? supabase
            .from("device_warranties")
            .select("id, uid, product_name, status")
            .in("uid", swapUids)
        : Promise.resolve({ data: [] }),
      supabase
        .from("service_tickets")
        .select("*")
        .overlaps("uids_json", uidsToCheckTickets)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  const orderReceipts = (orderReceiptsRes.data || []) as Receipt[];
  const siblingDevices = (siblingPoRes.data || []) as {
    id: string;
    uid: string;
    product_name: string;
    status: string;
  }[];
  const swapLinks = (swapLinksRes.data || []) as {
    id: string;
    uid: string;
    product_name: string;
    status: string;
  }[];
  const tickets = (ticketsRes.data || []) as ServiceTicket[];

  const swapIdByUid = new Map(swapLinks.map((s) => [s.uid, s.id]));

  const rem = calculateWarrantyRemaining(
    warranty.expires_at,
    warranty.status,
    warranty.auto_activate_at
  );
  const serialSpecs = isAdmin
    ? parseIohomeSerialSpecs(warranty.decoded_serial || warranty.uid)
    : null;
  const effectiveSerialSku =
    (warranty.serial_sku || serialSpecs?.serialSku || "").trim().toUpperCase() ||
    null;

  type SkuHardwareCatalogSlice = Pick<
    UidSkuCatalogItem,
    | "serial_sku"
    | "default_mainboard"
    | "default_lens"
    | "default_shell_material"
    | "hardware_batches_json"
  >;
  let skuCatalogRow: SkuHardwareCatalogSlice | null = null;
  if (isAdmin && effectiveSerialSku) {
    const { data: catRow } = await supabase
      .from("uid_sku_catalog")
      .select(
        "serial_sku, default_mainboard, default_lens, default_shell_material, hardware_batches_json"
      )
      .eq("serial_sku", effectiveSerialSku)
      .maybeSingle();
    if (catRow) {
      skuCatalogRow = catRow as SkuHardwareCatalogSlice;
    }
  }

  const hardwareProfile = isAdmin
    ? resolveDeviceHardwareProfile({
        serialSpecs,
        catalog: skuCatalogRow,
        warranty,
      })
    : null;

  const shellMaterialHint = (() => {
    if (hardwareProfile?.shellMaterial) return hardwareProfile.shellMaterial;
    const txt = `${warranty.product_name} ${prodMeta?.product_description || ""}`.toLowerCase();
    if (txt.includes("kim loại") || txt.includes("sắt sơn") || txt.includes("nhôm")) {
      return "Vỏ kim loại";
    }
    if (txt.includes("vỏ nhựa") || txt.includes("nhựa abs")) {
      return "Vỏ nhựa";
    }
    return null;
  })();
  const bBadge =
    BRAND_LABEL[(warranty.brand as WarrantyBrand) || "iohome"] ||
    BRAND_LABEL.iohome;
  const noteParts = String(warranty.note || "")
    .split(" | ")
    .map((s) => s.trim())
    .filter(Boolean);

  const paidSum = orderReceipts
    .filter((r) => r.status === "paid")
    .reduce((s, r) => s + Number(r.total_amount || 0), 0);
  const orderTotal = Number(linkedOrder?.total_amount || 0);
  const orderDebt = Math.max(0, orderTotal - paidSum);

  return (
    <div className="space-y-4 max-w-5xl">
      {/* Top navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/admin/warranties"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-600 hover:text-brand-700"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại danh sách Bảo hành UID
        </Link>
        <Link
          href={`/tra-cuu?uid=${encodeURIComponent(warranty.uid)}`}
          target="_blank"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-bold"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Xem trang tra cứu khách hàng
        </Link>
      </div>

      {/* Header card: UID + Product + Warranty Status */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          {prodMeta?.product_image_url && (
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 shrink-0 flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={prodMeta.product_image_url}
                alt={warranty.product_name}
                className="w-full h-full object-contain"
              />
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-black text-lg sm:text-xl text-brand-700">
                {warranty.uid}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${bBadge.cls}`}
              >
                {bBadge.label}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  rem.badgeVariant === "active"
                    ? "bg-emerald-100 text-emerald-800"
                    : rem.badgeVariant === "pending"
                    ? "bg-amber-100 text-amber-900"
                    : rem.badgeVariant === "swapped"
                    ? "bg-blue-100 text-blue-900"
                    : "bg-red-100 text-red-700"
                }`}
              >
                {rem.label}
              </span>
            </div>

            {/* Tên sản phẩm — hyperlink sang trang sản phẩm trên sàn/web nếu có */}
            <div className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
              {productSlug ? (
                <Link
                  href={`/san-pham/${productSlug}`}
                  target="_blank"
                  className="hover:text-brand-700 underline decoration-brand-300 underline-offset-4 inline-flex items-center gap-1.5"
                >
                  <span>{warranty.product_name}</span>
                  <ExternalLink className="w-4 h-4 text-brand-600 shrink-0" />
                </Link>
              ) : (
                <span>{warranty.product_name}</span>
              )}
            </div>

            {prodMeta?.product_description && (
              <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                {prodMeta.product_description}
              </p>
            )}

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
              {warranty.serial_sku && (
                <span>
                  SKU tem:{" "}
                  <b className="font-mono text-slate-800">
                    {warranty.serial_sku}
                  </b>
                </span>
              )}
              {warranty.decoded_serial && (
                <span>
                  Serial gốc:{" "}
                  <b className="font-mono text-slate-800">
                    {warranty.decoded_serial}
                  </b>
                </span>
              )}
              {isAdmin && storeProductPrice && storeProductPrice > 0 && (
                <span>
                  Giá niêm yết web:{" "}
                  <b className="text-red-600">{formatVnd(storeProductPrice)}</b>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Mốc thời gian bảo hành */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-slate-100 text-xs">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-slate-400 font-semibold flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              Ngày xuất bán
            </div>
            <div className="font-bold text-slate-900 mt-0.5">
              {formatDateVN(warranty.sold_at || warranty.created_at)}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-slate-400 font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              {warranty.status === "pending"
                ? "Dự kiến tự kích hoạt"
                : "Ngày kích hoạt"}
            </div>
            <div className="font-bold text-slate-900 mt-0.5">
              {warranty.status === "pending" && warranty.auto_activate_at
                ? formatDateVN(warranty.auto_activate_at)
                : formatDateVN(warranty.activated_at)}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
            <div className="text-emerald-700 font-semibold">
              Hạn bảo hành ({warranty.warranty_months} tháng)
            </div>
            <div className="font-extrabold text-emerald-800 mt-0.5">
              {formatDateVN(warranty.expires_at)}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-slate-400 font-semibold">Nguồn kích hoạt</div>
            <div className="font-bold text-slate-800 mt-0.5">
              {SOURCE_LABEL[warranty.activation_source || "staff"] ||
                warranty.activation_source}
            </div>
          </div>
        </div>

        {/* Thông số xuất xưởng & phần cứng giải mã từ Serial + Giai đoạn Mainboard/Ống kính (CHỈ ADMIN) */}
        {isAdmin && (serialSpecs || hardwareProfile) && (
          <div className="p-3.5 rounded-2xl bg-slate-900 text-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-cyan-300 flex items-center gap-1.5">
                <Cpu className="w-4 h-4" />
                Thông số xuất xưởng &amp; phần cứng (Chỉ Admin)
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                UID máy: <b className="text-white">{warranty.uid}</b>
              </span>
            </div>

            {serialSpecs && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="text-[11px] text-slate-400">Ngày xuất xưởng</div>
                    <div className="font-extrabold text-amber-300 mt-0.5">
                      {serialSpecs.manufactureDateFormatted}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      Mã {serialSpecs.manufactureCode} • Máy #{serialSpecs.sequenceNo}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="text-[11px] text-slate-400">Loại thiết bị</div>
                    <div className="font-extrabold text-white mt-0.5">
                      {serialSpecs.loaiLabel}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {serialSpecs.nhomLabel} ({serialSpecs.nhomCode}-{serialSpecs.loaiCode}-{serialSpecs.spCode})
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="text-[11px] text-slate-400">Kiểu lắp &amp; Nguồn</div>
                    <div className="font-extrabold text-white mt-0.5">
                      {serialSpecs.isRotate360 ? "Xoay 360°" : "Cố định"} •{" "}
                      {serialSpecs.powerVoltage}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {serialSpecs.hasPoe ? "Có cấp nguồn PoE" : "Không PoE"}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="text-[11px] text-slate-400">Vỏ &amp; Tính năng</div>
                    <div className="font-extrabold text-white mt-0.5">
                      {serialSpecs.shellCode
                        ? `Vỏ ${serialSpecs.shellCode}${
                            shellMaterialHint ? ` (${shellMaterialHint})` : ""
                          }`
                        : shellMaterialHint || "Chưa gán mã vỏ"}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {serialSpecs.hasDualLight ? "Dual Light" : "Không Dual Light"} •{" "}
                      {serialSpecs.hasOnvif ? "ONVIF" : "Không ONVIF"}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200">
                    {serialSpecs.loaiLabel}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-white">
                    {serialSpecs.isRotate360 ? "Xoay 360°" : "Cố định"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full ${
                      serialSpecs.hasPoe
                        ? "bg-emerald-500/25 text-emerald-200"
                        : "bg-white/10 text-slate-300"
                    }`}
                  >
                    {serialSpecs.hasPoe ? "✓ Có PoE" : "Không PoE"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full ${
                      serialSpecs.hasDualLight
                        ? "bg-amber-500/25 text-amber-200"
                        : "bg-white/10 text-slate-300"
                    }`}
                  >
                    {serialSpecs.hasDualLight ? "✓ Dual Light" : "Không Dual Light"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full ${
                      serialSpecs.hasOnvif
                        ? "bg-sky-500/25 text-sky-200"
                        : "bg-white/10 text-slate-300"
                    }`}
                  >
                    {serialSpecs.hasOnvif ? "✓ ONVIF" : "Không ONVIF"}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-white">
                    Nguồn {serialSpecs.powerVoltage}
                  </span>
                </div>
              </>
            )}

            {/* Mainboard & Ống kính (tự khớp theo giai đoạn xuất xưởng của SKU hoặc ghi đè riêng từng máy) */}
            {hardwareProfile && (
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-slate-300">
                    Linh kiện phần cứng (Mainboard &amp; Ống kính)
                  </span>
                  {hardwareProfile.source === "device_override" ? (
                    <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/25 text-fuchsia-200 font-bold">
                      Ghi đè riêng máy này
                    </span>
                  ) : hardwareProfile.source === "sku_batch" ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 font-bold">
                      Khớp đợt:{" "}
                      {hardwareProfile.matchedBatchLabel ||
                        hardwareProfile.matchedBatchPeriod}
                    </span>
                  ) : hardwareProfile.source === "sku_default" ? (
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-semibold">
                      Chuẩn mặc định SKU
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      Chưa khai báo trong Danh mục SKU Tem
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="text-[11px] text-slate-400">Mainboard</div>
                    <div className="font-extrabold text-cyan-200 mt-0.5">
                      {hardwareProfile.mainboard || "Chưa khai báo"}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="text-[11px] text-slate-400">Ống kính</div>
                    <div className="font-extrabold text-white mt-0.5">
                      {hardwareProfile.lens || "Chưa khai báo"}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="text-[11px] text-slate-400">Chất liệu vỏ</div>
                    <div className="font-extrabold text-white mt-0.5">
                      {shellMaterialHint || "Chưa khai báo"}
                    </div>
                  </div>
                </div>

                {(hardwareProfile.matchedBatchPeriod ||
                  hardwareProfile.hardwareNote) && (
                  <div className="text-[11px] text-slate-300 space-y-0.5">
                    {hardwareProfile.matchedBatchPeriod && (
                      <div>
                        Giai đoạn áp dụng:{" "}
                        <b className="text-amber-300">
                          {hardwareProfile.matchedBatchPeriod}
                        </b>
                      </div>
                    )}
                    {hardwareProfile.hardwareNote && (
                      <div>
                        Ghi chú phần cứng:{" "}
                        <span className="text-slate-200">
                          {hardwareProfile.hardwareNote}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <WarrantyHardwareOverrideEditor
                  warrantyId={warranty.id}
                  initialMainboard={warranty.hardware_mainboard || null}
                  initialLens={warranty.hardware_lens || null}
                  initialShellMaterial={warranty.hardware_shell_material || null}
                  initialNote={warranty.hardware_note || null}
                  hasOverride={hardwareProfile.source === "device_override"}
                />
              </div>
            )}
          </div>
        )}

        {/* Chuỗi đổi mới 1-1 nếu có */}
        {(warranty.replaced_from_uid || warranty.replaced_by_uid) && (
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs flex flex-wrap items-center gap-3">
            <ArrowLeftRight className="w-4 h-4 text-blue-700 shrink-0" />
            {warranty.replaced_from_uid && (
              <span>
                Đổi mới từ UID cũ:{" "}
                {swapIdByUid.get(warranty.replaced_from_uid) ? (
                  <Link
                    href={`/admin/warranties/${swapIdByUid.get(
                      warranty.replaced_from_uid
                    )}`}
                    className="font-mono font-extrabold text-blue-700 underline"
                  >
                    {warranty.replaced_from_uid}
                  </Link>
                ) : (
                  <b className="font-mono">{warranty.replaced_from_uid}</b>
                )}
              </span>
            )}
            {warranty.replaced_by_uid && (
              <span>
                Đã đổi sang UID mới:{" "}
                {swapIdByUid.get(warranty.replaced_by_uid) ? (
                  <Link
                    href={`/admin/warranties/${swapIdByUid.get(
                      warranty.replaced_by_uid
                    )}`}
                    className="font-mono font-extrabold text-amber-800 underline"
                  >
                    {warranty.replaced_by_uid}
                  </Link>
                ) : (
                  <b className="font-mono">{warranty.replaced_by_uid}</b>
                )}
              </span>
            )}
          </div>
        )}
      </div>

      {/* 2 cột: Thông tin Khách hàng & Thông tin Đơn hàng / PO */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Thông tin Khách hàng mua SP */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
          <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
            <User className="w-4 h-4 text-brand-600" />
            Thông tin Khách hàng mua sản phẩm
          </h2>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Họ tên / Đơn vị:</span>
              <span className="font-bold text-slate-900 text-right">
                {warranty.customer_name || linkedOrder?.customer_name || "—"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5" /> SĐT:
              </span>
              {warranty.phone || linkedOrder?.phone ? (
                <a
                  href={`tel:${warranty.phone || linkedOrder?.phone}`}
                  className="font-mono font-bold text-brand-700 hover:underline"
                >
                  {warranty.phone || linkedOrder?.phone}
                </a>
              ) : (
                <span className="text-slate-400">Chưa có</span>
              )}
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" /> Email OTP:
              </span>
              {warranty.email ? (
                <a
                  href={`mailto:${warranty.email}`}
                  className="font-semibold text-sky-700 hover:underline break-all text-right"
                >
                  {warranty.email}
                </a>
              ) : (
                <span className="text-slate-400">Chưa đăng ký</span>
              )}
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 flex items-center gap-1 shrink-0">
                <MapPin className="w-3.5 h-3.5" /> Địa chỉ:
              </span>
              <span className="text-slate-700 text-right">
                {warranty.address ||
                  [
                    linkedOrder?.address_detail,
                    linkedOrder?.ward,
                    linkedOrder?.district,
                    linkedOrder?.province,
                  ]
                    .filter(Boolean)
                    .join(", ") ||
                  "—"}
              </span>
            </div>
            {warranty.otp_verified_at && (
              <div className="flex justify-between gap-2 text-xs pt-1 border-t border-slate-100">
                <span className="text-slate-500">Xác thực OTP lúc:</span>
                <span className="font-semibold text-emerald-700">
                  {formatDateTimeVN(warranty.otp_verified_at)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Lịch sử Mua hàng (Đơn hàng / PO liên quan) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-indigo-600" />
              Lịch sử Mua hàng / Đơn PO
            </h2>
            {isAdmin && (linkedOrder || detectedPoCode) && (
              <Link
                href="/admin/orders"
                className="text-xs font-bold text-brand-600 hover:underline"
              >
                Mở trang Đơn hàng →
              </Link>
            )}
          </div>

          {linkedOrder ? (
            <div className="space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-extrabold text-brand-700 text-sm">
                    {linkedOrder.order_code}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      (ORDER_STATUS_LABEL[linkedOrder.status] || ORDER_STATUS_LABEL.new)
                        .cls
                    }`}
                  >
                    {(ORDER_STATUS_LABEL[linkedOrder.status] || ORDER_STATUS_LABEL.new)
                      .label}
                  </span>
                </div>
                <span className="text-slate-400">
                  {formatDateTimeVN(linkedOrder.created_at)}
                </span>
              </div>

              <div className="bg-slate-50 rounded-xl p-2.5 space-y-1">
                {(linkedOrder.items || []).map((it) => (
                  <div key={it.id} className="flex justify-between gap-2">
                    <span className="text-slate-700">
                      <b>×{it.quantity}</b> {it.product_name}
                    </span>
                    {isAdmin && (
                      <span className="font-bold text-slate-900 shrink-0">
                        {formatVnd(Number(it.unit_price) * it.quantity)}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <span className="font-bold text-slate-600">
                    Tổng đơn:{" "}
                    <b className="text-red-600 text-sm">
                      {formatVnd(orderTotal)}
                    </b>
                  </span>
                  {orderTotal > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                        orderDebt <= 0
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {orderDebt <= 0
                        ? `✓ Đã thu đủ`
                        : `Đã thu ${formatVnd(paidSum)} • Còn nợ ${formatVnd(
                            orderDebt
                          )}`}
                    </span>
                  )}
                </div>
              )}

              {isAdmin && orderReceipts.length > 0 && (
                <div className="space-y-1 pt-1">
                  <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                    <ReceiptIcon className="w-3.5 h-3.5" />
                    Phiếu thu liên quan ({orderReceipts.length}):
                  </div>
                  {orderReceipts.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 bg-slate-50 px-2.5 py-1.5 rounded-lg"
                    >
                      <span className="font-mono font-bold text-brand-700">
                        {r.receipt_code}
                        {r.account_type === "company" ? " [Cty]" : ""}
                      </span>
                      <span className="font-bold text-slate-800">
                        {formatVnd(r.total_amount)} (
                        {r.status === "paid" ? "Đã thu" : "Chờ thu"})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : detectedPoCode ? (
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-indigo-900 space-y-1">
              <div>
                Thuộc lô xuất bán <b className="font-mono">{detectedPoCode}</b>{" "}
                (chưa tạo đơn hàng phụ kiện bên `/admin/orders`).
              </div>
              <div className="text-slate-600">
                Ngày xuất lô: {formatDateVN(warranty.sold_at || warranty.created_at)}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-2">
              Thiết bị được quét xuất bán lẻ / đơn sàn (không gắn mã đơn PO trên
              web).
            </p>
          )}
        </div>
      </div>

      {/* Các thiết bị UID khác cùng đơn hàng / lô PO */}
      {siblingDevices.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-2.5">
          <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
            <Package className="w-4 h-4 text-emerald-600" />
            Thiết bị UID khác cùng đơn{" "}
            {linkedOrder?.order_code || detectedPoCode} ({siblingDevices.length})
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {siblingDevices.map((sib) => (
              <Link
                key={sib.id}
                href={`/admin/warranties/${sib.id}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 hover:bg-brand-50 border border-slate-200 hover:border-brand-300 text-xs transition"
              >
                <span className="font-mono font-bold text-brand-700">
                  {sib.uid}
                </span>
                <span className="text-slate-600 truncate max-w-[180px]">
                  {sib.product_name}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Lịch sử Bảo hành / Lắp đặt / Sửa chữa */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
            <Wrench className="w-4 h-4 text-amber-600" />
            Lịch sử Bảo hành / Lắp đặt / Sửa chữa ({tickets.length})
          </h2>
          <Link
            href="/admin/tickets"
            className="text-xs font-bold text-brand-600 hover:underline"
          >
            Quản lý Phiếu kỹ thuật →
          </Link>
        </div>

        {tickets.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">
            Chưa ghi nhận lượt bảo hành, sửa chữa hoặc phiếu lắp đặt nào cho mã
            UID này.
          </p>
        ) : (
          <div className="space-y-2.5">
            {tickets.map((t) => {
              const tst =
                TICKET_STATUS_LABEL[t.status] || TICKET_STATUS_LABEL.new;
              return (
                <div
                  key={t.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-extrabold text-brand-700">
                        {t.ticket_code}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-bold text-[10px]">
                        {TICKET_TYPE_LABEL[t.type] || t.type}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${tst.cls}`}
                      >
                        {tst.label}
                      </span>
                    </div>
                    <span className="text-slate-400">
                      {formatDateTimeVN(t.created_at)}
                    </span>
                  </div>
                  {t.issue_description && (
                    <div className="text-slate-700">
                      <b>Mô tả lỗi / yêu cầu:</b> {t.issue_description}
                    </div>
                  )}
                  {t.resolution_note && (
                    <div className="text-emerald-800">
                      <b>Kết quả xử lý:</b> {t.resolution_note}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-0.5">
                    {t.technician_name && (
                      <span>
                        Kỹ thuật viên: <b>{t.technician_name}</b>
                      </span>
                    )}
                    {isAdmin && Number(t.fee_amount) > 0 && (
                      <span>
                        Chi phí: <b className="text-red-600">{formatVnd(t.fee_amount)}</b>
                      </span>
                    )}
                    {t.completed_at && (
                      <span>Hoàn tất: {formatDateTimeVN(t.completed_at)}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Ghi chú & Lịch sử kiểm toán */}
      {noteParts.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-2">
          <h2 className="font-extrabold text-slate-900 text-sm">
            Ghi chú & Lịch sử thay đổi
          </h2>
          <ul className="space-y-1 text-xs text-slate-600 list-disc pl-5">
            {noteParts.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
