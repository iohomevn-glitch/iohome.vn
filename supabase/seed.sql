-- ============================================================================
-- IOHOME.VN - DỮ LIỆU MẪU CHUẨN (SEED DATA)
-- Chạy sau khi đã chạy supabase/schema.sql trong Supabase SQL Editor
-- ============================================================================

-- 1. CÀI ĐẶT CHUNG (1 dòng singleton id = 1)
INSERT INTO public.settings (
  id, hotline, zalo_url, address, flat_shipping_fee, freeship_threshold,
  flash_sale_end_at, bank_bin, bank_account, bank_owner, shipping_carrier_default
) VALUES (
  1,
  '03.88.99.77.86',
  'https://zalo.me/0788997738',
  '54 Đường số 9, Khu phố 6, P. Hiệp Bình Chánh, TP. Thủ Đức, TP. Hồ Chí Minh',
  30000,
  1000000,
  now() + interval '3 days',
  '970422',
  '0909686899',
  'CONG TY TNHH GIAI PHAP IOHOME',
  'manual'
)
ON CONFLICT (id) DO UPDATE SET
  flash_sale_end_at = EXCLUDED.flash_sale_end_at,
  updated_at = now();

-- 2. CÂY DANH MỤC 8 NHÓM CHUẨN SMARTHOME
-- 8 Danh mục cha
INSERT INTO public.categories (id, parent_id, name, slug, sort_order, show_on_home, is_active) VALUES
  ('10000000-0000-0000-0000-000000000001', NULL, 'Công tắc & Ổ cắm', 'cong-tac-o-cam', 1, true, true),
  ('10000000-0000-0000-0000-000000000002', NULL, 'Khóa cửa & Chuông hình', 'khoa-cua-chuong-hinh', 2, true, true),
  ('10000000-0000-0000-0000-000000000003', NULL, 'Camera & An ninh', 'camera-an-ninh', 3, true, true),
  ('10000000-0000-0000-0000-000000000004', NULL, 'Chiếu sáng & Quạt trần', 'chieu-sang-quat-tran', 4, true, true),
  ('10000000-0000-0000-0000-000000000005', NULL, 'Rèm động cơ', 'rem-dong-co', 5, true, true),
  ('10000000-0000-0000-0000-000000000006', NULL, 'CB & Điều khiển trung tâm', 'cb-dieu-khien-trung-tam', 6, true, true),
  ('10000000-0000-0000-0000-000000000007', NULL, 'Thiết bị mạng & Nguồn', 'thiet-bi-mang-nguon', 7, true, true),
  ('10000000-0000-0000-0000-000000000008', NULL, 'Các sản phẩm khác', 'cac-san-pham-khac', 8, true, true)
ON CONFLICT (slug) DO NOTHING;

-- Danh mục con nhóm 1: Công tắc & Ổ cắm
INSERT INTO public.categories (id, parent_id, name, slug, sort_order, show_on_home, is_active) VALUES
  ('10000000-0000-0000-0001-000000000001', '10000000-0000-0000-0000-000000000001', 'Công tắc kết nối Wi-Fi', 'cong-tac-ket-noi-wifi', 1, false, true),
  ('10000000-0000-0000-0001-000000000002', '10000000-0000-0000-0000-000000000001', 'Công tắc Zigbee', 'cong-tac-zigbee', 2, false, true),
  ('10000000-0000-0000-0001-000000000003', '10000000-0000-0000-0000-000000000001', 'Ổ cắm điện', 'o-cam-dien', 3, false, true)
ON CONFLICT (slug) DO NOTHING;

-- Danh mục con nhóm 2: Khóa cửa & Chuông hình
INSERT INTO public.categories (id, parent_id, name, slug, sort_order, show_on_home, is_active) VALUES
  ('10000000-0000-0000-0002-000000000001', '10000000-0000-0000-0000-000000000002', 'Thiết bị kiểm soát ra vào', 'thiet-bi-kiem-soat-ra-vao', 1, false, true),
  ('10000000-0000-0000-0002-000000000002', '10000000-0000-0000-0000-000000000002', 'Khóa khách sạn', 'khoa-khach-san', 2, false, true),
  ('10000000-0000-0000-0002-000000000003', '10000000-0000-0000-0000-000000000002', 'Khóa từ', 'khoa-tu', 3, false, true),
  ('10000000-0000-0000-0002-000000000004', '10000000-0000-0000-0000-000000000002', 'Khóa tự động', 'khoa-tu-dong', 4, false, true),
  ('10000000-0000-0000-0002-000000000005', '10000000-0000-0000-0000-000000000002', 'Khóa cửa kính', 'khoa-cua-kinh', 5, false, true),
  ('10000000-0000-0000-0002-000000000006', '10000000-0000-0000-0000-000000000002', 'Khóa cửa cổng', 'khoa-cua-cong', 6, false, true),
  ('10000000-0000-0000-0002-000000000007', '10000000-0000-0000-0000-000000000002', 'Khóa cửa gỗ', 'khoa-cua-go', 7, false, true),
  ('10000000-0000-0000-0002-000000000008', '10000000-0000-0000-0000-000000000002', 'Khóa cửa nhôm', 'khoa-cua-nhom', 8, false, true),
  ('10000000-0000-0000-0002-000000000009', '10000000-0000-0000-0000-000000000002', 'Chuông hình thông minh', 'chuong-hinh-thong-minh', 9, false, true)
