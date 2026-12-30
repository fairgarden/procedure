import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { notFound, redirect } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { countDuesSoFar } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { TextsForm, type TextBox } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/TextsForm'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { asksForAll, countsSoFar, MUST_SAY, offersParts, textsOnDues, usualOnDues, wholeOnlyThough, type DuesText } from '@fairgarden/procedure/lib/handbook/dues-ways'
import { digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { homesOf, wordsAt } from '@fairgarden/procedure/lib/handbook/placement'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { Page, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { PolicyText } from '@fairgarden/procedure/lib/ui/PolicyText'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

type Props = PageProps<DraftParams & { policy: string }>

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.DueSoFarPage.text() }
}

const LABELS: Record<DuesText['kind'], ReactNode> = {
  asked: <LocaleDrafts.DueSoFarAsked />,
  'asked-not': <LocaleDrafts.DueSoFarAskedNot />,
  help: <LocaleDrafts.DueSoFarHelp />,
  told: <LocaleDrafts.DueSoFarTold />,
  purpose: <LocaleDrafts.DueSoFarPurpose />,
  notes: <LocaleDrafts.DueSoFarNotes />,
  example: <LocaleDrafts.DueSoFarExample />,
  'example-not': <LocaleDrafts.DueSoFarExampleNot />,
}

/** How many lines of each are in view, and how many characters it takes: as `model.ts` has them. */
const ROOM: Record<DuesText['kind'], Pick<TextBox, 'lines' | 'most'>> = {
  asked: { lines: 2, most: 200 },
  'asked-not': { lines: 2, most: 200 },
  help: { lines: 2, most: 400 },
  told: { lines: 2, most: 400 },
  purpose: { lines: 3, most: 2000 },
  notes: { lines: 4, most: 4000 },
  example: { lines: 2, most: 200 },
  'example-not': { lines: 2, most: 200 },
}

/**
 * Having a rule of the group's own count what is due so far of the year's
 * dues, in place of all of them: with each of its texts that speaks of the
 * dues, for the group to put another way where it has to. Nothing is in the
 * draft before that is saved, and then all of it is. For somebody who saves it
 * after another did, or after there was nothing to do any more, it says so,
 * with what they typed.
 */
export default async function DueSoFarPage({ params, searchParams }: Props) {
  const { policy: id } = await params
  const { place, draft, handbook } = await editorOf({ params, searchParams }, `/policies/${encodeURIComponent(id)}/so-far`)
  if (!Object.hasOwn(handbook.policies, id)) notFound()
  const policy = handbook.policies[id]
  const { currency } = handbook.organization
  const rule = `/drafts/${draft.id}/policies/${encodeURIComponent(id)}`
  const whole = wholeOnlyThough(handbook)
  const isIt = whole?.standing.id === id
  // Not to be changed here: a parent's, or the repository's; or one that its questions would write again, as its page says.
  if (isFixed(handbook, { kind: 'policies', id }) || (isIt && !whole.own)) redirect(href(rule, place))
  const stands = isIt ? 'open' : countsSoFar(handbook, id) ? 'done' : 'nothing'

  const usual = usualOnDues(handbook)
  const boxes = (stands !== 'nothing' && policy.kind === 'permission' ? textsOnDues(handbook, policy) : []).map(({ at, kind, now, then, own }): TextBox => ({
    at,
    label: LABELS[kind],
    note: (
      <>
        <span className={styles.said}>
          <LocaleDrafts.DueSoFarNow words={now} />
        </span>{' '}
        {own ? (
          <span className={styles.said}>
            <LocaleDrafts.DueSoFarOwn />
          </span>
        ) : null}{' '}
        {own && usual[kind] ? (
          <span className={styles.said}>
            <LocaleDrafts.DueSoFarOthers words={usual[kind]} />
          </span>
        ) : null}
      </>
    ),
    text: then,
    needed: MUST_SAY.has(kind),
    ...ROOM[kind],
  }))
  const words = wordsAt(handbook, homesOf(handbook).get(id)) ? (
    <p>
      <LocaleDrafts.DueSoFarWords />
    </p>
  ) : null
  const back = (
    <div>
      <Button render={<Link href={rule} />} nativeButton={false}>
        <LocaleDrafts.DueSoFarBack />
      </Button>
    </div>
  )

  return (
    <Page trail={trailOf(draft, { label: policy.title, href: rule })} title={<LocaleDrafts.DueSoFarPage />} lede={stands === 'open' ? <LocaleDrafts.DueSoFarLede title={policy.title} /> : undefined}>
      <TextsForm
        boxes={boxes}
        action={countDuesSoFar.bind(null, place, draft.id, id)}
        seen={digestOf(policy)}
        stands={stands}
        about={
          <Stack tight>
            <p>
              <LocaleDrafts.DueSoFarTogether />
            </p>
            {words}
          </Stack>
        }
        submit={<LocaleDrafts.DueSoFarSave />}
        meanwhile={
          <Stack tight>
            <p>
              <LocaleDrafts.DueSoFarMeanwhile title={policy.title} />
            </p>
            {words}
          </Stack>
        }
        submitTexts={<LocaleDrafts.DueSoFarSaveTexts />}
        done={
          <>
            <Alert status="success" statusLabel={<Locale.StatusSuccess />} title={<LocaleDrafts.DueSoFarDone />}>
              <Stack tight>
                <span>
                  <LocaleDrafts.DueSoFarDoneNote title={policy.title} />
                </span>
              </Stack>
            </Alert>
            <PolicyText policy={policy} currency={currency} />
            {back}
          </>
        }
        nothing={
          <>
            <p>{policy.kind === 'permission' && asksForAll(policy) && !offersParts(handbook) ? <LocaleDrafts.DueSoFarNobody title={policy.title} /> : <LocaleDrafts.DueSoFarNothing title={policy.title} />}</p>
            {back}
          </>
        }
      />
    </Page>
  )
}
