import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { anchor } from '@fairgarden/procedure/lib/handbook/contents'
import type { Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { chapterOf, homesOf, type Home } from '@fairgarden/procedure/lib/handbook/placement'
import type { Crumb } from './Trail'

/** Whose documents a page is in, where they are another organization's: what it is called, and the start of its pages' addresses. */
export interface Theirs {
  name: string
  from: string
}

/** The document something is in, by the sidebar's word for it; under the name of whose it is, which has no page of its own. */
export const documentTrail = (place: Home['place'], theirs?: Theirs): Crumb[] => [
  ...(theirs ? [{ label: theirs.name }] : []),
  place === 'bylaws' ? { label: <Locale.NavBylaws />, href: `${theirs?.from ?? ''}/bylaws` } : { label: <Locale.NavPoliciesAndProcedures />, href: `${theirs?.from ?? ''}/procedures` },
]

/** And the article or chapter it is in, there. */
const partTrail = (handbook: Handbook, place: Home['place'], part: Id, theirs?: Theirs): Crumb[] => {
  const [document] = documentTrail(place, theirs).slice(-1)
  const parts = place === 'bylaws' ? handbook.bylaws.articles : handbook.pnp.chapters
  const title = parts.find(({ id }) => id === part)?.title
  return [...documentTrail(place, theirs), ...(title ? [{ label: title, href: `${document.href}#${anchor(place === 'bylaws' ? 'article' : 'chapter', part)}` }] : [])]
}

/** The pages over a rule: the document, and the article or chapter it is in. One in neither is found with the policies all the same. */
export const ruleTrail = (handbook: Handbook, id: Id, theirs?: Theirs): Crumb[] => {
  const home = homesOf(handbook).get(id)
  return home ? partTrail(handbook, home.place, home.part, theirs) : documentTrail('pnp', theirs)
}

/** The pages over a procedure. */
export const procedureTrail = (handbook: Handbook, id: Id, theirs?: Theirs): Crumb[] => {
  const chapter = chapterOf(handbook, id)
  return chapter ? partTrail(handbook, 'pnp', chapter.id, theirs) : documentTrail('pnp', theirs)
}
