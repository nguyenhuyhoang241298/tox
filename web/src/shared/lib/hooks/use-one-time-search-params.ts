import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

/**
 * Đọc các tham số URL một lần lúc mount rồi xóa chúng (và `alsoRemove`) khỏi URL, giữ tham số khác. Dùng cho kết quả
 * chuyển trang về (vd. `?error=` của Google): tải lại trang không hiện lại thông báo cũ.
 */
export function useOneTimeSearchParams<K extends string>(
  keys: readonly K[],
  alsoRemove: readonly string[] = [],
): Record<K, string | null> {
  const [searchParams, setSearchParams] = useSearchParams()
  const [values] = useState(
    () =>
      Object.fromEntries(keys.map((k) => [k, searchParams.get(k)])) as Record<
        K,
        string | null
      >,
  )
  const present = [...keys, ...alsoRemove].some((k) => searchParams.has(k))
  useEffect(() => {
    if (!present) return
    setSearchParams(
      (params) => {
        for (const k of [...keys, ...alsoRemove]) params.delete(k)
        return params
      },
      { replace: true },
    )
    // Chạy một lần khi có tham số cần xóa; `keys`/`alsoRemove` thường là mảng viết tại chỗ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [present, setSearchParams])
  return values
}
