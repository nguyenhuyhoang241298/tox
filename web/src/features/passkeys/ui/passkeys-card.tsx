import { useState, type FormEvent } from 'react'
import { NoticeAlert, toErrorNotice, useSession } from '@/entities/session'
import {
  formatTimeAgo,
  isWebAuthnSupported,
  useActionNotice,
} from '@/shared/lib'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  LoadErrorAlert,
  Separator,
  Skeleton,
} from '@/shared/ui'
import {
  ADDED_MESSAGE,
  DELETED_MESSAGE,
  RENAMED_MESSAGE,
  toAddPasskeyErrorMessage,
  toDeletePasskeyErrorMessage,
  toRenamePasskeyErrorMessage,
  validatePasskeyName,
} from '../model/messages'
import {
  type Passkey,
  useAddPasskey,
  useDeletePasskey,
  usePasskeysQuery,
  usePendingDeleteIds,
  useRenamePasskey,
} from '../model/use-passkeys'

const SECURITY_PAGE = '/settings/security'
const NAME_FIELD_ID = 'passkey-name'

const createdDate = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** "Tạo 03/12/2026 · Dùng lần cuối 2 giờ trước" / "Tạo 03/12/2026 · Chưa dùng". */
function describeDates(passkey: Passkey): string {
  const used = passkey.lastUsedAt
    ? `Dùng lần cuối ${formatTimeAgo(passkey.lastUsedAt)}`
    : 'Chưa dùng'
  return `Tạo ${createdDate.format(passkey.createdAt)} · ${used}`
}

type Editing = { id: string; draft: string; error: string | null }

/** Khối "Passkey" trong Cài đặt › Bảo mật (AUTH-41): xem, thêm, đổi tên, xóa passkey. */
export function PasskeysCard() {
  const { user } = useSession()
  const passkeys = usePasskeysQuery(user?.id ?? null)
  const addPasskey = useAddPasskey()
  const renamePasskey = useRenamePasskey()
  const deletePasskey = useDeletePasskey()
  const pendingDeleteIds = usePendingDeleteIds()
  const { notice, run } = useActionNotice()
  const [editing, setEditing] = useState<Editing | null>(null)
  const supported = isWebAuthnSupported()

  function add() {
    void run('add', () => addPasskey.mutateAsync(), {
      done: ADDED_MESSAGE,
      onError: (err) => {
        const text = toAddPasskeyErrorMessage(err)
        return text === null ? null : toErrorNotice(err, text)
      },
    })
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing) return
    const error = validatePasskeyName(editing.draft)
    if (error) {
      setEditing({ ...editing, error })
      return
    }
    const { id } = editing
    const saved = await run(
      `rename:${id}`,
      () => renamePasskey.mutateAsync({ id, name: editing.draft.trim() }),
      {
        done: RENAMED_MESSAGE,
        onError: (err) => toErrorNotice(err, toRenamePasskeyErrorMessage(err)),
      },
    )
    if (saved) setEditing((current) => (current?.id === id ? null : current))
  }

  function remove(id: string) {
    void run(`delete:${id}`, () => deletePasskey.mutateAsync(id), {
      done: DELETED_MESSAGE,
      onError: (err) => toErrorNotice(err, toDeletePasskeyErrorMessage(err)),
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Passkey</CardTitle>
        <CardDescription>
          Đăng nhập bằng vân tay, khuôn mặt hoặc mã khóa màn hình thay cho mật
          khẩu.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <NoticeAlert notice={notice} reauthRedirectTo={SECURITY_PAGE} />

        {passkeys.isPending && <Skeleton className="h-12 w-full" />}

        {passkeys.isError && (
          <LoadErrorAlert
            onRetry={() => void passkeys.refetch()}
            retrying={passkeys.isFetching}
          >
            Không tải được danh sách passkey.
          </LoadErrorAlert>
        )}

        {passkeys.isSuccess && passkeys.data.length === 0 && (
          <p className="text-body text-muted-foreground">
            Chưa có passkey nào.
          </p>
        )}

        {passkeys.isSuccess && passkeys.data.length > 0 && (
          <ul className="flex flex-col">
            {passkeys.data.map((passkey, index) => {
              const deleting = pendingDeleteIds.includes(passkey.id)
              const isEditing = editing?.id === passkey.id
              return (
                <li key={passkey.id} className="flex flex-col">
                  {index > 0 && <Separator className="my-3" />}
                  {isEditing ? (
                    <form
                      noValidate
                      onSubmit={(event) => void saveName(event)}
                      className="flex flex-col gap-3"
                    >
                      <FormField
                        id={NAME_FIELD_ID}
                        label="Tên passkey"
                        error={editing.error ?? undefined}
                      >
                        <Input
                          autoFocus
                          value={editing.draft}
                          onChange={(event) =>
                            setEditing({
                              ...editing,
                              draft: event.target.value,
                              error: null,
                            })
                          }
                        />
                      </FormField>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="submit"
                          disabled={renamePasskey.isPending}
                        >
                          {renamePasskey.isPending ? 'Đang lưu…' : 'Lưu'}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => setEditing(null)}
                        >
                          Hủy
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="text-label truncate">
                          {passkey.name}
                        </span>
                        <span className="text-caption text-muted-foreground">
                          {describeDates(passkey)}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          disabled={deleting}
                          onClick={() =>
                            setEditing({
                              id: passkey.id,
                              draft: passkey.name,
                              error: null,
                            })
                          }
                        >
                          Đổi tên
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={deleting}
                          onClick={() => remove(passkey.id)}
                        >
                          {deleting ? 'Đang xóa…' : 'Xóa'}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {supported ? (
          <Button
            variant="secondary"
            className="self-start"
            disabled={addPasskey.isPending}
            onClick={add}
          >
            {addPasskey.isPending ? 'Đang thêm…' : 'Thêm passkey'}
          </Button>
        ) : (
          <p className="text-body text-muted-foreground">
            Trình duyệt này không hỗ trợ passkey.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
