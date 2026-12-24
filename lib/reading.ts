import { cache } from 'react'
import { inForce } from './documents.ts'
import { followedBy } from './parents.ts'

/**
 * The documents, worked out once for a request, for whatever on a page only
 * reads them: the frame around it, its contents and the page itself each ask.
 * Never for anything that changes what it is given.
 */
export const inForceHere = cache(inForce)

/** The same, of the organizations this one follows. The site is `viewerOf`'s, which is one for the whole request too. */
export const followedHere = cache(followedBy)