ON CONFLICT (slug) DO NOTHING;

-- Danh mục con nhóm 3: Camera & An ninh
INSERT INTO public.categories (id, parent_id, name, slug, sort_order, show_on_home, is_active) VALUES
  ('10000000-0000-0000-0003-000000000001', '10000000-0000-0000-0000-000000000003', 'Camera AI VISION', 'camera-ai-vision', 1, false, true),
  ('10000000-0000-0000-0003-000000000002', '10000000-0000-0000-0000-000000000003', 'Camera trong nhà', 'camera-trong-nha', 2, false, true),
  ('10000000-0000-0000-0003-000000000003', '10000000-0000-0000-0000-000000000003', 'Camera ngoài trời', 'camera-ngoai-troi', 3, false, true),
  ('10000000-0000-0000-0003-000000000004', '10000000-0000-0000-0000-000000000003', 'Thiết bị báo trộm', 'thiet-bi-bao-trom', 4, false, true),
  ('10000000-0000-0000-0003-000000000005', '10000000-0000-0000-0000-000000000003', 'Thiết bị báo cháy', 'thiet-bi-bao-chay', 5, false, true),
  ('10000000-0000-0000-0003-000000000006', '10000000-0000-0000-0000-000000000003', 'Cảm biến thông minh', 'cam-bien-thong-minh', 6, false, true)
ON CONFLICT (slug) DO NOTHING;

-- Danh mục con nhóm 4: Chiếu sáng & Quạt trần
INSERT INTO public.categories (id, parent_id, name, slug, sort_order, show_on_home, is_active) VALUES
  ('10000000-0000-0000-0004-000000000001', '10000000-0000-0000-0000-000000000004', 'Đèn thông minh', 'den-thong-minh', 1, false, true),
  ('10000000-0000-0000-0004-000000000002', '10000000-0000-0000-0000-000000000004', 'Đèn LED', 'den-led', 2, false, true),
  ('10000000-0000-0000-0004-000000000003', '10000000-0000-0000-0000-000000000004', 'Đèn năng lượng mặt trời', 'den-nang-luong-mat-troi', 3, false, true),
  ('10000000-0000-0000-0004-000000000004', '10000000-0000-0000-0000-000000000004', 'Quạt trần trang trí', 'quat-tran-trang-tri', 4, false, true),
  ('10000000-0000-0000-0004-000000000005', '10000000-0000-0000-0000-000000000004', 'Quạt trần hiện đại', 'quat-tran-hien-dai', 5, false, true),
  ('10000000-0000-0000-0004-000000000006', '10000000-0000-0000-0000-000000000004', 'Quạt trần cổ điển', 'quat-tran-co-dien', 6, false, true),
  ('10000000-0000-0000-0004-000000000007', '10000000-0000-0000-0000-000000000004', 'Quạt trần cánh ẩn', 'quat-tran-canh-an', 7, false, true)
ON CONFLICT (slug) DO NOTHING;

-- Danh mục con nhóm 6: CB & Điều khiển trung tâm
INSERT INTO public.categories (id, parent_id, name, slug, sort_order, show_on_home, is_active) VALUES
  ('10000000-0000-0000-0006-000000000001', '10000000-0000-0000-0000-000000000006', 'CB thông minh', 'cb-thong-minh', 1, false, true),
  ('10000000-0000-0000-0006-000000000002', '10000000-0000-0000-0000-000000000006', 'Bộ điều khiển không dây', 'bo-dieu-khien-khong-day', 2, false, true),
  ('10000000-0000-0000-0006-000000000003', '10000000-0000-0000-0000-000000000006', 'Đồng hồ điện nước thông minh', 'dong-ho-dien-nuoc-thong-minh', 3, false, true)
ON CONFLICT (slug) DO NOTHING;

-- Danh mục con nhóm 7: Thiết bị mạng & Nguồn
INSERT INTO public.categories (id, parent_id, name, slug, sort_order, show_on_home, is_active) VALUES
  ('10000000-0000-0000-0007-000000000001', '10000000-0000-0000-0000-000000000007', 'Switch & POE, Thiết bị mạng', 'switch-poe-thiet-bi-mang', 1, false, true),
  ('10000000-0000-0000-0007-000000000002', '10000000-0000-0000-0000-000000000007', 'Nguồn', 'nguon', 2, false, true)
ON CONFLICT (slug) DO NOTHING;

