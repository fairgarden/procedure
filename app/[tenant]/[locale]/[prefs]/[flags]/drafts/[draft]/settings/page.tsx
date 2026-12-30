import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { draftHandbook, inForce } from '@fairgarden/procedure/lib/drafts'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { settingsOf } from '@fairgarden/procedure/lib/draft-settings'
import { committeeRef, groupName, knownIn } from '@fairgarden/procedure/lib/groups'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { Link } from '@fairgarden/procedure/lib/link'
import { adHocGroupsOf, namesOf } from '@fairgarden/procedure/lib/people'
import { KeepDraftAnswer } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftAnswers'
import { DraftDetails } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftDetails'
import { GroupName, groupsIn } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Groups'
import { Referred } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Referred'
import { ReferForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Referring'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { Fold, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { KeptRefusal } from '@fairgarden/procedure/lib/ui/KeptAnswer'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'
import { onDraft, referDraft, saveDetails } from '../../actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Settings.text() }
}

/**
 * What is done to a draft itself, rather than to what is in it: what it is
 * called and whom it is for, leaving it to another committee, and taking it
 * back or giving it up. For whoever can do any of that. To anybody else, and to
 * whoever pressed something here once it was too late for that, it says so, and
 * where the draft is.
 */
export default async function SettingsPage({ params, searchParams }: PageProps<DraftParams>) {
  const { site, place, standing, draft } = await draftOf({ params, searchParams }, '/settings')
  const at = `/drafts/${draft.id}`
  const { handbook: current, adoption } = await inForce(site.tenant)
  const { editable, referring, elsewhere, theirs, settles } = await settingsOf(draft, standing, current)
  // What the buttons here are answered is kept around the page, whichever of the two it is by then: see `KeepAnswer`.
  const keeping = { draft: draft.id, action: onDraft.bind(null, place, draft.id, ''), now: `${draft.state} ${settles}`, at: new Date().getTime(), drawn: `${draft.state} ${draft.head ?? ''}` }
  if (!settles) {
    return (
      <KeepDraftAnswer {...keeping}>
        <Page trail={trailOf(draft)} title={<LocaleDrafts.Settings />}>
          <Stack>
            <KeptRefusal now={keeping.now} />
            <p>
              <LocaleDrafts.SettingsNone />
            </p>
            <Stack row>
              <Button icon="arrow_forward" render={<Link href={at} />} nativeButton={false}>
                <LocaleDrafts.SettingsToDraft />
              </Button>
            </Stack>
          </Stack>
        </Page>
      </KeepDraftAnswer>
    )
  }
  const [handbook, adHoc, names] = await Promise.all([draftHandbook(draft), adHocGroupsOf(site.tenant), namesOf(site.tenant, draft.referrals.map(({ by }) => by), await Locale.Unnamed.text())])
  // As the draft would have them too: a committee it makes can be given work in it.
  const known = knownIn({ ...handbook, committees: { ...current.committees, ...handbook.committees } }, adHoc)
  // The draft's own, for a blank slate: there is none in force to go by.
  const { organization } = adoption ? current : handbook
  const committeeName = (id: string) => groupName(committeeRef(id), known) ?? id
  const asOption = (id: string) => ({ value: id, label: committeeName(id) })
  const decides = Boolean(current.pnp.changes.referredDecide)
  const refer = referDraft.bind(null, place, draft.id)
  return (
    <KeepDraftAnswer {...keeping}>
      <Page trail={trailOf(draft)} title={<LocaleDrafts.Settings />}>
        {/* Taken out of review by somebody else, there is no button for that any more. */}
        <KeptRefusal now={keeping.now} here={[...(editable && draft.state === 'review' ? ['reopen:draft'] : []), ...(editable && (draft.author === standing.sub || standing.officer) ? ['close:draft'] : [])]} />
        {draft.referrals.length > 0 ? (
          <Section title={<LocaleDrafts.ReferredTitle />}>
            {draft.referrals.map(({ from, to, by, at: time }) => (
              <Stack key={from} tight>
                <p>
                  <Referred from={committeeName(from)} to={committeeName(to)} name={names.get(by) ?? by} date={localTo(organization, new Date(time))} decides={decides} />
                </p>
                {theirs.includes(from) ? (
                  <OneButton action={refer} intent={`back:${from}`} icon="undo">
                    <LocaleDrafts.ReferTakeBack />
                  </OneButton>
                ) : null}
              </Stack>
            ))}
          </Section>
        ) : null}
        {editable ? (
          <>
            <Section title={<LocaleDrafts.EditDetails />}>
              <DraftDetails action={saveDetails.bind(null, place, draft.id)} groups={groupsIn(known).map((group) => ({ value: group, label: <GroupName group={group} known={known} /> }))} submit={<LocaleDrafts.SaveDetails />} draft={draft} />
            </Section>
            {draft.state === 'review' || referring.length > 0 ? (
              <Folds>
                {draft.state === 'review' ? (
                  <Fold value="take-back" title={<LocaleDrafts.TakeBackFold />} note={<LocaleDrafts.TakeBackNote />}>
                    <p>
                      <LocaleDrafts.TakeBackAbout />
                    </p>
                    <OneButton
                      apart
                      intent="reopen:draft"
                      icon="undo"
                      confirm={{ title: <LocaleDrafts.TakeBackAsk />, about: <LocaleDrafts.TakeBackAbout />, yes: <LocaleDrafts.TakeBack />, no: <LocaleDrafts.TakeBackLeave /> }}
                    >
                      <LocaleDrafts.TakeBack />
                    </OneButton>
                  </Fold>
                ) : null}
                {referring.length > 0 ? (
                  <Fold value="refer" title={<LocaleDrafts.Refer />} note={<LocaleDrafts.ReferNote />}>
                    <Note>{decides ? <LocaleDrafts.ReferAboutDecides /> : <LocaleDrafts.ReferAbout />}</Note>
                    <ReferForm key={draft.referrals.length} action={refer} from={referring.map(asOption)} to={elsewhere.map(asOption)} />
                  </Fold>
                ) : null}
              </Folds>
            ) : null}
            {draft.author === standing.sub || standing.officer ? (
              <Section plain>
                <OneButton
                  apart
                  intent="close:draft"
                  destructive
                  quiet
                  icon="close"
                  confirm={{ title: <LocaleDrafts.GiveUpAsk title={draft.title} />, about: <LocaleDrafts.GiveUpAbout />, yes: <LocaleDrafts.GiveUp />, no: <LocaleDrafts.GiveUpKeep /> }}
                >
                  <LocaleDrafts.GiveUp />
                </OneButton>
              </Section>
            ) : null}
          </>
        ) : null}
      </Page>
    </KeepDraftAnswer>
  )
}
