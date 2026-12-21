import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import type from '@fairgarden/design/utils/type.module.css'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { couldSettle, goesBy, isOpen, questionsIn, standingOfItem, writtenFor, type Item } from '@fairgarden/procedure/lib/handbook/checklist'
import { holderOf } from '@fairgarden/procedure/lib/handbook/inherit'
import { policiesIn, type Handbook, type Origin, type Policy } from '@fairgarden/procedure/lib/handbook/model'
import { Link } from '@fairgarden/procedure/lib/link'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { InNumbers } from '@fairgarden/procedure/lib/ui/InNumbers'
import { Item as Listed, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Note, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { LeftOut } from './LeftOut'
import { PolicyText, Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { BasicForm, HaveForm, SkipForm } from './BasicForm'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'

/** A rule as it reads. */
function Rule({ handbook, policy }: { handbook: Handbook; policy: Policy }) {
  return (
    <>
      <PolicyText policy={policy} currency={handbook.organization.currency} />
      <InNumbers policy={policy} />
    </>
  )
}

/** What settles it now. */
function Settled({ handbook, item, draft }: { handbook: Handbook; item: Item; draft?: string }) {
  const { sections, procedures, policies } = writtenFor(handbook, item)
  // The rules its steps turn on, each once: what most people come back to change.
  const shown = new Set([...sections.flatMap(({ section }) => policiesIn(section)), ...policies.map(({ policy }) => policy.id)])
  const used = [...new Set(procedures.flatMap(({ procedure }) => goesBy(procedure)))].filter((id) => !shown.has(id) && Object.hasOwn(handbook.policies, id))
  const from = (holder?: Origin) =>
    holder ? (
      <Note>
        <LocaleDrafts.ItemFrom name={holder.name} />
      </Note>
    ) : null
  return (
    <>
      {sections.map(({ section, holder }) => {
        const policy = section.policy ? handbook.policies[section.policy] : undefined
        return (
          <Stack tight key={`${holder?.id ?? ''}/${section.id}`}>
            <h3 className={type.typeSubhead}>{section.title || policy?.title}</h3>
            {from(holder)}
            <Prose>{section.text}</Prose>
            {policy ? <Rule handbook={handbook} policy={policy} /> : null}
          </Stack>
        )
      })}
      {policies.map(({ policy, holder }) => (
        <Stack tight key={policy.id}>
          <h3 className={type.typeSubhead}>{policy.title}</h3>
          {from(holder)}
          <Rule handbook={handbook} policy={policy} />
        </Stack>
      ))}
      {used.map((id) => {
        const policy = handbook.policies[id]
        const holder = holderOf(handbook, { kind: 'policies', id })
        return (
          <Stack tight key={id}>
            <h3 className={type.typeSubhead}>{draft && !holder ? <TextLink render={<Link href={`/drafts/${draft}/policies/${id}`} />}>{policy.title}</TextLink> : policy.title}</h3>
            {from(holder)}
            <Rule handbook={handbook} policy={policy} />
          </Stack>
        )
      })}
      {procedures.length > 0 ? (
        <Items>
          {procedures.map(({ procedure: { id, title, purpose }, holder }) => (
            <Listed
              key={id}
              href={draft && !holder ? `/drafts/${draft}/procedures/${id}` : undefined}
              title={title}
              meta={holder ? <LocaleDrafts.ItemFrom name={holder.name} /> : undefined}
            >
              {purpose}
            </Listed>
          ))}
        </Items>
      ) : null}
    </>
  )
}

/**
 * One item, and every way to check it off: its questions first where it has
 * them, then an example, what is there already, and a blank page. Without a
 * `draft`, whichever way is taken starts one; without an `action`, it is there
 * to read.
 */
export function ItemBody({
  handbook,
  item,
  draft,
  action,
  next,
  toChange = false,
}: {
  handbook: Handbook
  item: Item
  draft?: string
  action?: EditorAction
  /** The one to go on to. */
  next?: { title: string; href: string }
  /** It is as it is in force, and the draft has not touched it: its answers are what they came for. */
  toChange?: boolean
}) {
  const standing = standingOfItem(handbook, item)
  // Not only a parent's, which is nobody's to write over here.
  const { sections, procedures, policies } = writtenFor(handbook, item)
  const ours = [...sections, ...procedures, ...policies].some(({ holder }) => !holder)
  const have = couldSettle(handbook, item)
  // The questions write what their own example is, so it is only another one that is worth offering beside them.
  const examples = item.starters.filter(({ questions }) => !item.form || !questions)
  const started = Object.values(handbook.procedures).find(({ covers }) => covers === item.id)
  const at = `/drafts/${draft}`
  return (
    <>
      <Prose>{item.why}</Prose>

      {standing === 'settled' ? (
        <>
          <Section title={item.place === 'bylaws' ? <LocaleDrafts.ItemReads /> : <LocaleDrafts.ItemWritten />}>
            <Settled handbook={handbook} item={item} draft={draft} />
            <Stack row>
              {next && !toChange ? (
                <Button variant="solid" render={<Link href={next.href} />} nativeButton={false}>
                  <LocaleDrafts.ItemFollowing />: {next.title}
                </Button>
              ) : null}
              {draft && !toChange ? (
                <Button variant={next ? undefined : 'solid'} render={<Link href={at} />} nativeButton={false}>
                  <LocaleDrafts.ItemBack />
                </Button>
              ) : null}
            </Stack>
            {action && !draft ? (
              <OneButton action={action} intent="open">
                <LocaleDrafts.ItemChange />
              </OneButton>
            ) : null}
          </Section>
          {draft && action && item.form ? (
            <Section>
              <Folded title={ours ? <LocaleDrafts.ItemAgain /> : <LocaleDrafts.ItemOwn />} open={ours && toChange}>
                <Note>{ours ? <LocaleDrafts.ItemAgainNote /> : <LocaleDrafts.ItemOwnNote />}</Note>
                <LeftOut handbook={handbook} form={item.form} questions={questionsIn(handbook, item.form)} />
                <BasicForm questions={questionsIn(handbook, item.form)} currency={handbook.organization.currency} action={action} />
              </Folded>
              {ours && item.place === 'bylaws' ? (
                <Folded title={<LocaleDrafts.ItemByHand />}>
                  <Note>
                    <LocaleDrafts.ItemByHandNote />
                  </Note>
                  <Items>
                    {sections.flatMap(({ section, holder }) => {
                      const policy = section.policy && !holder ? handbook.policies[section.policy] : undefined
                      return policy ? [<Listed key={section.id} href={`${at}/policies/${policy.id}`} title={policy.title} />] : []
                    })}
                    <Listed href={`${at}/bylaws`} title={<LocaleDrafts.ItemEditBylaws />} />
                  </Items>
                </Folded>
              ) : null}
            </Section>
          ) : null}
        </>
      ) : null}

      {standing === 'unneeded' ? (
        <>
          <Note>
            <LocaleDrafts.ItemPutAside />
          </Note>
          {handbook.checklist?.because?.[item.id] ? (
            <p>
              <LocaleDrafts.ItemBecause because={handbook.checklist.because[item.id]} />
            </p>
          ) : null}
          {action ? (
            <OneButton action={action} intent="take">
              <LocaleDrafts.ItemTakeUp />
            </OneButton>
          ) : null}
        </>
      ) : null}

      {action && isOpen(standing) ? (
        <>
          {draft && standing === 'started' ? (
            <Section>
              <Note>
                <LocaleDrafts.ItemStartedNote />
              </Note>
              <Stack row>
                <Button variant="solid" render={<Link href={started ? `${at}/procedures/${started.id}` : `${at}/bylaws`} />} nativeButton={false}>
                  <LocaleDrafts.ItemGoOn />
                </Button>
              </Stack>
            </Section>
          ) : null}
          {item.theirs && item.from ? (
            <Section title={<LocaleDrafts.ItemTheirs name={item.from.name} />}>
              <OneButton action={action} intent="theirs">
                <LocaleDrafts.ItemCopyTheirs />
              </OneButton>
            </Section>
          ) : null}
          {item.form ? (
            <Section>
              <LeftOut handbook={handbook} form={item.form} questions={questionsIn(handbook, item.form)} />
              <BasicForm questions={questionsIn(handbook, item.form)} currency={handbook.organization.currency} action={action} />
            </Section>
          ) : null}
          <Section>
            <Folded title={item.form || item.theirs ? <LocaleDrafts.ItemOtherWays /> : <LocaleDrafts.ItemWrite />} open={!item.form && !item.theirs}>
              {examples.map((example) => (
                <Stack tight key={example.id}>
                  <h3 className={type.typeSubhead}>
                    <LocaleDrafts.ItemExample title={example.title} />
                  </h3>
                  <p>{example.description}</p>
                  <OneButton action={action} intent={`example:${example.id}`}>
                    <LocaleDrafts.AddStarter />
                  </OneButton>
                </Stack>
              ))}
              {have.length > 0 ? (
                <Stack tight>
                  <h3 className={type.typeSubhead}>
                    <LocaleDrafts.ItemHave />
                  </h3>
                  <HaveForm things={have} action={action} />
                </Stack>
              ) : null}
              <Stack tight>
                <h3 className={type.typeSubhead}>
                  <LocaleDrafts.ItemWrite />
                </h3>
                {item.prompts.length > 0 ? (
                  <div>
                    <p>
                      <LocaleDrafts.ItemPrompts />:
                    </p>
                    <ul>
                      {item.prompts.map((prompt) => (
                        <li key={prompt}>{prompt}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {standing === 'open' ? (
                  <OneButton action={action} intent="write">
                    <LocaleDrafts.ItemWriteButton />
                  </OneButton>
                ) : null}
              </Stack>
            </Folded>
            <SkipForm action={action} />
          </Section>
        </>
      ) : null}
    </>
  )
}