-- 3. 6 SẢN PHẨM TUYA MẪU + BIẾN THỂ + 1 CẶP MUA KÈM DEAL SỐC (Công tắc Zigbee & Hub Zigbee)
INSERT INTO public.products (
  id, category_id, sku, name, slug, brand, connection_type, requires_hub,
  base_price, sale_price, weight_gram, warranty_months,
  description, specs_json, box_contents, install_notes, youtube_url,
  images_json, solution_tags, is_flash_sale, is_bestseller, is_new, is_freeship, is_active
) VALUES
(
  '20000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0001-000000000002',
  'IOH-SW-ZB01',
  'Công tắc cảm ứng thông minh Tuya Zigbee viền nhôm CNC chữ nhật',
  'cong-tac-cam-ung-tuya-zigbee-vien-nhom',
  'Tuya',
  'Zigbee',
  true,
  550000,
  429000,
  260,
  24,
  'Công tắc cảm ứng mặt kính cường lực chuẩn đế chữ nhật phổ thông tại Việt Nam (Sino, Panasonic). Kết nối sóng Zigbee 3.0 siêu ổn định, phản hồi tức thì dưới 0.2 giây, không làm nghẽn modem Wi-Fi khi lắp số lượng lớn. Hỗ trợ hẹn giờ, tạo ngữ cảnh thông minh trên ứng dụng Tuya / Smart Life và điều khiển giọng nói Google Assistant, Alexa.',
  '[{"label":"Chuẩn kết nối","value":"Zigbee 3.0 (Cần Hub Zigbee Tuya)"},{"label":"Điện áp hoạt động","value":"AC 100-240V, 50/60Hz"},{"label":"Công suất chịu tải","value":"600W/kênh (LED tối đa 200W)"},{"label":"Kích thước mặt","value":"120 x 72 x 34 mm (chuẩn đế chữ nhật VN)"},{"label":"Chất liệu","value":"Kính cường lực chống trầy + viền nhôm CNC"},{"label":"Ứng dụng","value":"Smart Life / Tuya Smart"}]'::jsonb,
  '1x Công tắc cảm ứng Tuya Zigbee, 2x Vít bắt đế âm, 1x Sách hướng dẫn tiếng Việt, 1x Tem bảo hành điện tử IOHOME',
  'Yêu cầu có dây trung tính (dây nguội N) tại đế âm. Nếu nhà cũ không có dây nguội, vui lòng chọn phiên bản Wi-Fi không dây nguội hoặc liên hệ kỹ thuật IOHOME khảo sát miễn phí.',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  '["/banner-smarthome-2030.svg","https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=900&q=80"]'::jsonb,
  ARRAY['cai-tao-nha-cu', 'phong-ngu-khach'],
  true, true, false, false, true
),
(
  '20000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0006-000000000002',
  'IOH-HUB-ZB01',
  'Bộ điều khiển trung tâm Hub Zigbee 3.0 Tuya LAN + Wi-Fi chính hãng',
  'hub-zigbee-3-0-tuya-lan-wifi',
  'Tuya',
  'LAN / PoE',
  false,
  650000,
  490000,
  180,
  24,
  'Bộ não trung tâm kết nối tối đa 128 thiết bị Zigbee 3.0 trong hệ sinh thái Tuya / Smart Life (công tắc, cảm biến cửa, cảm biến chuyển động, rèm động cơ...). Hỗ trợ cắm dây mạng LAN trực tiếp cho độ trễ thấp nhất và giữ ngữ cảnh hoạt động ngay cả khi mất Internet.',
  '[{"label":"Kết nối mạng","value":"Cổng LAN RJ45 + Wi-Fi 2.4GHz"},{"label":"Giao thức thiết bị","value":"Zigbee 3.0 (IEEE 802.15.4)"},{"label":"Số thiết bị tối đa","value":"Lên đến 128 thiết bị con"},{"label":"Nguồn cấp","value":"Micro USB / Type-C 5V-1A"},{"label":"Phạm vi phủ sóng","value":"30-50m không vật cản (hỗ trợ Mesh)"}]'::jsonb,
  '1x Hub Zigbee 3.0 Tuya, 1x Dây cáp LAN 1m, 1x Cáp nguồn USB + Cốc sạc 5V, 1x Hướng dẫn cài đặt tiếng Việt',
  'Đặt Hub tại vị trí trung tâm ngôi nhà, nên cắm dây mạng LAN vào router chính để hệ thống công tắc và cảm biến phản hồi ổn định 24/7.',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  '["https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=900&q=80","https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=900&q=80"]'::jsonb,
  ARRAY['cai-tao-nha-cu', 'an-ninh', 'phong-ngu-khach'],
  false, true, false, true, true
),
(
  '20000000-0000-0000-0000-000000000003',
  '10000000-0000-0000-0001-000000000001',
  'IOH-SW-WF01',
  'Công tắc thông minh Tuya Wi-Fi không cần dây nguội (Cải tạo nhà cũ)',
  'cong-tac-tuya-wifi-khong-can-day-nguoi',
  'Smart Life',
  'Wi-Fi',
  false,
  480000,
  369000,
  250,
  18,
  'Giải pháp nâng cấp nhà thông minh không cần đục tường kéo lại dây điện. Kết nối trực tiếp Wi-Fi 2.4GHz không cần mua thêm Hub trung tâm. Thay thế trực tiếp công tắc cơ truyền thống trong 10 phút.',
  '[{"label":"Chuẩn kết nối","value":"Wi-Fi 2.4GHz trực tiếp (Không cần Hub)"},{"label":"Đấu nối","value":"Chỉ cần 1 dây lửa L (không cần dây nguội N)"},{"label":"Công suất","value":"300W/nút (kèm tụ ổn định đèn LED nhỏ)"},{"label":"Mặt kính","value":"Cường lực bo viền 2.5D chống giật"}]'::jsonb,
  '1x Công tắc Wi-Fi không dây nguội, 1x Tụ chống nháy đèn LED, 2x Vít lắp đặt, 1x Sách hướng dẫn',
  'Nếu bóng đèn ở kênh L1 có công suất dưới 5W bị nháy nhẹ khi tắt, hãy đấu song song tụ chống nháy đi kèm vào hai đầu bóng đèn L1.',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  '["https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=900&q=80"]'::jsonb,
  ARRAY['cai-tao-nha-cu', 'phong-ngu-khach'],
  true, true, true, true, true
),
(
  '20000000-0000-0000-0000-000000000004',
  '10000000-0000-0000-0002-000000000007',
  'IOH-LK-T800',
  'Khóa cửa vân tay thông minh IOHOME T800 Wi-Fi 5 tính năng (Cửa gỗ / Nhôm)',
  'khoa-cua-van-tay-thong-minh-iohome-t800-wifi',
  'IOHOME',
  'Wi-Fi',
  false,
  4500000,
  3590000,
  2400,
  24,
  'Khóa thông minh 5 phương thức mở cửa: Vân tay sinh trắc học FPC siêu nhạy 0.3s, Mã số chống nhìn trộm, Thẻ từ NFC, Chìa cơ dự phòng và App Tuya Wi-Fi tạo mật khẩu 1 lần từ xa. Phù hợp nhà phố, chung cư và căn hộ dịch vụ cho thuê.',
  '[{"label":"Phương thức mở khóa","value":"Vân tay, Mã số, Thẻ từ, Chìa cơ, App Wi-Fi"},{"label":"Dung lượng lưu trữ","value":"100 vân tay, 100 thẻ từ, 100 mật khẩu"},{"label":"Nguồn điện","value":"4 pin AA Alkaline (dùng 8-12 tháng) + cổng USB-C kích nguồn"},{"label":"Độ dày đố cửa","value":"35mm - 80mm (cửa gỗ, cửa thép, cửa nhôm Xingfa)"}]'::jsonb,
  '1x Thân khóa trước & sau, 1x Ruột khóa Inox 304, 2x Thẻ từ, 2x Chìa cơ, 1x Bộ phụ kiện vít & dưỡng khoét cửa',
  'Hỗ trợ khảo sát & lắp đặt tận nơi trong 2 giờ tại TP.HCM và Hà Nội. Vui lòng chụp hình mép cửa gửi Zalo kỹ thuật để chọn đúng ruột khóa.',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  '["https://images.unsplash.com/photo-1558002038-bb0237f4e204?auto=format&fit=crop&w=900&q=80","https://images.unsplash.com/photo-1582139329536-e7284fece509?auto=format&fit=crop&w=900&q=80"]'::jsonb,
  ARRAY['an-ninh', 'nha-tro'],
  false, true, false, true, true
),
(
  '20000000-0000-0000-0000-000000000005',
  '10000000-0000-0000-0003-000000000001',
  'IOH-CAM-AIV3',
  'Camera AI VISION 3MP Ngoài Trời Quay Quét 360° Có Màu Ban Đêm IP66',
  'camera-ai-vision-3mp-ngoai-troi-360',
  'AI VISION',
  'Wi-Fi',
  false,
  1150000,
  790000,
  620,
  24,
  'Camera an ninh AI VISION độ phân giải 2K 3MP sắc nét, tích hợp AI nhận diện dáng người chính xác, tự động xoay theo đối tượng chuyển động và hú còi đèn chớp cảnh báo đột nhập. Đàm thoại 2 chiều to rõ, xem trực tiếp trên app Tuya / Smart Life.',
  '[{"label":"Độ phân giải","value":"3.0 Megapixel (2304 x 1296P Full Color)"},{"label":"Chuẩn chống nước","value":"IP66 chịu mưa nắng ngoài trời"},{"label":"Lưu trữ","value":"Thẻ nhớ MicroSD đến 128GB / Cloud Tuya"},{"label":"Tính năng AI","value":"Phát hiện người, bám theo chuyển động, còi hú báo động"},{"label":"Kết nối","value":"Wi-Fi 2.4GHz + cổng mạng LAN"}]'::jsonb,
  '1x Camera AI VISION 3MP, 1x Adapter nguồn chống nước 12V-1A, 1x Bộ chân đế & tắc kê, 1x Nắp chụp chống nước cổng LAN',
  'Nên lắp độ cao 2.8m - 3.5m tránh ngược sáng trực tiếp và dùng thẻ nhớ chuyên dụng tốc độ Class 10 trở lên.',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  '["https://images.unsplash.com/photo-1557597774-9d273605dfa9?auto=format&fit=crop&w=900&q=80"]'::jsonb,
  ARRAY['an-ninh', 'nha-tro'],
  true, true, true, false, true
),
(
  '20000000-0000-0000-0000-000000000006',
  '10000000-0000-0000-0006-000000000001',
  'IOH-CB-63A',
  'CB thông minh Wi-Fi Tuya 63A đo công suất điện năng & chống quá tải',
  'cb-thong-minh-wifi-tuya-63a-do-dien-nang',
  'Tuya',
  'Wi-Fi',
  false,
  720000,
  549000,
  290,
  12,
  'Aptomat thông minh gắn thanh ray tủ điện giúp bật/tắt nguồn điện từ xa, theo dõi chỉ số kWh tiêu thụ theo ngày/tháng cực chuẩn xác cho phòng trọ, căn hộ cho thuê, máy lạnh hoặc bình nóng lạnh. Tích hợp bảo vệ quá áp, thấp áp, quá dòng tự ngắt an toàn.',
  '[{"label":"Dòng tải định mức","value":"Điều chỉnh 1A - 63A trên app"},{"label":"Đo lường","value":"Điện áp (V), Dòng điện (A), Công suất (W), Điện năng (kWh)"},{"label":"Gắn tủ điện","value":"Thanh ray DIN 35mm tiêu chuẩn (1P+N)"},{"label":"Kết nối","value":"Wi-Fi 2.4GHz trực tiếp không cần Hub"}]'::jsonb,
  '1x CB thông minh Tuya 63A, 1x Sách hướng dẫn đấu nối tiếng Việt',
  'Đấu đúng cực L (dây nóng) và N (dây nguội) phía đầu vào IN và đầu ra OUT theo ký hiệu trên thân CB. Nên ngắt cầu dao tổng trước khi thi công.',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  '["https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=900&q=80"]'::jsonb,
  ARRAY['nha-tro', 'cai-tao-nha-cu'],
  false, false, true, true, true
)
ON CONFLICT (slug) DO NOTHING;

