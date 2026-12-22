'use client'

import { Pagination } from '@fairgarden/design/navigation/pagination'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Link } from '@fairgarden/procedure/lib/link'

/** The way through a list that is read a page at a time, under it: nothing, where it is all on one. */
export function Pages({ path, page, count }: { /** The list's own, without the page. */ path: string; page: number; count: number }) {
  const label = useText(Locale.MorePages)
  if (count < 2) return null
  return (
    <Pagination
      aria-label={label}
      page={page}
      count={count}
      getHref={(to) => (to === 1 ? path : `${path}?page=${to}`)}
      renderLink={(href) => <Link href={href} />}
      previousLabel={<Locale.PagePrevious />}
      nextLabel={<Locale.PageNext />}
      pageLabel={(number) => <Locale.PageNumber number={number} />}
      statusText={(number, of) => <Locale.PageOf number={number} count={of} />}
    />
  )
}
