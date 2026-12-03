import { Button } from './button'
import { FormAlert } from './form-alert'

/** Báo không tải được dữ liệu của một card, kèm nút "Thử lại" (khóa khi đang tải lại). */
export function LoadErrorAlert({
  children,
  onRetry,
  retrying,
}: {
  children: string
  onRetry: () => void
  retrying: boolean
}) {
  return (
    <FormAlert
      action={
        <Button
          variant="link"
          className="h-auto p-0"
          onClick={onRetry}
          disabled={retrying}
        >
          Thử lại
        </Button>
      }
    >
      {children}
    </FormAlert>
  )
}
