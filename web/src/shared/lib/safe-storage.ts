/** Đọc `localStorage`; storage bị chặn (chế độ riêng tư, tắt dữ liệu trang) thì coi như chưa có giá trị. */
export function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Ghi `localStorage`; không ném lỗi khi storage bị chặn hay đầy. */
export function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Bỏ qua: trạng thái trong component vẫn đúng trong phiên này
  }
}

/** Xóa một khóa `localStorage`; storage bị chặn thì bỏ qua. */
export function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // Bỏ qua như writeStorage
  }
}
