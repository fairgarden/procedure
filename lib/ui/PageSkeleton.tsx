'use client'

import { useContext, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { AnnotatedText } from '@fairgarden/design/content/annotated-text'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Skeleton, SkeletonGroup, SkeletonText } from '@fairgarden/design/feedback/skeleton'
import { Tag } from '@fairgarden/design/feedback/tag'
import { TableOfContentsContext } from '@fairgarden/design/navigation/table-of-contents'
import { RecordHeaderFact } from '@fairgarden/design/page/record-header'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { PrintPage, Titled } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/print/_ui/PrintPage'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { Page, Section, Stack } from './Page'
import { piecesOf, type Shape, type Standing } from './places'
import { Row, Rows } from './Rows'
import styles from './page-skeleton.module.css'
import { Trail, type Crumb } from './Trail'

/** What each page the sidebar lists is called there, for the way back to it. */
const LISTED: Readonly<Record<string, ReactNode>> = {
  '/': <Locale.NavOverview />,
  '/bylaws': <Locale.NavBylaws />,
  '/procedures': <Locale.NavPoliciesAndProcedures />,
  '/programs': <Locale.NavPrograms />,
  '/structure': <Locale.NavStructure />,
  '/versions': <Locale.NavVersions />,
  '/checklist': <Locale.Checklist />,
  '/drafts': <Locale.NavDrafts />,
  '/updates': <Locale.NavUpdates />,
  '/ask': <Locale.AskAgent />,
  '/apps': <Locale.NavApps />,
}

/** Those pages' own titles, and of the few under them there is only one of, and what each says under it wherever that is the same for everybody. */
const TITLES: Readonly<Record<string, { title: ReactNode; lede?: ReactNode } | undefined>> = {
  '/': { title: <Locale.Overview /> },
  '/bylaws': { title: <Locale.Bylaws /> },
  '/procedures': { title: <Locale.PoliciesAndProcedures /> },
  '/programs': { title: <Locale.Programs />, lede: <Locale.ProgramsLede /> },
  '/structure': { title: <Locale.Structure />, lede: <Locale.StructureLede /> },
  '/versions': { title: <Locale.Versions />, lede: <Locale.VersionsLede /> },
  '/checklist': { title: <Locale.Checklist />, lede: <Locale.ChecklistLede /> },
  '/drafts': { title: <Locale.NavDrafts />, lede: <Locale.DraftsLede /> },
  '/updates': { title: <Locale.UpdatesTitle />, lede: <Locale.UpdatesLede /> },
  '/ask': { title: <Locale.AskAgent />, lede: <Locale.AskAgentLede /> },
  '/apps': { title: <Locale.NavApps />, lede: <Locale.AppsLede /> },
  '/inconsistencies': { title: <Locale.InconsistenciesTitle />, lede: <Locale.InconsistenciesLede /> },
  '/suggestions': { title: <Locale.SuggestionsTitle />, lede: <Locale.SuggestionsAbout /> },
  '/drafts/finished': { title: <Locale.DraftsFinishedTitle />, lede: <Locale.DraftsFinishedLede /> },
}

/** A long date, for how long it is. */
const DAY = localTo({ timeZone: 'UTC' }, new Date('2026-12-23T00:00:00Z'))

const covered = (button: ReactNode) => (
  <Skeleton shape="round" width="fit-content">
    {button}
  </Skeleton>
)

const rows = (
  <Rows>
    {['22ch', '30ch', '18ch'].map((width) => (
      <Row key={width} level={2} title={<Skeleton width={width} />} meta={<Skeleton width="28ch" />} />
    ))}
  </Rows>
)

const words = (
  <>
    <SkeletonText lines={3} />
    <Section title={<Skeleton width="12ch" />}>
      <SkeletonText lines={2} />
    </Section>
  </>
)

/** Over a title: its number, and what it is about where it is a rule. */
const EYEBROWS: Partial<Record<Shape, ReactNode>> = {
  rule: (
    <>
      <Skeleton width="10ch" />{' '}
      <Tag icon="folder">
        <Skeleton width="8ch" />
      </Tag>
    </>
  ),
  procedure: <Skeleton width="12ch" />,
}

