import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { catalogueApi } from '../../api/catalogue'
import type { Book } from '../../api/types'
import { AvailabilityPill } from '../../components/ui/AvailabilityPill'
import { Card } from '../../components/ui/Card'

const SHOWN = 4

/**
 * Other titles from the same category, for a reader whose first choice is out. It is an extra: while loading, on
 * failure or when the category holds nothing else, it shows nothing rather than getting in the way of the page.
 */
export function RelatedBooks({ book }: { book: Book }) {
  const categoryId = book.category.id
  const related = useQuery({
    queryKey: ['books', 'related', categoryId],
    // One more than is shown, because the book on screen is usually among the results.
    queryFn: () => catalogueApi.searchBooks({ categoryId, size: SHOWN + 1 }),
  })

  const others = related.data?.content.filter((other) => other.id !== book.id).slice(0, SHOWN) ?? []
  if (others.length === 0) return null

  return (
    <Card
      title={`More in ${book.category.name}`}
      className="mt-6"
      action={
        <Link to={`/catalogue?categoryId=${categoryId}`} className="text-sm font-medium text-brand-700 hover:underline">
          See all
        </Link>
      }
    >
      <ul className="divide-y divide-slate-100">
        {others.map((other) => (
          <li key={other.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
            <div className="text-sm">
              <Link to={`/catalogue/${other.id}`} className="font-medium text-slate-900 hover:underline">
                {other.title}
              </Link>
              <p className="text-slate-500">{other.author}</p>
            </div>
            <AvailabilityPill book={other} />
          </li>
        ))}
      </ul>
    </Card>
  )
}