-- Phân loại (Variants) cho các sản phẩm
INSERT INTO public.product_variants (product_id, variant_name, sku, price, original_price, weight_gram, stock, image_url) VALUES
  ('20000000-0000-0000-0000-000000000001', '1 Nút - Trắng', 'IOH-SW-ZB01-1W', 429000, 550000, 250, 24, '/banner-smarthome-2030.svg'),
  ('20000000-0000-0000-0000-000000000001', '2 Nút - Trắng', 'IOH-SW-ZB01-2W', 459000, 580000, 260, 18, '/banner-smarthome-2030.svg'),
  ('20000000-0000-0000-0000-000000000001', '3 Nút - Đen', 'IOH-SW-ZB01-3B', 499000, 620000, 270, 4, 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=900&q=80'),
  ('20000000-0000-0000-0000-000000000002', 'Bản LAN + Wi-Fi (Khuyên dùng)', 'IOH-HUB-ZB01-LAN', 490000, 650000, 180, 32, 'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=900&q=80'),
  ('20000000-0000-0000-0000-000000000003', '1 Nút - Trắng', 'IOH-SW-WF01-1W', 369000, 480000, 240, 15, NULL),
  ('20000000-0000-0000-0000-000000000003', '2 Nút - Trắng', 'IOH-SW-WF01-2W', 399000, 510000, 250, 12, NULL),
  ('20000000-0000-0000-0000-000000000003', '3 Nút - Đen', 'IOH-SW-WF01-3B', 429000, 550000, 260, 3, NULL),
  ('20000000-0000-0000-0000-000000000004', 'Bản Cửa Gỗ (Đen viền đồng)', 'IOH-LK-T800-WOOD', 3590000, 4500000, 2400, 8, NULL),
  ('20000000-0000-0000-0000-000000000004', 'Bản Cửa Nhôm Xingfa (Đen mờ)', 'IOH-LK-T800-ALU', 3790000, 4700000, 2300, 5, NULL),
  ('20000000-0000-0000-0000-000000000005', 'Camera không thẻ nhớ', 'IOH-CAM-AIV3-0', 790000, 1150000, 620, 20, NULL),
  ('20000000-0000-0000-0000-000000000005', 'Kèm thẻ nhớ 64GB chính hãng', 'IOH-CAM-AIV3-64', 940000, 1320000, 630, 14, NULL),
  ('20000000-0000-0000-0000-000000000006', 'Bản 63A có đo điện năng', 'IOH-CB-63A-PM', 549000, 720000, 290, 22, NULL)
ON CONFLICT DO NOTHING;

-- Cặp Mua kèm Deal sốc: Công tắc Zigbee -> gợi ý mua kèm Hub Zigbee giá ưu đãi 390.000đ
INSERT INTO public.product_addons (main_product_id, addon_product_id, addon_price, is_active) VALUES
  ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 390000, true)
