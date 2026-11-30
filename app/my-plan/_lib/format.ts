/**
 * Các hàm định dạng cho giao diện `/my-plan`.
 *
 * Site Việt Nam không công bố giá bán nên trang này chỉ còn định dạng
 * các đại lượng vật lý (kWh, kWp). Các helper tiền tệ (`formatGBP`,
 * `formatNGN`) đã được xoá cùng với bảng giá tạm tính; nếu sau này cần
 * hiển thị tiền, hãy thêm một helper rõ ràng theo đơn vị đã được duyệt
 * thay vì khôi phục ký hiệu ₦.
 *
 * Thêm `tabular-nums` ở phía component để các cột số có độ rộng ổn định.
 */

export function formatKwh(value: number): string {
  return Math.round(value).toLocaleString('vi-VN') + ' kWh'
}

export function formatKw(value: number): string {
  return value.toFixed(1) + ' kWp'
}