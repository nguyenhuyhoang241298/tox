import { FileQuestion } from 'lucide-react'
import { Link } from 'react-router'
import { ROUTES } from '@/shared/config'
import { Button, Card, CardContent } from '@/shared/ui'

/** Lượt không có hoặc không phải của người đang xem (server trả 404). */
export function AttemptNotFound() {
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-3 pt-6">
        <span className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-md">
          <FileQuestion className="size-6" strokeWidth={1.75} aria-hidden />
        </span>
        <h1 className="text-h2">Không tìm thấy lượt làm bài</h1>
        <p className="text-body text-muted-foreground">
          Đường dẫn này không còn đúng hoặc không phải lượt làm của bạn.
        </p>
        <Button asChild>
          <Link to={ROUTES.tests}>Về kho đề</Link>
        </Button>
      </CardContent>
    </Card>
  )
}
