import { ArrowLeft, Construction } from 'lucide-react'
import { Link } from 'react-router'
import { ROUTES } from '@/shared/config'
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
} from '@/shared/ui'

/**
 * Placeholder for features that are not built yet. Replace the route in
 * src/app/router.tsx with the real page when it ships.
 */
export function ComingSoonPage({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-4 py-12">
      <Card>
        <CardHeader className="gap-3">
          <span className="bg-warning-soft text-warning flex size-11 items-center justify-center rounded-md">
            <Construction className="size-6" strokeWidth={1.75} aria-hidden />
          </span>
          <Badge variant="warning">Sắp ra mắt</Badge>
          <h1 className="text-h1">{title}</h1>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardFooter>
          <Button asChild>
            <Link to={ROUTES.home}>
              <ArrowLeft strokeWidth={1.75} aria-hidden />
              Về trang chủ
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </main>
  )
}
