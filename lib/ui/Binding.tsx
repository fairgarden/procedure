import type { ReactNode } from 'react'
import { TextDiff } from '@fairgarden/design/content/text-diff'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { AgreedPiece, Side } from '@fairgarden/procedure/lib/handbook/agreed'
import { agreedChanges } from '@fairgarden/procedure/lib/handbook/agreed'
import { boundHref, boundIn, boundTitle, inEffect, type BindingPolicy } from '@fairgarden/procedure/lib/handbook/bindings'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook, Signature, Signing } from '@fairgarden/procedure/lib/handbook/model'
import { Link } from '@fairgarden/procedure/lib/link'
import type { Proven } from '@fairgarden/procedure/lib/proofs'
import { Citation } from './Citation'
import { Folded } from './Folds'
import { Note, Stack } from './Page'
import { Prose } from './PolicyText'
import { Seal } from './Seal'
import { wholeTimes } from './whole-times'
import styles from './signatures.module.css'

/** Whether a binding policy is in effect, or only agreed to. */
export function BindingState({ binding }: { binding: BindingPolicy }) {
  return inEffect(binding) ? (
    <Badge status="success">
      <Locale.BindingInEffect />
    </Badge>
  ) : (
    <Badge status="warning">
      <Locale.BindingAuthorized />
    </Badge>
  )
}

/** Whoever it binds, as it is said in a list: "Each Licensee". */
export function BoundWho({ handbook, binding }: { handbook: Handbook; binding: BindingPolicy }) {
  const bound = boundIn(handbook, binding.binds.who)
  const name = bound?.name ?? binding.binds.who
  return bound?.kind === 'affiliation' ? <Locale.BindingEach name={name} /> : name
}

/** Whom it binds, and to what, each to go to. */
export function BindsWhom({ handbook, binding, from = '' }: { handbook: Handbook; binding: BindingPolicy; /** Where the documents it is in are read. */ from?: string }) {
  return (
    <Stack tight>
      <p>
        <strong>
          <Locale.BindingWho />
        </strong>{' '}
        <BoundWho handbook={handbook} binding={binding} />
      </p>
      <p>
        <strong>
          <Locale.BindingTo />
        </strong>{' '}
        {binding.binds.to.map((to, index) => (
          <span key={to}>
            {index > 0 ? '; ' : null}
            {to.startsWith('policies/') ? (
              <Citation handbook={handbook} kind="policies" id={to.slice('policies/'.length)} href={`${from}${boundHref(to)}`} theirs={from ? handbook.organization.name : undefined}>
                {boundTitle(handbook, to)}
              </Citation>
            ) : (
              <Link href={`${from}${boundHref(to)}`}>{boundTitle(handbook, to)}</Link>
            )}
          </span>
        ))}
      </p>
    </Stack>
  )
}

/** A day alone is the same day everywhere. */
export const onDay = (day: string) => localTo({ timeZone: 'UTC' }, new Date(`${day}T00:00:00Z`))

/** The day the later of the two signed. */
export const signedBy = ({ us, them }: { us?: Signature; them?: Signature }) => [us?.on, them?.on].filter((day) => day !== undefined).sort().at(-1)!

/** What there is to say of a signature, to whoever relies on it: that it was made on their site, and that it is the same organization's as the last. */
export function ProofLine({ proven, meeting }: { proven: Proven; /** Where the two make sure of each other, for whoever is not sure. */ meeting?: string }) {
  if (!proven.valid) {
    return (
      <p className={styles.unknown}>
        <Locale.ProofInvalid />
      </p>
    )
  }
  const { host, before, met } = proven
  if (before?.same) return <Note><Locale.ProofSame host={host} date={onDay(before.on)} /></Note>
  if (met) return <Note><Locale.ProofMet host={host} date={met} /></Note>
  if (!before) return <Note><Locale.ProofFirst host={host} /></Note>
  return (
    <p className={styles.unknown}>
      <Locale.ProofUnknown host={host} date={onDay(before.on)} />{' '}
      {meeting ? (
        <Link href={meeting}>
          <Locale.MeetThem />
        </Link>
      ) : null}
    </p>
  )
}

/** A line to sign on, on paper. */
const Line = ({ children }: { children: ReactNode }) => <p className={styles.line}>{children}</p>

