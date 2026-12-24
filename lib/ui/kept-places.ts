'use client'

import { useEffect } from 'react'

/** The page an address is of, wherever on it that points. */
const pageAt = ({ pathname, search }: Location) => pathname + search

/**
 * Kept with a page by whoever leaves it for another, or for a place on it: the
 * part of it they were in, for Back. It is of that one entry in the history,
 * and of nothing else: see `DraftTabs`.
 */
const LEFT = 'fgLeftPart'

const withoutLeft = (state: unknown): unknown => {
  const { [LEFT]: _left, ...rest } = (state ?? {}) as Record<string, unknown>
  return rest
}

export const keepLeft = (part: string) => {
  const { history, location } = window
  // Before the router has started there is nothing of its own there to add to.
  if (history.state !== null) history.replaceState({ ...(history.state as object), [LEFT]: part }, '', location.href)
}

/** The part they left it from, if they have, and are back on it. */
export const leftHere = (): string | undefined => {
  const left = (window.history.state as Record<string, unknown> | null)?.[LEFT]
  return typeof left === 'string' ? left : undefined
}

/** For a page that was asked for again: it is as it was the first time. */
export const forgetLeft = () => {
  if (leftHere() !== undefined) window.history.replaceState(withoutLeft(window.history.state), '', window.location.href)
}

/** What the router has kept for the page they are on, unless they are at a place on it that it has not heard of. */
const keptNow = () => (window.history.state === null ? undefined : { page: pageAt(window.location), state: window.history.state as unknown })

/**
 * So that Back works to a place on a page. A link to one is the browser's own
 * to follow, whoever drew it: a list of contents, a button, a line of a
 * summary. The router is not asked, so what is kept in the history for that
 * place says nothing of which page it is on, and Back to it from another page
 * would change the address and leave the other page there. It is given what
 * the router kept for the page they followed it from, which is the same page.
 *
 * The router is not told of the address as well, by `history.replaceState`
 * with nothing kept, which is what its docs have: it would call off whatever
 * else is on its way, a page or what a form was sent for. So the place goes
 * from the address once something on the page is saved.
 */
export const useKeptPlaces = (/** The page they are on, by its route. */ page: string) => {
  useEffect(() => {
    // As the page arrives, for a place that no link led to, such as one typed into the address; and again at a press, for what has changed since.
    let kept = keptNow()
    const pressed = () => {
      kept = keptNow() ?? kept
    }
    const placed = () => {
      const { history, location } = window
      if (history.state === null && kept?.page === pageAt(location)) history.replaceState(withoutLeft(kept.state), '', location.href)
    }
    // Before anything the press does.
    window.addEventListener('click', pressed, true)
    window.addEventListener('hashchange', placed)
    return () => {
      window.removeEventListener('click', pressed, true)
      window.removeEventListener('hashchange', placed)
    }
  }, [page])
}