/** In a draft's header: where it has got to, in the badge that says so, which the line it is on is as tall as; and the parts of its page. */
const DRAFT_STATUS = (
  <Badge variant="static">
    <Skeleton width="10ch" />
  </Badge>
)
/** The way to its settings, for somebody who has them. */
const DRAFT_ACTIONS = covered(
  <Button size="sm" icon="settings">
    <Skeleton width="8ch" />
  </Button>
)
/** How many parts it has, nobody knows yet: the row of them is as tall whatever there are. */
const DRAFT_TABS = (
  <div className={styles.tabs}>
    {['9ch', '8ch', '7ch'].map((width, index) => (
      <Skeleton key={index} width={width} />
    ))}
  </div>
)

/** And under that: whether it can go forward, what there is to do about it, and to read it. No line over it, being right under the one the parts are listed on. */
const DRAFT_BODY = (
  <Section plain title={<Skeleton width="16ch" />}>
    <SkeletonText lines={3} />
    <Stack row>
      {covered(
        <Button icon="send">
          <Locale.AskAgentButton />
        </Button>
      )}
      {covered(
        <Button icon="visibility">
          <Locale.Print />
        </Button>
      )}
    </Stack>
  </Section>
)

/** What is under each kind of page's title. */
const BODIES: Readonly<Record<Shape, (own: boolean) => ReactNode>> = {
  list: () => rows,
  document: (own) => (
    <>
      {own ? (
        <Stack row>
          {covered(
            <Button icon="print">
              <Locale.Print />
            </Button>
          )}
          {covered(
            <Button icon="smart_toy">
              <Locale.AskAgentButton />
            </Button>
          )}
        </Stack>
      ) : null}
      {['14ch', '18ch'].map((width) => (
        <Stack key={width}>
          <h2 className={type.typeH2}>
            <Skeleton width={width} />
          </h2>
          <SkeletonText lines={4} />
        </Stack>
      ))}
    </>
  ),
  rule: () => words,
  procedure: () => words,
  record: () => (
    <Section title={<Skeleton width="16ch" />}>
      <SkeletonText lines={3} />
    </Section>
  ),
  form: () =>
    ['14ch', '20ch', '11ch'].map((width) => (
      <Stack key={width} tight>
        <Skeleton width={width} />
        <Skeleton shape="box" height="var(--fgd-size-control-md)" />
      </Stack>
    )),
  words: () => <SkeletonText lines={4} />,
  paper: () => words,
}

/** The pages over one that is on its way: the first is known by its address, and whose it is; what is between them is not. */
const trailOf = ({ listed, under }: Standing, name: string | undefined): Crumb[] => {
  if (under === 0) return []
  const known: Crumb[] = name === undefined ? [{ label: LISTED[listed], href: listed }] : [{ label: name }, { label: LISTED[`/${piecesOf(listed)[2]}`], href: listed }]
  return [...known, ...Array.from({ length: Math.max(0, under - known.length) }, () => ({ label: <Skeleton width="12ch" /> }))]
}

/** One for paper. Which document it is, and whose, is known of what is in force: a draft, or an earlier version, can have another. */
function PaperSkeleton({ standing, named, written }: { standing: Standing; named: string; written: readonly string[] }) {
  const { of, draft, version } = standing.paper!
  const over: Crumb[] =
    version === undefined
      ? trailOf(standing, undefined)
      : [
          { label: LISTED['/versions'], href: '/versions' },
          { label: <Locale.PrintBackVersion number={version} />, href: `/versions/${version}` },
        ]
  // Both together have the bylaws first, where there are any; and nobody writes anything before them.
  const [bylaws, nothing] = [written.includes('bylaws'), written.length === 0]
  const first = of === 'all' ? (bylaws || nothing ? 'bylaws' : 'procedures') : of
  const whose =
    first === 'bylaws' ? { with: <Locale.BylawsOf organization={named} />, without: <Locale.Bylaws /> } : { with: <Locale.PoliciesAndProceduresOf organization={named} />, without: <Locale.PoliciesAndProcedures /> }
  const words = named ? whose.with : whose.without
  // Nobody sees them where they are a guess, or a chapter's: it is only as long as they are.
  const sure = of !== 'chapter' && (of !== 'all' || (version === undefined && (!draft || bylaws)))
  const title = sure ? words : <SkeletonText>{words}</SkeletonText>
  return (
    <PrintPage back={<Trail items={over} current={<Locale.Print />} />} waiting>
      {/* The words that will be there but for a number and a date, for how long they are. */}
      <Titled title={title} standing={draft ? <Skeleton width="24ch" /> : <SkeletonText><Locale.PrintAsOf number={10} date={DAY} /></SkeletonText>}>
        <SkeletonGroup label={<Locale.LoadingPage />}>{BODIES.document(false)}</SkeletonGroup>
      </Titled>
    </PrintPage>
  )
}