/** One side of it: what it signed, or what there is to do until it has. */
export async function SignatureBlock({
  organization,
  signature,
  proven,
  meeting,
  blank = false,
  children,
}: {
  organization: string
  signature?: Signature
  proven?: Proven
  meeting?: string
  /** On paper, with the lines to sign it on. */
  blank?: boolean
  children?: ReactNode
}) {
  return (
    <div className={styles.side}>
      <h3>
        <Locale.SignedFor organization={organization} />
      </h3>
      {signature ? (
        <>
          <div className={styles.signed}>
            {signature.name ? <span className={styles.name}>{signature.name}</span> : null}
            {signature.seal ? <Seal name={organization} label={await Locale.SealOf.text({ organization })} /> : null}
          </div>
          <Note>
            {signature.as ? `${signature.as}. ` : null}
            {signature.paper ? <Locale.SignedOnPaper date={onDay(signature.on)} /> : <Locale.SignedOn date={onDay(signature.on)} />}
          </Note>
          {proven ? <ProofLine proven={proven} meeting={meeting} /> : null}
        </>
      ) : blank ? (
        <>
          <Line>
            <Locale.LineSignature />
          </Line>
          <Line>
            <Locale.LineName />
          </Line>
          <Line>
            <Locale.LineAs />
          </Line>
          <Line>
            <Locale.LineDate />
          </Line>
        </>
      ) : (
        <Note>
          <Locale.Unsigned />
        </Note>
      )}
      {children}
    </div>
  )
}

/** Both sides, beside each other, as at the foot of an agreement. */
export function SignatureSides({
  signed,
  names,
  first = 'us',
  proven = {},
  meeting,
  blank,
  todo = {},
}: {
  signed: Pick<Signing, Side>
  /** What each side is called, as the documents that have it say which is which. */
  names: Record<Side, string>
  /** Whoever is reading is read first. */
  first?: Side
  proven?: Partial<Record<Side, Proven>>
  /** Where whoever is reading makes sure of the other side. */
  meeting?: string
  blank?: boolean
  /** What there is for whoever is reading to do about each. */
  todo?: Partial<Record<Side, ReactNode>>
}) {
  const sides: Side[] = first === 'us' ? ['us', 'them'] : ['them', 'us']
  return (
    <div className={styles.sides}>
      {sides.map((side) => (
        <SignatureBlock key={side} organization={names[side]} signature={signed[side]} proven={proven[side]} meeting={side === first ? undefined : meeting} blank={blank}>
          {todo[side]}
        </SignatureBlock>
      ))}
    </div>
  )
}

/** All of it, one piece under another. */
export function Pieces({ pieces }: { pieces: readonly AgreedPiece[] }) {
  return pieces.map(({ key, title, text }) => (
    <div key={key} className={styles.piece}>
      <h3>{title}</h3>
      <Prose>{text}</Prose>
    </div>
  ))
}

/** Each piece that is not as they last signed it, beside what it was. */
export function WhatChanged({ before, after }: { before: readonly AgreedPiece[]; after: readonly AgreedPiece[] }) {
  return agreedChanges(before, after).map(({ key, title, ...sides }) => (
    <div key={key} className={styles.piece}>
      <h3>{title}</h3>
      <TextDiff {...wholeTimes(sides)} deletedLabel={<Locale.Deleted />} insertedLabel={<Locale.Inserted />} beforeLabel={<Locale.SigningBefore />} afterLabel={<Locale.SigningAfter />} />
      {sides.before === sides.after ? (
        <Note>
          <Locale.SigningSameWords />
        </Note>
      ) : null}
    </div>
  ))
}

/**
 * What both sides sign, where they do: all of it, the first time; and after
 * that what has changed since they last did, with all of it folded away beside
 * it, to read or to keep.
 */
export function WhatIsSigned({ before, after }: { /** As they last signed it. */ before?: readonly AgreedPiece[]; after: readonly AgreedPiece[] }) {
  return (
    <>
      {before ? <WhatChanged before={before} after={after} /> : null}
      <Folded title={before ? <Locale.SigningWholeNow /> : <Locale.SigningWhole />}>
        <Pieces pieces={after} />
      </Folded>
    </>
  )
}