ON CONFLICT (main_product_id, addon_product_id) DO NOTHING;

-- 4. 2 BANNER KHUYẾN MÃI TRANG CHỦ
INSERT INTO public.banners (id, title, image_url, link_url, sort_order, is_active) VALUES
  (
    '30000000-0000-0000-0000-000000000001',
    'Nâng cấp Nhà Thông Minh Tuya - Không cần đục tường, lắp đặt trong 1 ngày',
    '/banner-smarthome-2030.svg',
    '/san-pham?tag=cai-tao-nha-cu',
    1,
    true
  ),
  (
    '30000000-0000-0000-0000-000000000002',
    'Combo An Ninh AI VISION & Khóa Vân Tay Thông Minh - Giảm đến 25%',
    'https://images.unsplash.com/photo-1557597774-9d273605dfa9?auto=format&fit=crop&w=1600&q=85',
    '/san-pham?tag=an-ninh',
    2,
    true
  )
ON CONFLICT (id) DO NOTHING;

-- 5. 3 VOUCHER BẤM 1 CHẠM
INSERT INTO public.vouchers (code, title, discount_type, discount_value, min_order, max_uses, used_count, show_on_product, expires_at, is_active) VALUES
  ('IOHOME50K', 'Giảm 50.000đ cho đơn từ 500K', 'fixed', 50000, 500000, 500, 12, true, now() + interval '60 days', true),
  ('SMART10', 'Giảm 10% đơn Smarthome từ 1 Triệu', 'percent', 10, 1000000, 300, 8, true, now() + interval '60 days', true),
  ('FREESHIP', 'Miễn phí vận chuyển đơn từ 300K', 'freeship', 0, 300000, 1000, 25, true, now() + interval '90 days', true)
ON CONFLICT (code) DO NOTHING;