/**
 * A page that is on its way, as one of its kind is laid out: what is known of
 * it from where it is, and a Skeleton for the rest. Made of the same parts as
 * the pages are, so that what is there from the start stays where it is.
 */
export function PageSkeleton({
  standing,
  parents,
  named,
  written,
  settles,
}: {
  standing: Standing
  parents: readonly { id: string; name: string }[]
  /** What the organization calls itself, where it says. */
  named: string
  /** Which of its documents there is anything in. */
  written: readonly string[]
  /** Of a draft: whether they have its settings, and so the way to them in its header. */
  settles: boolean
}) {
  const { shape, listed, under, only } = standing
  const loading = <Locale.LoadingPage />
  const [first, id, document] = piecesOf(listed)
  // Of another organization's documents, its name is known; and its page is called by it.
  const name = first === 'parents' ? (parents.find((parent) => parent.id === id)?.name ?? '') : undefined
  const own = name === undefined
  // The words that will be there but for a number and a date, for how long they are: nobody sees these.
  const since = <SkeletonText>{own ? <Locale.InForceSince number={10} date={DAY} /> : <Locale.FollowedNow name={name} date={DAY} />}</SkeletonText>
  // What is started from the checklist says what it asks, under its title; and a list says what it is of.
  const asks = shape === 'list' || (shape === 'form' && listed === '/checklist')
  const draft = shape === 'record' && listed === '/drafts'
  // Whose site it is comes with the page: as long as the words are with this organization's own.
  const meeting = only === '/meet' ? { title: <Skeleton width="14ch" />, lede: <SkeletonText><Locale.MeetLede organization={named} /></SkeletonText> } : undefined
  const known = meeting ?? (only ? TITLES[only] : under > 0 ? undefined : own ? TITLES[listed] : shape === 'document' ? { title: document === 'bylaws' ? <Locale.BylawsOf organization={name} /> : <Locale.PoliciesAndProceduresOf organization={name} />, lede: undefined } : undefined)
  if (standing.paper) return <PaperSkeleton standing={standing} named={named} written={written} />
  if (known) {
    // A document nobody has written yet has only words about that, and no line of when it was adopted.
    return (
      <Page trail={trailOf(standing, name)} title={known.title} lede={known.lede ?? (shape === 'words' ? undefined : since)}>
        <SkeletonGroup label={loading}>{BODIES[shape](own)}</SkeletonGroup>
      </Page>
    )
  }
  const skeleton = (
    <SkeletonGroup label={loading}>
      <Page
        trail={trailOf(standing, name)}
        eyebrow={EYEBROWS[shape]}
        title={<Skeleton width={draft ? '11ch' : '16ch'} />}
        lede={asks ? <Skeleton width="40ch" /> : undefined}
        facts={
          shape === 'record'
            ? (draft ? ['6ch', '14ch'] : ['16ch', '6ch', '14ch']).map((width) => (
                <RecordHeaderFact key={width} label={<Skeleton width="8ch" />}>
                  <Skeleton width={width} />
                </RecordHeaderFact>
              ))
            : undefined
        }
        status={draft ? DRAFT_STATUS : undefined}
        actions={draft && settles ? DRAFT_ACTIONS : undefined}
        tabs={draft ? DRAFT_TABS : undefined}
      >
        {draft ? DRAFT_BODY : BODIES[shape](own)}
      </Page>
    </SkeletonGroup>
  )
  // What a draft changes is there to comment on, which its page keeps a column for: as wide as it will be, then, from the start.
  return draft ? <AnnotatedText>{skeleton}</AnnotatedText> : skeleton
}

/** Its contents, where it is a document: the column of them, or the line over it, whichever there is room for. */
export function ContentsSkeleton() {
  const { kind } = useContext(TableOfContentsContext)
  if (kind === 'bar') return <Skeleton shape="box" height="var(--fgd-size-control-md)" />
  return (
    <Stack>
      {['8ch', '16ch', '20ch', '14ch', '18ch'].map((width) => (
        <Skeleton key={width} width={width} />
      ))}
    </Stack>
  )
}
