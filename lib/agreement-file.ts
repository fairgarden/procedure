import { calculateJwkThumbprint } from 'jose'
import { z } from 'zod'
import { digestOfPieces, wordsOf, type Side } from './handbook/agreed.ts'
import { AgreedDigest, Id, Proof, Signature, Signed, type Signing, type StatementPolicy } from './handbook/model.ts'
import { provenIn, readWhatWasSeen, sayWhatWasSeen, signerOf, type Proven } from './proofs.ts'
import type { SignedOnce } from './signed.ts'

/**
 * An agreement that both sides have signed, as one file: what it says, who
 * signed it, and what each of their sites signed. With it anybody can check
 * that both signed exactly this, and that the organizations are the same ones
 * all the way through, with neither site there to ask, or a key of either's.
 *
 * There is nothing in it that is not checked. What it says is there once, as it
 * was signed, and `agreementWords` puts it in words from that; and what each
 * organization is called, and where its site is, is what its own signature
 * says. So nobody can write something beside what was signed, for whoever only
 * reads the file. What only the documents say, as from which day it was in
 * force, is left out of it.
 */

const VERSION = 'procedure.fairgarden.org/v1alpha1'

const Party = z.strictObject({ name: z.string().max(200), url: z.url().optional() })
const SignatureOf = z.strictObject({ ...Signature.shape, proof: z.strictObject(Proof.shape).optional() })
const SeenKeys = z.strictObject({ signed: Signed, since: z.array(Signed).max(1000).optional() })

export const SignedAgreement = z.strictObject({
  apiVersion: z.literal(VERSION),
  kind: z.literal('SignedAgreement'),
  metadata: z.strictObject({ name: Id }),
  spec: z.strictObject({
    /** Whose documents it is in, and whom it binds: as each last signed it, or as the documents have it where that was on paper. */
    parties: z.strictObject({ us: Party, them: Party }),
    /** Every time it was signed by both, first to last: this file is of the last of them. */
    signings: z.array(z.strictObject({ digest: AgreedDigest, us: SignatureOf, them: SignatureOf })).min(1).max(200),
    /** What the last of them says, as it was signed. */
    pieces: z.array(z.strictObject({ key: z.string().max(400), of: z.unknown() })).max(2000),
    /** Which keys of each were seen in person to be theirs: what the other's site says of that. */
    seen: z.strictObject({ us: SeenKeys.optional(), them: SeenKeys.optional() }).optional(),
  }),
})
export type SignedAgreement = z.infer<typeof SignedAgreement>

const SIDES = ['us', 'them'] as const

/** Undefined where what was signed cannot be had. */
export const agreementFile = async ({ site, binding, number, parties, first, after, confirmed }: SignedOnce): Promise<SignedAgreement | undefined> => {
  if (!after) return undefined
  const signings = (binding.binds.signings ?? []).slice(0, number).flatMap(({ digest, us, them }) => (us && them ? [{ digest, us, them }] : []))
  const party = (side: Side) => {
    const signer = signings.map((signing) => signerOf(signing[side])).findLast((one) => one !== undefined)
    return { name: signer?.organization ?? parties[side].name, ...(signer ? { url: signer.url } : {}) }
  }
  const [us, them] = [party('us'), party('them')]
  // Whoever has this site saw the other's.
  const other = first === 'us' ? 'them' : 'us'
  const url = { us, them }[other].url
  const seen = url && (await sayWhatWasSeen(site, url, confirmed[other], signings.map((signing) => signing[first])))
  return SignedAgreement.parse({
    apiVersion: VERSION,
    kind: 'SignedAgreement',
    metadata: { name: binding.id },
    spec: { parties: { us, them }, signings, pieces: after.map(({ key, of }) => ({ key, of })), ...(seen ? { seen: { [other]: seen } } : {}) },
  } satisfies z.input<typeof SignedAgreement>)
}

export interface Checked {
  /** What it says is what its last signatures are of, and who it is between is who they say they are. */
  whole: boolean
  signatures: {
    /** The day it was signed; as the documents have it, for one on paper. */
    on: string
    side: Side
    who: string
    name?: string
    proven?: Proven
    /** What it was signed with, told apart by its thumbprint: to hold against one that somebody has from elsewhere. */
    key?: string
  }[]
}

/** Check one by itself. */
export const checkAgreement = async ({ metadata: { name }, spec }: SignedAgreement): Promise<Checked> => {
  const { parties, signings, pieces, seen = {} } = spec
  const whole: Signing[] = signings.map((signing) => ({ ...signing, asOf: '', to: [], policies: [] }))
  const binding = { id: name, title: name, topic: 'other', kind: 'statement', text: name, binds: { who: 'affiliate:them', to: [], signings: whole } } as unknown as StatementPolicy & { binds: { who: 'affiliate:them'; to: []; signings: Signing[] } }
  const alone = { policies: { [name]: binding }, pnp: { chapters: [], changes: { approvals: 1 } } } as unknown as Parameters<typeof provenIn>[0]
  const last = (side: Side) => signings.map((signing) => signing[side]).findLast(({ proof }) => proof)
  const other = { us: 'them', them: 'us' } as const
  const met = Object.fromEntries(
    await Promise.all(SIDES.map(async (side) => [side, seen[side] ? await readWhatWasSeen(seen[side], last(other[side]), parties[side].url) : []] as const))
  ) as Record<Side, Awaited<ReturnType<typeof readWhatWasSeen>>>
  const signatures = await Promise.all(
    whole.flatMap((signing) =>
      SIDES.map(async (side) => {
        const signature = signing[side]!
        const [proven, signer] = [await provenIn(alone, binding, signing, side, met[side]), signature.proof && signerOf(signature)]
        return {
          on: signature.on,
          side,
          who: (proven?.valid && signer?.organization) || parties[side].name,
          ...(signature.name ? { name: signature.name } : {}),
          ...(proven ? { proven } : {}),
          ...(signer ? { key: await calculateJwkThumbprint(signer.key).catch(() => '') } : {}),
        }
      })
    )
  )
  // Each is called, and is at, what it last signed.
  const named = SIDES.every((side) => {
    const signature = last(side)
    const signer = signature && signerOf(signature)
    return signer ? parties[side].url === signer.url && parties[side].name === (signer.organization ?? parties[side].name) : parties[side].url === undefined
  })
  return { whole: named && digestOfPieces(pieces, [signings.at(-1)!.digest]) === signings.at(-1)!.digest, signatures }
}

/** What it says, in words, from what was signed. Only of one that is `whole`. */
export const agreementWords = ({ spec: { pieces } }: SignedAgreement): string => wordsOf(pieces).map(({ title, text }) => [title.toUpperCase(), text].filter(Boolean).join('\n\n')).join('\n\n\n')
