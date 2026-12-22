import type { ReactNode } from 'react'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { Handbook, Id, Readers } from '@fairgarden/procedure/lib/handbook/model'
import { readersIn } from '@fairgarden/procedure/lib/handbook/readers'
import { goesToRepository, inRepository } from '@fairgarden/procedure/lib/handbook/repository'
import { Note } from '@fairgarden/procedure/lib/ui/Page'

/** Where anyone reads it, after that they can. */
const WHERE: Record<Exclude<Readers, 'members'>, ReactNode> = {
  terms: <LocaleDrafts.ReadByTerms />,
  privacy: <LocaleDrafts.ReadByPrivacy />,
}

/** Whether anybody can read a policy where the documents are kept, whoever it is for: a public repository. */
const readThere = (handbook: Handbook, id: Id): boolean =>
  handbook.repository?.public === true && (inRepository(handbook, { kind: 'policies', id }) || goesToRepository(handbook))

/**
 * That anyone can read a policy once it is adopted, said while it is written:
 * what somebody has read cannot be taken back. Nothing over one that only the
 * organization's own people can, as most are.
 */
export function ReadBy({ handbook, id }: { handbook: Handbook; id: Id }) {
  const readers = readersIn(handbook).get(id)
  if (readers && readers !== 'members') {
    return (
      <p>
        <strong>
          <LocaleDrafts.ReadByAnyone />
        </strong>{' '}
        {WHERE[readers]}
      </p>
    )
  }
  return readThere(handbook, id) ? (
    <Note>
      <LocaleDrafts.ReadByRepository />
    </Note>
  ) : null
}

/** The same in a few words, with the rest that was folded away: who can read it, whoever that is. */
export function ReadByShort({ readers }: { readers: Readers }) {
  return readers === 'terms' ? <LocaleDrafts.ReadersTerms /> : readers === 'privacy' ? <LocaleDrafts.ReadersPrivacy /> : <LocaleDrafts.ReadersMembers />
}

/** Before a rule is written, from questions or an example: which of what they write is for anyone. */
export function WillBeRead({ readers }: { readers: ReadonlySet<Readers> }) {
  if (!readers.has('terms') && !readers.has('privacy')) return null
  return (
    <Note>
      {readers.has('terms') ? <LocaleDrafts.WillBeReadTerms /> : null} {readers.has('privacy') ? <LocaleDrafts.WillBeReadPrivacy /> : null}
    </Note>
  )
}
