import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/auth";
import {
  maskCustomerName,
  maskPhoneStrict,
  normalizePhone,
} from "@/lib/format";
import { calculateWarrantyRemaining } from "@/lib/warranty";
import { canonicalizeUid, stripUidDashes } from "@/lib/uid-cipher";
import {
  autoActivateDueWarranties,
  resolveWarrantyProductsMap,
} from "@/lib/warranty-service";
import {
  jsonWithCors,
  normalizeBrand,
  optionsWithCors,
} from "@/lib/warranty-cors";
import type { DeviceWarranty } from "@/types/database";

export async function OPTIONS(request: Request) {
  return optionsWithCors(request);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tab = searchParams.get("tab") === "order" ? "order" : "warranty";
    const rawQuery = (searchParams.get("q") || "").trim();
    const rawPhone = (searchParams.get("phone") || "").trim();
    const rawBrandParam = (searchParams.get("brand") || "").trim().toLowerCase();
    const filterBrand =
      rawBrandParam === "aivision" || rawBrandParam === "ai-vision"
        ? "aivision"
        : rawBrandParam === "sefort"
        ? "sefort"
        : null;

    if (!rawQuery) {
      return jsonWithCors(
        request,
        {
          error:
            tab === "order"
              ? "Vui lòng nhập Mã đơn hàng (hoặc Mã PO) và Số điện thoại đặt hàng."
              : "Vui lòng nhập hoặc quét mã UID trên tem thiết bị.",
        },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const upperCode = rawQuery.toUpperCase();

    // =========================================================================
    // TAB ĐƠN HÀNG: BẮT BUỘC KHỚP ĐỒNG THỜI (MÃ ĐƠN / MÃ PO) + (SĐT ĐẶT HÀNG)
    // =========================================================================
    if (tab === "order") {
      const cleanPhone = normalizePhone(rawPhone);
      if (!cleanPhone || cleanPhone.length < 9) {
        return jsonWithCors(
          request,
          {
            error:
              "Để bảo mật thông tin đơn hàng, vui lòng nhập đầy đủ Số điện thoại đặt hàng đi kèm Mã đơn / Mã PO.",
          },
          { status: 400 }
        );
      }

      // Chỉ Admin đang đăng nhập mới được thấy giá bán khi tra cứu; khách/thợ/người ngoài khóa tuyệt đối
      let isAdminViewer = false;
      try {
        isAdminViewer = Boolean(await requireAdmin());
      } catch {
        isAdminViewer = false;
      }

      const NON_PRODUCT_LOOKUP_RE =
        /^(thuế\s*gtgt|thuế\s*vat|\bvat\b|công\s*nợ\s*cũ|chiết\s*khấu|giảm\s*giá)|thuế\s*gtgt|\(\s*vat\b/i;

      const cleanShortDesc = (raw: string | null | undefined): string | null => {
        if (!raw) return null;
        const cleaned = raw
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 240);
        return cleaned || null;
      };

      const [{ data: orders }, { data: batchRows }] = await Promise.all([
        supabase
          .from("orders")
          .select(
            "id, order_code, customer_name, phone, province, district, ward, payment_method, subtotal, discount_amount, shipping_fee, total_amount, voucher_code, shipping_carrier, tracking_code, status, created_at, items:order_items(id, product_id, product_name, variant_name, quantity, unit_price, is_addon)"
          )
          .ilike("order_code", upperCode)
          .eq("phone", cleanPhone)
          .neq("status", "void")
          .order("created_at", { ascending: false })
          .limit(10),
        // Đơn sỉ / dự án theo mã PO + đúng SĐT đặt hàng (khi chưa tạo đơn trong bảng orders)
        supabase
          .from("device_warranties")
          .select("*")
          .or(`note.ilike.${rawQuery},note.ilike.${rawQuery} |%`)
          .eq("phone", cleanPhone)
          .neq("status", "void")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

      const matchedOrders = orders || [];
      const matchedOrderIds = matchedOrders.map((o) => o.id);
      const matchedOrderCodes = new Set(
        matchedOrders.map((o) => String(o.order_code || "").toUpperCase())
      );

      // Khi đơn hàng đã xác thực khớp đúng (Mã đơn/PO + SĐT), tự động kéo kèm các thiết bị UID thuộc đơn/PO đó
      let orderLinkedDevices: DeviceWarranty[] = [];
      if (matchedOrderIds.length > 0) {
        const orParts = [
          `order_id.in.(${matchedOrderIds.join(",")})`,
          `note.ilike.${rawQuery}`,
          `note.ilike.${rawQuery} |%`,
        ];
        const { data: linkedDevRows } = await supabase
          .from("device_warranties")
          .select("*")
          .or(orParts.join(","))
          .neq("status", "void")
          .order("created_at", { ascending: false })
          .limit(150);

        orderLinkedDevices = (linkedDevRows || []) as DeviceWarranty[];
      }

      // Gộp toàn bộ thiết bị cần enrich ảnh / mô tả / slug từ products & uid_sku_catalog
      const allDevicesForEnrich: DeviceWarranty[] = [
        ...orderLinkedDevices,
        ...((batchRows || []) as DeviceWarranty[]),
      ];
      const deviceMetaMap = await resolveWarrantyProductsMap(allDevicesForEnrich);

      // Lấy thông tin sản phẩm (ảnh, mô tả, slug) cho từng dòng order_items
      const itemProductIds = new Set<string>();
      const itemSkuTokens = new Set<string>();
      for (const o of matchedOrders) {
        const rawItems = Array.isArray(o.items) ? o.items : [];
        for (const it of rawItems) {
          if (it.product_id) itemProductIds.add(it.product_id);
          const m = String(it.product_name || "").match(/\[([A-Za-z0-9._-]+)\]/);
          if (m) itemSkuTokens.add(m[1].toUpperCase());
        }
      }

      const prodById = new Map<
        string,
        { slug: string; sku: string; description: string | null; image_url: string | null }
      >();
      const prodBySku = new Map<
        string,
        { slug: string; sku: string; description: string | null; image_url: string | null }
      >();

      const [prodByIdRes, prodBySkuRes] = await Promise.all([
        itemProductIds.size > 0
          ? supabase
              .from("products")
              .select("id, sku, slug, description, images_json")
              .in("id", Array.from(itemProductIds))
          : Promise.resolve({ data: [] }),
        itemSkuTokens.size > 0
          ? supabase
              .from("products")
              .select("id, sku, slug, description, images_json")
              .limit(1000)
          : Promise.resolve({ data: [] }),
      ]);

      for (const p of [...(prodByIdRes.data || []), ...(prodBySkuRes.data || [])]) {
        const imgs = Array.isArray(p.images_json) ? (p.images_json as string[]) : [];
        const info = {
          slug: p.slug,
          sku: p.sku,
          description: cleanShortDesc(p.description),
          image_url: imgs[0] || null,
        };
        prodById.set(p.id, info);
        if (p.sku) prodBySku.set(String(p.sku).trim().toUpperCase(), info);
      }

      // Dự phòng ảnh/mô tả từ chính các thiết bị UID thuộc đơn hàng (cho hàng OEM / Danh mục SKU Tem)
      const deviceMetaByProductName = new Map<
        string,
        { image_url: string | null; description: string | null; slug: string | null }
      >();
      for (const d of allDevicesForEnrich) {
        const m = deviceMetaMap.get(d.id);
        const key = String(d.product_name || "").trim().toLowerCase();
        if (key && !deviceMetaByProductName.has(key)) {
          deviceMetaByProductName.set(key, {
            image_url: m?.product_image_url || d.product_image_url || null,
            description: m?.product_description || cleanShortDesc(d.product_description),
            slug: m?.product_slug || null,
          });
        }
      }

      const safeOrders = matchedOrders.map((o) => {
        const rawItems = Array.isArray(o.items) ? o.items : [];
        const orderCodeUpper = String(o.order_code || "").toUpperCase();

        // Lọc bỏ các dòng kế toán/thuế (Thuế GTGT, VAT, Công nợ cũ...) khỏi danh sách sản phẩm phía tra cứu khách hàng
        const visibleItems = rawItems.filter(
          (it) => !NON_PRODUCT_LOOKUP_RE.test(String(it.product_name || "").trim())
        );

        // Gắn danh sách thiết bị UID thuộc đúng đơn hàng này
        const seenDeviceIds = new Set<string>();
        const attachedDevices = orderLinkedDevices
          .filter((d) => {
            if (seenDeviceIds.has(d.id)) return false;
            const poPart = String(d.note || "")
              .split(" | ")[0]
              .trim()
              .toUpperCase();
            const matchesOrder =
              d.order_id === o.id || (Boolean(orderCodeUpper) && poPart === orderCodeUpper);
            if (matchesOrder) seenDeviceIds.add(d.id);
            return matchesOrder;
          })
          .map((d) => {
            const rem = calculateWarrantyRemaining(
              d.expires_at,
              d.status,
              d.auto_activate_at
            );
            const meta = deviceMetaMap.get(d.id);
            return {
              id: d.id,
              uid: d.uid,
              product_name: d.product_name,
              brand: meta?.brand || d.brand || "iohome",
              product_image_url: meta?.product_image_url || null,
              product_description: meta?.product_description || null,
              product_slug: meta?.product_slug || null,
              warranty_months: d.warranty_months,
              activated_at: d.activated_at,
              expires_at: d.expires_at,
              status: d.status,
              remaining_label: rem.label,
            };
          });

        return {
          id: o.id,
          order_code: o.order_code,
          customer_name: maskCustomerName(o.customer_name),
          phone: maskPhoneStrict(o.phone),
          province: o.province || "",
          district: o.district || "",
          ward: o.ward || "",
          payment_method: o.payment_method,
          shipping_carrier: o.shipping_carrier,
          tracking_code: o.tracking_code,
          status: o.status,
          created_at: o.created_at,
          // Khóa hoàn toàn giá bán cho mọi đối tượng không phải Admin
          total_amount: isAdminViewer ? Number(o.total_amount || 0) : null,
          items: visibleItems.map((it) => {
            const skuMatch = String(it.product_name || "").match(/\[([A-Za-z0-9._-]+)\]/);
            const webProd =
              (it.product_id ? prodById.get(it.product_id) : undefined) ||
              (skuMatch ? prodBySku.get(skuMatch[1].toUpperCase()) : undefined);
            const fallbackDev = deviceMetaByProductName.get(
              String(it.product_name || "").trim().toLowerCase()
            );
            return {
              id: it.id,
              product_name: it.product_name,
              variant_name: it.variant_name,
              quantity: it.quantity,
              unit_price: isAdminViewer ? Number(it.unit_price || 0) : null,
              product_image_url:
                webProd?.image_url || fallbackDev?.image_url || null,
              product_description:
                webProd?.description || fallbackDev?.description || null,
              product_slug: webProd?.slug || fallbackDev?.slug || null,
            };
          }),
          devices: attachedDevices,
        };
      });

      // Gom nhóm thiết bị theo đúng mã PO khớp (CHỈ hiện riêng nếu mã PO chưa nằm trong orders để tránh lặp 2 thẻ)
      const batchMap = new Map<
        string,
        {
          po_code: string;
          customer_name: string;
          phone: string;
          sold_at: string;
          devices: {
            id: string;
            uid: string;
            product_name: string;
            brand: string;
            product_image_url: string | null;
            product_description: string | null;
            product_slug: string | null;
            warranty_months: number;
            activated_at: string;
            expires_at: string;
            status: string;
            remaining_label: string;
          }[];
        }
      >();

      for (const row of (batchRows || []) as DeviceWarranty[]) {
        const poPart = String(row.note || "")
          .split(" | ")[0]
          .trim();
        if (!poPart || poPart.toUpperCase() !== upperCode) continue;
        if (matchedOrderCodes.has(poPart.toUpperCase())) continue;

        const key = `${poPart.toUpperCase()}__${row.phone || ""}`;
        let grp = batchMap.get(key);
        if (!grp) {
          grp = {
            po_code: poPart,
            customer_name: maskCustomerName(row.customer_name),
            phone: row.phone ? maskPhoneStrict(row.phone) : "",
            sold_at: row.sold_at || row.created_at,
            devices: [],
          };
          batchMap.set(key, grp);
        }
        const rem = calculateWarrantyRemaining(
          row.expires_at,
          row.status,
          row.auto_activate_at
        );
        const meta = deviceMetaMap.get(row.id);
        grp.devices.push({
          id: row.id,
          uid: row.uid,
          product_name: row.product_name,
          brand: meta?.brand || row.brand || "iohome",
          product_image_url: meta?.product_image_url || null,
          product_description: meta?.product_description || null,
          product_slug: meta?.product_slug || null,
          warranty_months: row.warranty_months,
          activated_at: row.activated_at,
          expires_at: row.expires_at,
          status: row.status,
          remaining_label: rem.label,
        });
      }

      return jsonWithCors(request, {
        can_view_prices: isAdminViewer,
        orders: safeOrders,
        po_orders: Array.from(batchMap.values()),
      });
    }

    // =========================================================================
    // TAB BẢO HÀNH UID: CHỈ TRA BẰNG MÃ UID (KHÔNG CHO TRA TỰ DO BẰNG SĐT / PO)
    // =========================================================================
    const digitsOnly = rawQuery.replace(/[\s.\-()+]/g, "");
    if (/^\d{8,13}$/.test(digitsOnly)) {
      return jsonWithCors(
        request,
        {
          error:
            "Để bảo mật thông tin khách hàng, mục Tra cứu BH chỉ hỗ trợ tra theo Mã UID trên tem thiết bị. Nếu muốn tra theo Mã đơn/PO, vui lòng chuyển sang tab Đơn hàng và nhập kèm SĐT.",
        },
        { status: 400 }
      );
    }

    // Tự động kích hoạt các thiết bị đã quá hạn 7 ngày chờ trước khi trả kết quả tra cứu
    await autoActivateDueWarranties(rawQuery);

    const canonUid = canonicalizeUid(rawQuery);
    const rawUid = stripUidDashes(rawQuery);
    const orFilters = [
      `uid.ilike.${upperCode}`,
      `uid.ilike.${canonUid}`,
      `uid.ilike.${rawUid}`,
    ];

    let queryBuilder = supabase
      .from("device_warranties")
      .select("*")
      .or(orFilters.join(","))
      .order("created_at", { ascending: false })
      .limit(5);

    if (filterBrand) {
      queryBuilder = queryBuilder.eq("brand", normalizeBrand(filterBrand));
    }

    const { data: warranties } = await queryBuilder;
    const warrantyList = (warranties || []) as DeviceWarranty[];

    const productMetaMap = await resolveWarrantyProductsMap(warrantyList);

    const phoneSet = new Set<string>();
    for (const w of warrantyList) {
      if (w.phone) phoneSet.add(normalizePhone(w.phone));
    }

    // Truy vấn lịch sử phiếu dịch vụ (CHỈ lấy trường công khai, ẨN hoàn toàn internal_note)
    let tickets: {
      id: string;
      ticket_code: string;
      type: string;
      uids_json: string[];
      issue_description: string | null;
      resolution_note: string | null;
      technician_name: string | null;
      scheduled_at: string | null;
      completed_at: string | null;
      status: string;
      before_images_json: string[];
      after_images_json: string[];
      created_at: string;
    }[] = [];

    if (warrantyList.length > 0 && phoneSet.size > 0) {
      const phonesArr = Array.from(phoneSet).filter(Boolean);
      if (phonesArr.length > 0) {
        const { data: ticketRows } = await supabase
          .from("service_tickets")
          .select(
            "id, ticket_code, type, uids_json, issue_description, resolution_note, technician_name, scheduled_at, completed_at, status, before_images_json, after_images_json, created_at"
          )
          .in("phone", phonesArr)
          .neq("status", "cancelled")
          .order("completed_at", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false })
          .limit(50);

        tickets = (ticketRows || []) as typeof tickets;
      }
    }

    const enriched = warrantyList.map((w) => {
      const relatedUids = [w.uid, w.replaced_from_uid, w.replaced_by_uid].filter(
        Boolean
      ) as string[];
      const history = tickets.filter((t) => {
        const tUids = Array.isArray(t.uids_json) ? t.uids_json : [];
        return tUids.some((u) =>
          relatedUids.some(
            (r) => stripUidDashes(r) === stripUidDashes(String(u))
          )
        );
      });

      const meta = productMetaMap.get(w.id);

      return {
        id: w.id,
        uid: w.uid,
        brand: meta?.brand || w.brand || "iohome",
        product_name: w.product_name,
        product_description: meta?.product_description || null,
        product_image_url: meta?.product_image_url || null,
        product_slug: meta?.product_slug || null,
        // Che mờ tên & che chặt SĐT (chỉ hiện 2 số đầu + 2 số cuối), KHÔNG trả địa chỉ/email
        customer_name: maskCustomerName(w.customer_name),
        phone: w.phone ? maskPhoneStrict(w.phone) : "",
        warranty_months: w.warranty_months,
        activated_at: w.activated_at,
        expires_at: w.expires_at,
        sold_at: w.sold_at || null,
        auto_activate_at: w.auto_activate_at || null,
        activation_source: w.activation_source || "staff",
        status: w.status,
        replaced_by_uid: w.replaced_by_uid,
        replaced_from_uid: w.replaced_from_uid,
        remaining: calculateWarrantyRemaining(
          w.expires_at,
          w.status,
          w.auto_activate_at
        ),
        history,
      };
    });

    return jsonWithCors(request, { warranties: enriched });
  } catch (err) {
    console.error("[GET /api/lookup]", err);
    return jsonWithCors(
      request,
      { error: "Lỗi tra cứu dữ liệu, vui lòng thử lại." },
      { status: 500 }
    );
  }
}