-- 6. 4 TRANG CHÍNH SÁCH + 3 BÀI VIẾT BLOG HƯỚNG DẪN
INSERT INTO public.posts (id, type, title, slug, thumbnail_url, excerpt, content, related_product_ids_json, is_published) VALUES
  (
    '40000000-0000-0000-0000-000000000001',
    'policy',
    'Chính sách bảo hành điện tử UID',
    'bao-hanh',
    NULL,
    'Bảo hành điện tử minh bạch theo mã UID từng thiết bị, đổi mới 1-1 nhanh chóng tại IOHOME.VN.',
    E'## 1. Bảo hành điện tử theo mã UID\nMỗi thiết bị mua tại IOHOME.VN đều được dán tem mã UID riêng và kích hoạt bảo hành điện tử ngay khi bàn giao.\n\n## 2. Quyền lợi đổi mới 1-1\n- Đổi mới 1-1 trong thời gian cam kết với lỗi phần cứng từ nhà sản xuất.\n- Khi đổi mới 1-1 (Swap UID), thiết bị mới giữ nguyên thời hạn bảo hành còn lại và được liên kết lịch sử công khai tại trang Tra cứu bảo hành.\n\n## 3. Tra cứu mọi lúc\nKhách hàng có thể nhập mã UID hoặc số điện thoại tại mục **Tra cứu bảo hành** để xem thời hạn còn lại và lịch sử kỹ thuật kèm ảnh nghiệm thu.',
    '[]'::jsonb,
    true
  ),
  (
    '40000000-0000-0000-0000-000000000002',
    'policy',
    'Chính sách đổi trả & hoàn tiền',
    'doi-tra',
    NULL,
    'Hỗ trợ đổi trả trong 7 ngày nếu sản phẩm lỗi kỹ thuật hoặc không tương thích hạ tầng điện.',
    E'## 1. Điều kiện đổi trả trong 7 ngày\n- Sản phẩm còn nguyên tem UID, hộp phụ kiện đầy đủ và không rơi vỡ, cháy nổ do đấu sai điện áp.\n- Hỗ trợ đổi sang dòng không dây nguội nếu hạ tầng điện nhà khách không kéo được dây trung tính.\n\n## 2. Thời gian xử lý\nIOHOME.VN kiểm tra và hoàn tiền/đổi sản phẩm trong vòng 24-48 giờ làm việc kể từ khi nhận thiết bị.',
    '[]'::jsonb,
    true
  ),
  (
    '40000000-0000-0000-0000-000000000003',
    'policy',
    'Chính sách giao nhận & lắp đặt',
    'giao-nhan',
    NULL,
    'Giao hàng toàn quốc qua GHN/GHTK, miễn phí vận chuyển đơn từ 1.000.000đ và lắp đặt tận nơi.',
    E'## 1. Giao hàng toàn quốc\n- Giao nhanh nội thành 2-4 giờ; các tỉnh thành khác từ 2-4 ngày làm việc.\n- Đồng kiểm ngoại quan thiết bị trước khi thanh toán COD.\n\n## 2. Dịch vụ thi công lắp đặt\nĐội ngũ kỹ thuật IOHOME.VN hỗ trợ khảo sát, lắp đặt, cài đặt app Smart Life/Tuya và bàn giao phiếu nghiệm thu điện tử kèm hình ảnh thực tế.',
    '[]'::jsonb,
    true
  ),
  (
    '40000000-0000-0000-0000-000000000004',
    'policy',
    'Chính sách bảo mật thông tin',
    'bao-mat',
    NULL,
    'Cam kết bảo mật thông tin khách hàng, liên kết phiếu dịch vụ & phiếu thu tự động hết hạn sau 24 giờ.',
    E'## 1. Mục đích thu thập thông tin\nIOHOME.VN chỉ sử dụng họ tên, số điện thoại và địa chỉ để giao hàng, kích hoạt bảo hành UID và hỗ trợ kỹ thuật.\n\n## 2. Cơ chế link bảo mật 24 giờ\nToàn bộ liên kết Phiếu dịch vụ và Phiếu thu gửi qua Zalo/SMS đều có mã bảo mật riêng và tự động khóa sau **24 giờ** nhằm bảo vệ tối đa quyền riêng tư của khách hàng.',
    '[]'::jsonb,
    true
  ),
  (
    '40000000-0000-0000-0000-000000000011',
    'blog',
    'Nên chọn Công tắc Wi-Fi hay Công tắc Zigbee cho nhà ở tại Việt Nam?',
    'chon-cong-tac-wifi-hay-zigbee',
    '/banner-smarthome-2030.svg',
    'So sánh chi tiết độ ổn định, chi phí đầu tư và khả năng mở rộng giữa Wi-Fi trực tiếp và Zigbee 3.0 dùng Hub trung tâm.',
    E'Khi bắt đầu lắp nhà thông minh Tuya, câu hỏi phổ biến nhất là nên mua công tắc Wi-Fi hay công tắc Zigbee.\n\n## 1. Khi nào nên chọn Công tắc Wi-Fi?\n- Bạn chỉ muốn lắp thử 1-5 công tắc cho phòng khách, phòng ngủ.\n- Nhà cũ không có dây nguội và không muốn đầu tư thêm bộ Hub trung tâm.\n\n## 2. Khi nào nên chọn Công tắc Zigbee 3.0?\n- Lắp đồng bộ từ 6 công tắc trở lên hoặc kết hợp nhiều cảm biến chuyển động, cảm biến cửa.\n- Sóng Zigbee tạo mạng Mesh riêng, không làm chậm Wi-Fi gia đình và phản hồi cực nhanh.',
    '["20000000-0000-0000-0000-000000000001","20000000-0000-0000-0000-000000000002","20000000-0000-0000-0000-000000000003"]'::jsonb,
    true
  ),
  (
    '40000000-0000-0000-0000-000000000012',
    'blog',
    'Hướng dẫn tự lắp đặt công tắc thông minh không cần đục tường trong 15 phút',
    'huong-dan-lap-cong-tac-thong-minh-khong-duc-tuong',
    'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=900&q=80',
    'Các bước kiểm tra dây lửa - dây nguội, chọn đúng đế âm chữ nhật và cài đặt app Smart Life an toàn.',
    E'## Bước 1: Ngắt CB điện khu vực cần lắp\nLuôn dùng bút thử điện kiểm tra chắc chắn đã ngắt nguồn trước khi tháo mặt công tắc cũ.\n\n## Bước 2: Phân biệt dây lửa (L) và dây đèn (L1, L2, L3)\nVới nhà không có dây trung tính (N), hãy sử dụng công tắc Wi-Fi không dây nguội của IOHOME.\n\n## Bước 3: Kết nối ứng dụng Smart Life / Tuya\nGiữ nút cảm ứng 5 giây đến khi đèn LED nhấp nháy nhanh, mở ứng dụng Smart Life để thêm thiết bị tự động.',
    '["20000000-0000-0000-0000-000000000003","20000000-0000-0000-0000-000000000001"]'::jsonb,
    true
  ),
  (
    '40000000-0000-0000-0000-000000000013',
    'blog',
    'Giải pháp quản lý Nhà trọ & CHDV thông minh: Khóa vân tay + CB đo điện từ xa',
    'giai-phap-nha-tro-chdv-thong-minh',
    'https://images.unsplash.com/photo-1582139329536-e7284fece509?auto=format&fit=crop&w=900&q=80',
    'Tối ưu vận hành nhà trọ, căn hộ dịch vụ bằng khóa cấp mã từ xa, CB chốt số điện tự động và camera an ninh AI.',
    E'Chủ nhà trọ và căn hộ dịch vụ thường mất nhiều thời gian chốt điện nước và bàn giao chìa khóa.\n\n## Combo tối ưu từ IOHOME\n1. **Khóa vân tay T800 Wi-Fi:** Cấp mã mở cửa tạm thời cho khách xem phòng, xóa vân tay khi khách trả phòng.\n2. **CB thông minh 63A:** Xem chỉ số kWh theo thời gian thực ngay trên điện thoại.\n3. **Camera AI VISION:** Giám sát bãi xe, hành lang 24/7.\n\nTham khảo thêm hệ thống quản lý cho thuê chuyên sâu tại https://rental.iohome.vn.',
    '["20000000-0000-0000-0000-000000000004","20000000-0000-0000-0000-000000000006","20000000-0000-0000-0000-000000000005"]'::jsonb,
    true
  ),
  (
    '40000000-0000-0000-0000-000000000014',
    'blog',
    'Hướng dẫn tải, cài đặt & kết nối ứng dụng Smart Life / Tuya Smart chi tiết từ A–Z',
    'huong-dan-cai-app-smart-life-tuya',
    '/banner-smarthome-2030.svg',
    'Các bước cài app Smart Life hoặc Tuya Smart trên iPhone và Android, kết nối thiết bị Wi-Fi/Zigbee, tạo ngữ cảnh tự động và chia sẻ quyền điều khiển cho cả gia đình.',
    E'1. Tải ứng dụng Smart Life hoặc Tuya Smart trên App Store (iOS) / Google Play (Android).\n2. Đăng ký tài khoản bằng SĐT (+84) hoặc Email và tạo "Nhà của tôi" trong Quản lý nhà.\n3. Kết nối điện thoại vào Wi-Fi 2.4GHz, bật Bluetooth & Vị trí, giữ nút Reset thiết bị 5-7 giây đến khi đèn nhấp nháy nhanh.\n4. Bấm dấu "+" để thêm thiết bị Wi-Fi trực tiếp (hoặc thêm Hub Zigbee trước rồi thêm thiết bị Zigbee phụ).\n5. Vào mục Ngữ cảnh để hẹn giờ, tự động hóa và chia sẻ quyền điều khiển cho thành viên gia đình.',
    '["20000000-0000-0000-0000-000000000001","20000000-0000-0000-0000-000000000002","20000000-0000-0000-0000-000000000003"]'::jsonb,
    true
  )
