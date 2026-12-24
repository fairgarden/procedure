import type { ReactNode } from 'react'
import { PreviewCardTrigger } from '@fairgarden/design/overlays/preview-card'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { gistOf } from '@fairgarden/procedure/lib/handbook/citing'
import type { Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { homesOf, type Home } from '@fairgarden/procedure/lib/handbook/placement'
import { Link } from '@fairgarden/procedure/lib/link'
import type { Cited } from './Citations'
import { ProcedureReference, Reference } from './Reference'

type Kind = 'policies' | 'procedures'

/**
 * What each thing cited on a page is, worked out once: a long document cites
 * the same rule again and again, and what is one object here is sent to the
 * browser once.
 */
const known = new WeakMap<Handbook, { homes: Map<Id, Home>; cited: Map<string, Cited> }>()

const citedIn = (handbook: Handbook, kind: Kind, id: Id, theirs: string | undefined, read: boolean): Cited => {
  const kept = known.get(handbook) ?? { homes: homesOf(handbook), cited: new Map<string, Cited>() }
  known.set(handbook, kept)
  const key = `${kind}/${id}/${read}/${theirs ?? ''}`
  const before = kept.cited.get(key)
  if (before) return before
  const home = kind === 'policies' ? kept.homes.get(id) : undefined
  const { title } = handbook[kind][id]
  const cited: Cited = {
    title: (
      <>
        {kind === 'procedures' ? <ProcedureReference handbook={handbook} id={id} /> : <Reference home={home} />}
        {kind === 'procedures' || home ? ' · ' : null}
        {title}
      </>
    ),
    words: gistOf(handbook, kind, id, home, read),
    place: theirs ?? (home?.place === 'bylaws' ? <Locale.NavBylaws /> : <Locale.NavPoliciesAndProcedures />),
  }
  kept.cited.set(key, cited)
  return cited
}

/**
 * A rule or a procedure named somewhere else, with a link to it: an ordinary
 * link, which shows what it is a link to while a mouse rests on it. The card
 * is one for the whole page, in the frame: see `Citations`. What is not in
 * these documents is only a link.
 */
export function Citation({
  handbook,
  kind,
  id,
  href,
  theirs,
  read = false,
  muted = false,
  children,
}: {
  handbook: Handbook
  kind: Kind
  id: Id
  href: string
  /** Whose documents these are, where they are another organization's. */
  theirs?: string
  /** From the very words it is read from: the card says how they are read, and not the words again. */
  read?: boolean
  /** Beside words it is no part of. */
  muted?: boolean
  children: ReactNode
}) {
  if (!Object.hasOwn(handbook[kind], id)) return <Link href={href}>{children}</Link>
  return (
    <PreviewCardTrigger payload={citedIn(handbook, kind, id, theirs, read)} muted={muted} render={<Link href={href} />}>
      {children}
    </PreviewCardTrigger>
  )
}
