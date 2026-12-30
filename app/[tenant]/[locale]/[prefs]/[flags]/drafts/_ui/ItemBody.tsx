import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { couldSettle, isOpen, questionsIn, readersOfItem, shownWith, standingOfItem, whoseIs, writtenFor, type Item, type Whose } from '@fairgarden/procedure/lib/handbook/checklist'
import { clashesIn } from '@fairgarden/procedure/lib/handbook/meeting-days'
import { policiesIn, type Handbook, type Policy } from '@fairgarden/procedure/lib/handbook/model'
import type { Question } from '@fairgarden/procedure/lib/handbook/questions'
import { compareOn } from '@fairgarden/procedure/lib/comparing'
import { whoThereIs } from '@fairgarden/procedure/lib/handbook/who'
import { href, type Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import type { Site } from '@fairgarden/procedure/lib/site'
import { whenFree, type WhoMeets } from '@fairgarden/procedure/lib/when-free'
import { ClashList } from '@fairgarden/procedure/lib/ui/Clashes'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { InNumbers } from '@fairgarden/procedure/lib/ui/InNumbers'
import { InTheApps } from '@fairgarden/procedure/lib/ui/InTheApps'
import { Item as Listed, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Note, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { LeftOut } from './LeftOut'
import { ReadBy, WillBeRead } from './ReadBy'
import { WithVoters } from './WithVoters'
import { PolicyText, Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { Words } from '@fairgarden/procedure/lib/ui/Words'
import { BasicForm, HaveForm, SkipForm } from './BasicForm'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { FindingList } from '@fairgarden/procedure/lib/ui/Inconsistencies'

/** A rule as it reads. */
function Rule({ handbook, policy, locale, held }: { handbook: Handbook; policy: Policy; locale?: string; /** A parent's, which it says itself who can read. */ held: boolean }) {
  return (
    <>
      {held ? null : (
        <>
          <WithVoters handbook={handbook} id={policy.id} />
          <ReadBy handbook={handbook} id={policy.id} />
        </>
      )}
      <PolicyText policy={policy} currency={handbook.organization.currency} />
      <InTheApps handbook={handbook} id={policy.id} locale={locale} />
      <InNumbers policy={policy} />
    </>
  )
}

/** What settles it now. */
function Settled({ handbook, item, locale, draft }: { handbook: Handbook; item: Item; locale?: string; draft?: string }) {
  const written = writtenFor(handbook, item)
  const { sections, procedures, policies, committees, programs } = written
  const whose = ({ holder, fixed }: Whose) => (holder ? <LocaleDrafts.ItemFrom name={holder.name} /> : fixed ? <LocaleDrafts.ItemInRepository /> : undefined)
  const from = (thing: Whose) => (thing.fixed ? <Note>{whose(thing)}</Note> : null)
  // Shown with what the bylaws say, and no part of them.
  const beside = (id: string) => {
    const chapter = sections.length > 0 ? handbook.pnp.chapters.find(({ policies }) => policies.includes(id)) : undefined
    return chapter ? (
      <Note>
        <LocaleDrafts.ItemInChapter chapter={chapter.title} />
      </Note>
    ) : null
  }
  return (
    <>
      {sections.map(({ section, holder, fixed }) => {
        const policy = section.policy ? handbook.policies[section.policy] : undefined
        return (
          <Stack tight key={`${holder?.id ?? ''}/${section.id}`}>
            <h3 className={type.typeSubhead}>{section.title || policy?.title}</h3>
            {from({ holder, fixed })}
            <Words>{section.text}</Words>
            {policy ? <Rule handbook={handbook} policy={policy} locale={locale} held={holder !== undefined} /> : null}
          </Stack>
        )
      })}
      {policies.map(({ policy, holder, fixed }) => (
        <Stack tight key={policy.id}>
          <h3 className={type.typeSubhead}>{draft && !fixed ? <TextLink render={<Link href={`/drafts/${draft}/policies/${policy.id}`} />}>{policy.title}</TextLink> : policy.title}</h3>
          {from({ holder, fixed })}
          {beside(policy.id)}
          <Rule handbook={handbook} policy={policy} locale={locale} held={holder !== undefined} />
        </Stack>
      ))}
      {/* What most people come back to change. */}
      {shownWith(handbook, item, written).map((id) => {
        const policy = handbook.policies[id]
        const { holder, fixed } = whoseIs(handbook, { kind: 'policies', id })
        return (
          <Stack tight key={id}>
            <h3 className={type.typeSubhead}>{draft && !fixed ? <TextLink render={<Link href={`/drafts/${draft}/policies/${id}`} />}>{policy.title}</TextLink> : policy.title}</h3>
            {from({ holder, fixed })}
            <Rule handbook={handbook} policy={policy} locale={locale} held={holder !== undefined} />
          </Stack>
        )
      })}
      {procedures.length > 0 ? (
        <Items>
          {procedures.map(({ procedure: { id, title, purpose }, holder, fixed }) => (
            <Listed
              key={id}
              href={draft && !fixed ? `/drafts/${draft}/procedures/${id}` : undefined}
              title={title}
              meta={whose({ holder, fixed })}
            >
              {purpose}
            </Listed>
          ))}
        </Items>
      ) : null}
      {programs.length > 0 ? (
        <Items>
          {programs.map(({ program: { id, title, intro }, fixed }) => (
            <Listed key={id} href={draft ? (fixed ? undefined : `/drafts/${draft}/programs/${id}`) : `/programs/${id}`} title={title} meta={fixed ? <LocaleDrafts.ItemInRepository /> : undefined}>
              {intro}
            </Listed>
          ))}
        </Items>
      ) : null}
      {committees.length > 0 ? (
        <Items>
          {committees.map(({ committee: { id, name, purpose }, fixed }) => (
            <Listed key={id} href={draft && !fixed ? `/drafts/${draft}/structure` : undefined} title={name} meta={fixed ? <LocaleDrafts.ItemInRepository /> : undefined}>
              {purpose}
            </Listed>
          ))}
        </Items>
      ) : null}
    </>
  )
}

/** Which items ask on which day somebody meets, and who that is. */
const MEETS: Readonly<Record<string, WhoMeets>> = { meetings: 'membership', leading: 'board' }

/** When they are free, on its way: only where the day is theirs to pick here. */
const freeFor = async (site: Site, place: Place, { id }: Item, questions: readonly Question[]) => {
  const lasts = questions.find((question) => question.id === 'lasts')
  if (!Object.hasOwn(MEETS, id) || lasts?.kind !== 'choice') return undefined
  const asked = await whenFree(site, MEETS[id], Number(lasts.value))
  // For the length it has now, and where to ask for the one that is picked instead.
  return asked && { ...asked, from: href(`/when-free/${MEETS[id]}`, place) }
}

/**
 * One item, and every way to check it off: its questions first where it has
 * them, then an example, what is there already, and a blank page. Without a
 * `draft`, whichever way is taken starts one; without an `action`, it is there
 * to read.
 */
export async function ItemBody({
  site,
  handbook,
  item,
  place,
  draft,
  action,
  next,
  toChange = false,
}: {
  site: Site
  handbook: Handbook
  item: Item
  /** Of the page. */
  place: Place
  draft?: string
  action?: EditorAction
  /** The one to go on to. */
  next?: { title: string; href: string }
  /** It is as it is in force, and the draft has not touched it: its answers are what they came for. */
  toChange?: boolean
}) {
  const standing = standingOfItem(handbook, item)
  const { sections, procedures, policies, committees, programs } = writtenFor(handbook, item)
  const written: Whose[] = [...sections, ...procedures, ...policies]
  // Not only a parent's, or the repository's, which are nobody's to write over here.
  const ours = item.makes !== undefined || written.some(({ fixed }) => !fixed)
  // Beside a parent's, a group can write its own. The repository's is its own already.
  const changeable = ours || written.some(({ holder }) => holder)
  const have = couldSettle(handbook, item)
  // The questions write what their own example is, so it is only another one that is worth offering beside them.
  const examples = item.starters.filter(({ questions }) => !item.form || !questions)
  const started = Object.values(handbook.procedures).find(({ covers }) => covers === item.id)
  const at = `/drafts/${draft}`
  // The day it says is one that something else is on.
  const here = new Set([...sections.flatMap(({ section }) => policiesIn(section)), ...policies.map(({ policy }) => policy.id)])
  // Something in it does not go with the rest of the documents, such as what is in a month without a meeting: what becomes of it is asked again, in view, also before there is a draft.
  const findings = standing === 'settled' ? (await compareOn(site, handbook)).findings.filter((finding) => here.has(finding.in)) : []
  const again = action !== undefined && standing === 'settled' && changeable && (draft !== undefined || findings.length > 0)
  const asks = item.form && action && (isOpen(standing) || again) ? questionsIn(handbook, item.form) : []
  const free = await freeFor(site, place, item, asks)
  const clashes = standing === 'settled' ? clashesIn(handbook).filter(({ ours, theirs }) => here.has('policy' in ours ? ours.policy : theirs.policy)) : []
  return (
    <>
      <Prose>{item.why}</Prose>

      {standing === 'settled' ? (
        <>
          <Section title={committees.length > 0 ? <LocaleDrafts.ItemCommittees count={committees.length} /> : programs.length > 0 ? <LocaleDrafts.ItemPrograms count={programs.length} /> : item.place === 'bylaws' ? <LocaleDrafts.ItemReads /> : <LocaleDrafts.ItemWritten />}>
            <Settled handbook={handbook} item={item} locale={place.locale} draft={draft} />
            {clashes.length > 0 ? (
              <Stack tight>
                <h3 className={type.typeSubhead}>
                  <LocaleDrafts.ClashesTitle count={clashes.length} />
                </h3>
                <p>
                  <Locale.ClashesAbout />
                </p>
                <ClashList clashes={clashes} />
              </Stack>
            ) : null}
            {findings.length > 0 ? (
              <Stack tight>
                <h3 className={type.typeSubhead}>
                  <Locale.DisagreementsTitle />
                </h3>
                <FindingList findings={findings} handbook={handbook} />
              </Stack>
            ) : null}
            <Stack row>
              {draft && !toChange ? (
                <Button variant={next ? undefined : 'solid'} icon="chevron_left" render={<Link href={at} />} nativeButton={false}>
                  <LocaleDrafts.ItemBack />
                </Button>
              ) : null}
              {next && !toChange ? (
                <Button variant="solid" icon="arrow_forward" iconPosition="end" render={<Link href={next.href} />} nativeButton={false}>
                  <LocaleDrafts.ItemFollowing />: {next.title}
                </Button>
              ) : null}
            </Stack>
            {action && !draft && changeable && !(again && item.form) ? (
              <OneButton action={action} intent="open" icon={item.makes ? 'add' : 'edit'}>
                {item.makes ? <LocaleDrafts.ItemAddMore /> : <LocaleDrafts.ItemChange />}
              </OneButton>
            ) : null}
          </Section>
          {again && item.form ? (
            <Section>
              <Folded title={item.makes ? <LocaleDrafts.ItemMore /> : ours ? <LocaleDrafts.ItemAgain /> : <LocaleDrafts.ItemOwn />} open={ours && (toChange || findings.length > 0)}>
                <Note>{item.makes ? <LocaleDrafts.ItemMoreNote /> : ours ? <LocaleDrafts.ItemAgainNote /> : <LocaleDrafts.ItemOwnNote />}</Note>
                <LeftOut handbook={handbook} form={item.form} questions={asks} />
                <BasicForm questions={asks} free={free} currency={handbook.organization.currency} who={whoThereIs(handbook)} action={action} />
              </Folded>
              {draft && ours && item.place === 'bylaws' ? (
                <Folded title={<LocaleDrafts.ItemByHand />}>
                  <Note>
                    <LocaleDrafts.ItemByHandNote />
                  </Note>
                  <Items>
                    {sections.flatMap(({ section, fixed }) => {
                      const policy = section.policy && !fixed ? handbook.policies[section.policy] : undefined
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
            <OneButton action={action} intent="take" icon="restart_alt">
              <LocaleDrafts.ItemTakeUp />
            </OneButton>
          ) : null}
        </>
      ) : null}

      {action && isOpen(standing) ? (
        <>
          <WillBeRead readers={readersOfItem(handbook, item)} />
          {draft && standing === 'started' ? (
            <Section>
              <Note>
                <LocaleDrafts.ItemStartedNote />
              </Note>
              <Stack row>
                <Button variant="solid" icon="arrow_forward" render={<Link href={started ? `${at}/procedures/${started.id}` : `${at}/bylaws`} />} nativeButton={false}>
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
              <LeftOut handbook={handbook} form={item.form} questions={asks} />
              <BasicForm questions={asks} free={free} currency={handbook.organization.currency} who={whoThereIs(handbook)} action={action} />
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
                  <OneButton action={action} intent={`example:${example.id}`} icon="add">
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
                  <OneButton action={action} intent="write" icon="edit">
                    <LocaleDrafts.ItemWriteButton />
                  </OneButton>
                ) : null}
              </Stack>
            </Folded>
            {/* Folded away: a box asking why, right under the questions, read as one more of them. Nobody has to say that they do without what nobody lacks. */}
            {item.beside ? null : (
              <Folded title={<LocaleDrafts.ItemSkipFold />}>
                <Note>
                  <LocaleDrafts.ItemSkipNote />
                </Note>
                <SkipForm action={action} />
              </Folded>
            )}
          </Section>
        </>
      ) : null}
    </>
  )
}
