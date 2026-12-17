import type { Metadata } from 'next'
import { Badge } from '@fairgarden/design/feedback/badge'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { takeStarter } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { BLANKS } from '@fairgarden/procedure/lib/handbook/blanks'
import { checklistOf } from '@fairgarden/procedure/lib/handbook/checklist'
import { isAdded, isInstead, STARTERS, type Starter } from '@fairgarden/procedure/lib/handbook/starters'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDraft.StartersTitle.text() }
}

/**
 * Whatever is not on the checklist: a blank one to fill in, for anything at
 * all, and what other groups have written. What runs a group from day to day
 * is in view, and what it comes to later is folded away.
 */
export default async function StartersPage({ params }: { params: Promise<DraftParams> }) {
  const { place, draft, handbook } = await editorOf(params, '/starters')
  const action = takeStarter.bind(null, place, draft.id)
  const at = `/drafts/${draft.id}`
  // An example of something on the list is offered there, beside its questions.
  const listed = new Set(checklistOf(handbook).flatMap(({ starters }) => starters.map(({ id }) => id)))
  const others = STARTERS.filter(({ id }) => !listed.has(id))
  const [now, later] = [others.filter(({ stage }) => stage === 'running'), others.filter(({ stage }) => stage !== 'running')]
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
      <Section title={<LocaleDraft.Blanks />}>
        <Items>
          {BLANKS.map((blank) => (
            <Item key={blank.id} href={`${at}/starters/${blank.id}`} title={blank.title}>
              {blank.description}
            </Item>
          ))}
        </Items>
      </Section>
      <Section title={<LocaleDraft.StartersOthers />}>
        <Note>
          <LocaleDraft.StartersOthersNote />
        </Note>
        <Items>{now.map(item)}</Items>
        {later.length > 0 ? (
          <Folded title={<LocaleDraft.StartersLater count={later.length} />}>
            <Items>{later.map(item)}</Items>
          </Folded>
        ) : null}
      </Section>
    </Page>
  )
}
