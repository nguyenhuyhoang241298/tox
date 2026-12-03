import { toErrorNotice } from '@/entities/session'
import { useActionNotice } from '@/shared/lib'
import { ADDED_MESSAGE, toAddPasskeyErrorMessage } from './messages'
import { useAddPasskey } from './use-passkeys'

/**
 * Luồng "thêm passkey" dùng chung cho khối Passkey và lời mời: chống gửi hai lần, câu báo thành công/lỗi
 * (hủy hộp thoại thì im lặng, phiên không fresh thì mời đăng nhập lại). `add` trả `true` khi thêm xong.
 */
export function useAddPasskeyAction({
  announce,
  notices,
}: {
  announce: boolean
  /** Dùng chung câu báo với các thao tác khác của card (mỗi lần chạy xóa câu báo cũ); bỏ trống thì có câu báo riêng. */
  notices?: ReturnType<typeof useActionNotice>
}) {
  const addPasskey = useAddPasskey()
  const own = useActionNotice()
  const { notice, run } = notices ?? own

  function add() {
    return run('add', () => addPasskey.mutateAsync(), {
      done: announce ? ADDED_MESSAGE : undefined,
      onError: (err) => {
        const text = toAddPasskeyErrorMessage(err)
        return text === null ? null : toErrorNotice(err, text)
      },
    })
  }

  return { add, notice, isPending: addPasskey.isPending }
}