ON CONFLICT (slug) DO NOTHING;

-- 7. ĐÁNH GIÁ MẪU ĐÃ DUYỆT
INSERT INTO public.reviews (product_id, customer_name, rating, comment, images_json, is_approved) VALUES
  (
    '20000000-0000-0000-0000-000000000001',
    'Nguyễn Minh Tuấn',
    5,
    'Mặt kính cực sang, bấm cảm ứng rất nhạy. Mua kèm Hub Zigbee được giảm ngay 100k, kỹ thuật IOHOME hướng dẫn cài ngữ cảnh về nhà tự bật đèn rất nhiệt tình!',
    '["/banner-smarthome-2030.svg"]'::jsonb,
    true
  ),
  (
    '20000000-0000-0000-0000-000000000001',
    'Trần Thảo Vy',
    5,
    'Lắp trọn bộ 12 công tắc cho chung cư Quận 7, phản hồi trên app gần như tức thì, đóng gói cẩn thận có tem bảo hành UID rõ ràng.',
    '[]'::jsonb,
    true
  ),
  (
    '20000000-0000-0000-0000-000000000004',
    'Lê Hoàng Nam',
    5,
    'Khóa chắc chắn, vân tay nhận rất nhanh. Thợ qua lắp gọn đẹp chưa tới 45 phút, có gửi biên bản nghiệm thu qua link Zalo rất chuyên nghiệp.',
    '["https://images.unsplash.com/photo-1558002038-bb0237f4e204?auto=format&fit=crop&w=600&q=80"]'::jsonb,
    true
  );

