import { concerning } from './affiliates.ts'
import { bindingsIn, bindingsOn, isBinding, lastSigned, policiesHeldTo, type BindingPolicy } from './bindings.ts'
import { policyText } from './english.ts'
import { digestOf, sha256Of } from './files.ts'
import { ownPoliciesIn, partsOf, policiesIn, type Affiliate, type Handbook, type Id, type Part, type Passage, type Policy, type Procedure, type Section, type Signing, type StatementPolicy } from './model.ts'
import { paragraphs, procedureText } from './text.ts'

/**
 * What a policy that binds somebody comes to, in words: its own, and all of
 * what it binds them to. That is what both sides sign.
 *
 * They sign the whole of it once. When any of it changes, what they sign is
 * what changed, one piece beside what it was, with the whole of it to read
 * besides; so an agreement of forty pages is never signed again for one number
 * in it. Nothing of either is kept apart from the documents: a signing names
 * the moment whose documents they are, and each piece is written out again
 * from those.
 */

/** One piece of it: a policy, or the words under one heading. */
export interface AgreedPiece {
  key: string
  title: string
  text: string
  /** What the words come from: they can be put another way by a later version of this service, and are the same then. */
  of: unknown
}

/** What is signed of one: what its words come from, which they can be put together from again. */
export type SignedPiece = Pick<AgreedPiece, 'key' | 'of'>

/** What a policy settles, without what is only said about it. */
const settles = ({ examples: _examples, notes: _notes, purpose: _purpose, covers: _covers, from: _from, standard: _standard, topic: _topic, ...rest }: Policy & { examples?: unknown }) => rest

/** The same words are the same however their lines are broken, which a file they were kept in may have done another way. */
const unbroken = <Value>(value: Value): Value =>
  (typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim()
    : Array.isArray(value)
      ? value.map(unbroken)
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).flatMap(([key, inner]) => (inner === undefined ? [] : [[key, unbroken(inner)]])))
        : value) as Value

type Documents = Pick<Handbook, 'organization' | 'policies' | 'procedures' | 'bylaws' | 'pnp'>

export const agreedPieces = (documents: Documents, binding: BindingPolicy): AgreedPiece[] => {
  // As whoever it binds has them: where the words of another's agreement are under the same heading, neither side signs those.
  const handbook = concerning(documents, binding.binds.who)
  const { organization, policies, procedures, bylaws, pnp } = handbook
  const pieces = new Map<string, AgreedPiece>()
  const put = (key: string, title: string, text: string | undefined, of: unknown) => {
    if (text?.trim() && !pieces.has(key)) pieces.set(key, { key, title, text, of: unbroken(of) })
  }
  const putPolicy = (id: Id) => {
    const policy = Object.hasOwn(policies, id) ? policies[id] : undefined
    if (policy && !isBinding(policy)) put(`policies/${id}`, policy.title, policyText(policy, organization), settles(policy))
  }
  const words = (key: string, title: string, ...said: (string | undefined)[]) => {
    const text = paragraphs(...said)
    put(key, title, text, { title, text })
  }
  const putSection = (key: string, above: string, section: Section) => {
    words(key, [above, section.title].filter(Boolean).join(': '), section.text)
    policiesIn(section).forEach(putPolicy)
  }
  const putPassage = (key: string, above: string, passage: Passage) => {
    words(key, [above, passage.title].filter(Boolean).join(': '), passage.text)
    ownPoliciesIn(passage).forEach(putPolicy)
  }
  const putPart = (key: string, above: string, part: Part) => {
    const title = [above, part.title].filter(Boolean).join(': ')
    words(key, title, part.text, part.closing)
    policiesIn(part).forEach(putPolicy)
    for (const each of part.parts ?? []) putPart(`${key}/${each.id}`, title, each)
  }

  const { who, to } = binding.binds
  put('binding', binding.title, policyText(binding, organization), { who, to, title: binding.title, text: binding.text, terms: binding.terms ?? [], currency: organization.currency })
  for (const at of to) {
    const [document, first, ...rest] = at.split('/')
    if (document === 'policies') putPolicy(first)
    else if (document === 'bylaws') {
      for (const article of bylaws.articles) {
        if (first !== undefined && article.id !== first) continue
        for (const section of article.sections) {
          if (rest[0] !== undefined && section.id !== rest[0]) continue
          const passage = rest[1] === undefined ? undefined : section.passages?.find(({ id }) => id === rest[1])
          if (passage) putPassage(at, [article.title, section.title].filter(Boolean).join(': '), passage)
          else if (rest[1] === undefined) putSection(`bylaws/${article.id}/${section.id}`, article.title, section)
        }
      }
    } else {
      const chapter = pnp.chapters.find(({ id }) => id === first)
      if (!chapter) continue
      const key = `pnp/${chapter.id}`
      if (rest.length > 0) {
        const found = partsOf(chapter).find(({ part, above }) => [...above, part].map(({ id }) => id).join('/') === rest.join('/'))
        if (found) putPart(at, [chapter, ...found.above].map(({ title }) => title).join(': '), found.part)
        else {
          // A passage of a part's words, or of the document's own, which is named under it as its own parts are.
          const [last, ...before] = rest.toReversed()
          const holder = partsOf(chapter).find(({ part, above }) => [...above, part].map(({ id }) => id).join('/') === before.toReversed().join('/'))
          const own = rest.length === 1 ? chapter.passages?.find(({ id }) => id === last) : undefined
          if (own) putPassage(at, chapter.title, own)
          const passage = holder?.part.passages?.find(({ id }) => id === last)
          if (holder && passage) putPassage(at, [chapter, ...holder.above, holder.part].map(({ title }) => title).join(': '), passage)
        }
        continue
      }
      words(key, chapter.title, chapter.intro, chapter.closing)
      policiesIn(chapter).forEach(putPolicy)
      for (const part of chapter.parts ?? []) putPart(`${key}/${part.id}`, chapter.title, part)
      for (const id of chapter.procedures) {
        if (!Object.hasOwn(procedures, id)) continue
        const { title, purpose: _purpose, covers: _covers, from: _from, ...does } = procedures[id]
        put(`procedures/${id}`, title, procedureText(handbook, id), { title, ...does })
      }
      chapter.policies.forEach(putPolicy)
    }
  }
  return [...pieces.values()]
}

