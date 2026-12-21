import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import { Badge } from '@fairgarden/design/feedback/badge'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { takeStarter } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { BLANKS } from '@fairgarden/procedure/lib/handbook/blanks'
import { starterIsFor, subjectOf, type Subject } from '@fairgarden/procedure/lib/handbook/about'
import { inTheirWords } from '@fairgarden/procedure/lib/handbook/bodies'
import { checklistOf } from '@fairgarden/procedure/lib/handbook/checklist'
import { isAdded, isInstead, STARTERS, type Starter } from '@fairgarden/procedure/lib/handbook/starters'
import { FindStarter } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/FindStarter'
import { asTheyAre } from '@fairgarden/procedure/lib/kept'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Fold, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDraft.StartersTitle.text() }
}

const SUBJECT_NAMES: Readonly<Record<Subject, ReactNode>> = {
  running: <LocaleDraft.SubjectRunning />,
  money: <LocaleDraft.SubjectMoney />,
  people: <LocaleDraft.SubjectPeople />,
  programs: <LocaleDraft.SubjectPrograms />,
  places: <LocaleDraft.SubjectPlaces />,
  records: <LocaleDraft.SubjectRecords />,
}

/**
 * Whatever is not on the checklist: a blank one to fill in, for anything at
 * all, and what other groups have written, by what it is about. What is for
 * other kinds of groups than this one is last.
 */
export default async function StartersPage({ params }: { params: Promise<DraftParams> }) {
  const { place, draft, handbook } = await editorOf(params, '/starters')
  const action = takeStarter.bind(null, place, draft.id)
  const at = `/drafts/${draft.id}`
  // An example of something on the list is offered there, beside its questions.
  const listed = new Set(checklistOf(handbook).flatMap(({ starters }) => starters.map(({ id }) => id)))
  // In this group's own words, as it would be written.
  const others = inTheirWords(handbook, STARTERS.filter(({ id }) => !listed.has(id)))
  // By what they are about, and those for a group like this one before the rest.
  const here = await asTheyAre(draft.tenant, handbook)
  const [theirs, rest] = [others.filter(({ id }) => starterIsFor(here, id)), others.filter(({ id }) => !starterIsFor(here, id))]
  const bySubject = (Object.keys(SUBJECT_NAMES) as Subject[]).flatMap((subject) => {
    const about = theirs.filter(({ topic }) => subjectOf(topic) === subject)
    return about.length > 0 ? [{ subject, about }] : []
  })
  const item = (starter: Starter) => {
    const added = isAdded(handbook, starter) || starter.procedures.some(({ id }) => Object.hasOwn(handbook.procedures, id))
    const href = starter.questions ? `${at}/starters/${starter.id}` : undefined
    return (
      <Item
        key={starter.id}
        href={href}
        title={starter.title}
        meta={
          added ? (
            <Badge status="success">
              <LocaleDraft.StarterAdded />
            </Badge>
          ) : undefined
        }
        action={
          href || added ? undefined : (
            <OneButton action={action} intent={`add:${starter.id}`}>
              {isInstead(handbook, starter) ? <LocaleDraft.UseStarterInstead /> : <LocaleDrafts.AddStarter />}
            </OneButton>
          )
        }
      >
        {starter.description}
      </Item>
    )
  }
  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={<LocaleDraft.StartersTitle />} lede={<LocaleDraft.StartersLede />}>
      <Section title={<LocaleDraft.StartersOthers />}>
        <Note>
          <LocaleDraft.StartersOthersNote />
        </Note>
        <FindStarter at={`${at}/starters`} candidates={others.filter(({ questions }) => questions).map(({ id, title, description }) => ({ start: id, title, about: description }))} />
        <Folds>
          {bySubject.map(({ subject, about }) => (
            <Fold key={subject} value={subject} title={SUBJECT_NAMES[subject]} note={about.map(({ title }) => title).join(' · ')}>
              <Items>{about.map(item)}</Items>
            </Fold>
          ))}
          {rest.length > 0 ? (
            <Fold value="others" title={<LocaleDraft.StartersRest />} note={<LocaleDraft.StartersRestNote count={rest.length} />}>
              <Items>{rest.map(item)}</Items>
            </Fold>
          ) : null}
        </Folds>
      </Section>
      <Section title={<LocaleDraft.Blanks />}>
        <Items>
          {BLANKS.map((blank) => (
            <Item key={blank.id} href={`${at}/starters/${blank.id}`} title={blank.title}>
              {blank.description}
            </Item>
          ))}
        </Items>
      </Section>
    </Page>
  )
}