-- 8. 2 MÃ UID BẢO HÀNH MẪU (test ngay tại /tra-cuu?uid=IOH-2026-0001)
INSERT INTO public.device_warranties (
  id, uid, product_id, product_name, customer_name, phone, address,
  warranty_months, activated_at, expires_at, status, replaced_from_uid, note
) VALUES
  (
    '50000000-0000-0000-0000-000000000001',
    'IOH-2026-0001',
    '20000000-0000-0000-0000-000000000004',
    'Khóa cửa vân tay thông minh IOHOME T800 Wi-Fi (Bản Cửa Gỗ)',
    'Anh Trần Quốc Bảo',
    '0909123456',
    'Chung cư Sunrise City, Quận 7, TP.HCM',
    24,
    now() - interval '3 months',
    now() + interval '21 months',
    'active',
    NULL,
    'Kích hoạt tại công trình lắp đặt cửa chính căn hộ W1-1208'
  ),
  (
    '50000000-0000-0000-0000-000000000002',
    'IOH-2026-0002',
    '20000000-0000-0000-0000-000000000001',
    'Công tắc cảm ứng thông minh Tuya Zigbee viền nhôm (3 Nút - Đen)',
    'Anh Trần Quốc Bảo',
    '0909123456',
    'Chung cư Sunrise City, Quận 7, TP.HCM',
    24,
    now() - interval '6 months',
    now() + interval '18 months',
    'active',
    'IOH-2025-9988',
    'Đổi mới 1-1 từ mã cũ IOH-2025-9988, giữ nguyên thời hạn bảo hành còn lại'
  )
ON CONFLICT (uid) DO NOTHING;

-- 9. 1 PHIẾU DỊCH VỤ MẪU GẮN VỚI UID IOH-2026-0001 (kèm ảnh trước/sau & link 24h)
INSERT INTO public.service_tickets (
  id, ticket_code, public_token, link_expires_at, type, uids_json,
  customer_name, phone, address, issue_description, resolution_note, internal_note,
  technician_name, technician_phone, scheduled_at, completed_at, fee_amount, status,
  before_images_json, after_images_json
) VALUES (
  '60000000-0000-0000-0000-000000000001',
  'DV-2026-0001',
  'demo24hpublictoken0001',
  now() + interval '24 hours',
  'repair',
  '["IOH-2026-0001"]'::jsonb,
  'Anh Trần Quốc Bảo',
  '0909123456',
  'Chung cư Sunrise City, Quận 7, TP.HCM',
  'Khóa báo pin yếu sớm và chốt gió hơi cấn khung bao khi đóng nhẹ.',
  'Đã căn chỉnh lại miệng đón khóa trên khung cửa gỗ, vệ sinh tiếp điểm khay pin, thay mới bộ 4 pin Alkaline chính hãng và kiểm tra mở vân tay + App Wi-Fi hoạt động êm mượt.',
  'Ghi chú nội bộ: Khách dùng pin con thỏ trước đó nên chảy nước nhẹ, đã nhắc khách dùng pin Energizer/Panasonic Alkaline.',
  'Nguyễn Văn Kỹ Thuật',
  '0909888777',
  now() - interval '2 days',
  now() - interval '1 day',
  150000,
  'completed',
  '["https://images.unsplash.com/photo-1582139329536-e7284fece509?auto=format&fit=crop&w=800&q=80"]'::jsonb,
  '["https://images.unsplash.com/photo-1558002038-bb0237f4e204?auto=format&fit=crop&w=800&q=80"]'::jsonb
)
ON CONFLICT (ticket_code) DO NOTHING;

-- 10. 1 PHIẾU THU MẪU (link công khai: /phieu-thu/PT-2026-0001-demo24hreceipt0001)
INSERT INTO public.receipts (
  id, receipt_code, public_token, link_expires_at, ticket_id,
  customer_name, phone, address, items_json, total_amount,
  payment_method, status, note
) VALUES (
  '70000000-0000-0000-0000-000000000001',
  'PT-2026-0001',
  'demo24hreceipt0001',
  now() + interval '24 hours',
  '60000000-0000-0000-0000-000000000001',
  'Anh Trần Quốc Bảo',
  '0909123456',
  'Chung cư Sunrise City, Quận 7, TP.HCM',
  '[{"name":"Công căn chỉnh miệng khóa & bảo dưỡng tận nơi","qty":1,"unit_price":100000},{"name":"Bộ 4 viên pin Panasonic Alkaline chính hãng","qty":1,"unit_price":50000}]'::jsonb,
  150000,
  'vietqr',
  'unpaid',
  'Thu phí dịch vụ bảo dưỡng khóa theo phiếu DV-2026-0001'
)
ON CONFLICT (receipt_code) DO NOTHING;