/**
 * What some pieces come to, told apart by what they say: whoever signs signs
 * this. In no order but their names': which page each is kept on is not what
 * is signed. Up to 0.1.0-alpha.4 it was in the order they are read. Where that
 * is one of those `signed` already it is still what they come to: nobody signs
 * the same words again for how they were counted.
 */
export const digestOfPieces = (pieces: readonly SignedPiece[], signed: readonly string[] = []): string => {
  const read = pieces.map(({ key, of }) => [key, of] as const)
  const digest = sha256Of(read.toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
  if (signed.length === 0 || signed.includes(digest)) return digest
  const before = sha256Of(read)
  return signed.includes(before) ? before : digest
}

/** What it comes to: by what it was `signed` as elsewhere too, where that is known. */
export const agreedDigest = (handbook: Documents, binding: BindingPolicy, signed: readonly string[] = []): string =>
  digestOfPieces(agreedPieces(handbook, binding), [...signed, ...(binding.binds.signings ?? []).map(({ digest }) => digest)])

/** The words of what was signed, put together from it and nothing else: whoever reads them reads what the signatures are of. */
export const wordsOf = (pieces: readonly SignedPiece[]): { title: string; text: string }[] => {
  const all = new Map(pieces.map(({ key, of }) => [key, of as Record<string, unknown>]))
  const { currency } = (all.get('binding') ?? {}) as { currency: string }
  const titled = (of: Record<string, unknown>) => String(of.title ?? '')
  const policies = Object.fromEntries([...all].flatMap(([key, of]) => (key.startsWith('policies/') ? [[key.slice('policies/'.length), of as unknown as Policy]] : [])))
  return pieces.map(({ key, of: given }) => {
    const of = given as Record<string, unknown>
    const [kind, id] = key.split('/')
    if (kind === 'binding') return { title: titled(of), text: policyText({ ...of, id: 'binding', topic: 'other', kind: 'statement' } as unknown as StatementPolicy, { currency }) }
    if (kind === 'policies') return { title: titled(of), text: policyText(of as unknown as Policy, { currency }) }
    if (kind === 'procedures') return { title: titled(of), text: procedureText({ policies, procedures: { [id]: { ...of, id } as unknown as Procedure } }, id) ?? '' }
    return { title: titled(of), text: String(of.text ?? '') }
  })
}

/** Whether two policies decide the same, whatever is said about them besides. */
export const settlesTheSame = (one: Policy, other: Policy): boolean => digestOf(unbroken(settles(one))) === digestOf(unbroken(settles(other)))

/**
 * What holds an affiliate to the documents: the policies it goes by as they are
 * now; and each agreement that has changed since both sides last signed it,
 * the first signed first, which goes on holding it to what that said then.
 */
export const heldTo = (handbook: Documents, affiliate: Pick<Affiliate, 'id' | 'affiliations'>): { now: Set<Id>; before: { binding: BindingPolicy; last: ReturnType<typeof lastSigned> & object }[] } => {
  const now = new Set<Id>()
  const before: { binding: BindingPolicy; last: ReturnType<typeof lastSigned> & object }[] = []
  for (const binding of bindingsOn(handbook, affiliate)) {
    const last = lastSigned(binding)
    if (last && last.digest !== agreedDigest(handbook, binding)) before.push({ binding, last })
    else for (const policy of policiesHeldTo(handbook, binding)) now.add(policy)
  }
  return { now, before: before.sort((one, other) => (one.last.asOf < other.last.asOf ? -1 : 1)) }
}

/**
 * Which pieces differ, each as it was and as it is: one that is new, or gone,
 * has nothing on the other side. Where its heading is another, that is the
 * first line of both, to be seen to change like the rest. Where both read the
 * same, it is only how programs go by it that changed, as a term's id.
 */
export const agreedChanges = (before: readonly AgreedPiece[], after: readonly AgreedPiece[]): { key: string; title: string; before: string; after: string }[] => {
  const [was, is] = [new Map(before.map((piece) => [piece.key, piece])), new Map(after.map((piece) => [piece.key, piece]))]
  // In the order they are read, what is gone after the rest.
  return [...new Set([...is.keys(), ...was.keys()])].flatMap((key) => {
    const [old, now] = [was.get(key), is.get(key)]
    if (old && now && digestOf(old.of) === digestOf(now.of)) return []
    const said = (piece: AgreedPiece | undefined) => (!piece ? '' : old && now && old.title !== now.title ? paragraphs(piece.title, piece.text) : piece.text)
    return [{ key, title: (now ?? old)!.title, before: said(old), after: said(now) }]
  })
}

export type Side = 'us' | 'them'

/** What there is to sign now: all of it, or what has changed `since` both sides last did; and what is signed of that already. */
export interface ToSign {
  digest: string
  since?: Signing
  signed: Pick<Signing, Side>
}

/** Undefined where both sides have signed it as it is, or nobody has to. */
export const toSign = (handbook: Documents, binding: BindingPolicy): ToSign | undefined => {
  const { signings } = binding.binds
  if (signings === undefined) return undefined
  const [digest, since, latest] = [agreedDigest(handbook, binding), lastSigned(binding), signings.at(-1)]
  if (since?.digest === digest) return undefined
  // One that somebody signed, and that changed before the other side did, is signed by neither.
  const { us, them } = latest && latest !== since && latest.digest === digest ? latest : {}
  return { digest, ...(since ? { since } : {}), signed: { ...(us ? { us } : {}), ...(them ? { them } : {}) } }
}

const SIDES = ['us', 'them'] as const satisfies readonly Side[]
const same = (one: unknown, other: unknown) => digestOf(one ?? null) === digestOf(other ?? null)

/**
 * The documents in force with what some others sign, or take out, and nothing
 * else of theirs: `mine`, begun from `base`. Each only where nobody has signed
 * that policy since, and it still says what was signed: a signature is never
 * put to other words.
 */
export const signedOnto = (base: Handbook, mine: Handbook, current: Handbook): Handbook => {
  const signed = bindingsIn(mine).flatMap(({ id, binds: { signings } }) => {
    const [was, is] = [base, current].map(({ policies }) => (Object.hasOwn(policies, id) ? policies[id] : undefined))
    if (!signings || !was || !is || !isBinding(was) || !isBinding(is) || !is.binds.signings) return []
    const before = was.binds.signings ?? []
    if (same(signings, before) || !same(is.binds.signings, before)) return []
    const last = signings.at(-1)
    const puts = last !== undefined && SIDES.some((side) => last[side] && !before.some((signing) => signing.digest === last.digest && same(signing[side], last[side])))
    return puts && last.digest !== agreedDigest(current, is) ? [] : [[id, { ...is, binds: { ...is.binds, signings } }] as const]
  })
  return signed.length === 0 ? current : { ...current, policies: { ...current.policies, ...Object.fromEntries(signed) } }
}

/** Whether there is something for one side to sign. */
export const waitsFor = (handbook: Documents, binding: BindingPolicy, side: Side): boolean => {
  const left = toSign(handbook, binding)
  return left !== undefined && left.signed[side] === undefined
}
