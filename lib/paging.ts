/** How long lists are read: a page at a time, by a `?page=` in the address, so any of them can be linked to. */

export interface Paging {
  page: number
  limit: number
  offset: number
}

export const pagesIn = (count: number, { limit }: Pick<Paging, 'limit'>): number => Math.max(1, Math.ceil(count / limit))

/** Which page an address asks for, of a list of `count`. One that asks for none, or for something else, gets the first; and for more than there are, the last. */
export const pagingOf = ({ page }: { page?: string | string[] }, limit: number, count: number): Paging => {
  const asked = typeof page === 'string' && /^[1-9]\d*$/.test(page) ? Number(page) : 1
  const there = Math.min(asked, pagesIn(count, { limit }))
  return { page: there, limit, offset: (there - 1) * limit }
}
