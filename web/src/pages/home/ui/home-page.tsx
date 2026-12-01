import { ArrowRight, BookOpen, Headphones } from 'lucide-react'
import { Link } from 'react-router'
import { useSession, useSignOut } from '@/entities/session'
import { ROUTES } from '@/shared/config'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/shared/ui'

/** Home for logged-in learners (route "/"). Logged-out visitors see the landing page. */
export function HomePage() {
  const { user, refetch } = useSession()
  const signOut = useSignOut()

  async function onSignOut() {
    try {
      await signOut.mutateAsync()
    } catch {
      // Lỗi mạng: vẫn đăng nhập, người dùng bấm lại được (nút mở khóa khi mutation kết thúc)
      return
    }
    // Better Auth tự cập nhật session sau signOut; refetch để chắc chắn "/" chuyển sang landing
    await refetch()
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-8 md:py-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-display">TOX</h1>
        <p className="text-body-lg text-muted-foreground">
          Xin chào, {user?.name ?? 'bạn'}!
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Làm đề như thi thật</CardTitle>
          <CardDescription>
            200 câu trong 120 phút, xem điểm ước tính và giải thích chi tiết
            từng câu.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="text-body flex flex-col gap-3">
            <li className="flex items-center gap-3">
              <Headphones
                className="text-primary size-6 shrink-0"
                strokeWidth={1.75}
                aria-hidden
              />
              Listening: Part 1–4, 100 câu
            </li>
            <li className="flex items-center gap-3">
              <BookOpen
                className="text-primary size-6 shrink-0"
                strokeWidth={1.75}
                aria-hidden
              />
              Reading: Part 5–7, 100 câu
            </li>
          </ul>
        </CardContent>
        <CardFooter>
          <Button asChild>
            <Link to={ROUTES.tests}>
              Vào kho đề
              <ArrowRight strokeWidth={1.75} aria-hidden />
            </Link>
          </Button>
          <Button
            variant="ghost"
            onClick={onSignOut}
            disabled={signOut.isPending}
          >
            {signOut.isPending ? 'Đang đăng xuất…' : 'Đăng xuất'}
          </Button>
        </CardFooter>
      </Card>
    </main>
  )
}
