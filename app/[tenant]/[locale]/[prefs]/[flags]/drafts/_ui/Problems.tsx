import type { ReactNode } from 'react'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts as Words } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { wordsOf } from '@fairgarden/procedure/lib/handbook/consistent'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Problem, Subject } from '@fairgarden/procedure/lib/handbook/structure'
import { Link } from '@fairgarden/procedure/lib/link'
import { ColorOtherwise } from '@fairgarden/procedure/lib/ui/ColorOtherwise'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** What taking all of the year's dues keeps those who pay in parts from. */
export function DuesWhole({ code, what }: { code: 'dues-whole-to-vote' | 'dues-whole-to-stand'; what?: string }) {
  if (code === 'dues-whole-to-vote') return what ? <Words.ProblemDuesWholeToVoteSent what={what} /> : <Words.ProblemDuesWholeToVote />
  return what ? <Words.ProblemDuesWholeToStandSent what={what} /> : <Words.ProblemDuesWholeToStand />
}

/** What is wrong, in words. */
function Said({ problem: { code, what = '', disagrees, finding, before = '', own, color = 'green', said }, problem, handbook }: { problem: Problem; handbook: Handbook }): ReactNode {
  switch (code) {
    case 'organization-unnamed':
      return <Words.ProblemOrganizationUnnamed />
    case 'organization-without-time-zone':
      return <Words.ProblemOrganizationWithoutTimeZone />
    case 'policy-untitled':
      return <Words.ProblemPolicyUntitled />
    case 'policy-unfinished-sentence':
      return <Words.ProblemPolicyUnfinishedSentence />
    case 'policy-empty':
      return <Words.ProblemPolicyEmpty />
    case 'policy-unplaced':
      return <Words.ProblemPolicyUnplaced />
    case 'policy-placed-twice':
      return <Words.ProblemPolicyPlacedTwice />
    case 'policy-unused':
      return <Words.ProblemPolicyUnused />
    case 'answer-reworded':
      return <Words.ProblemAnswerReworded what={what} before={before} />
    case 'answer-unknown':
      return <Words.ProblemAnswerUnknown what={what} />
    case 'who-is-nobody':
      return <Words.ProblemWhoIsNobody what={what} />
    case 'color-is-nobodys':
      return <Words.ProblemColorIsNobodys what={what} color={color} />
    case 'color-said-otherwise':
      return (
        <>
          <ColorOtherwise said={said} color={problem.color} what={problem.what} /> <Words.ProblemColorSaidOtherwise />
        </>
      )
    case 'who-is-several':
      return <Words.ProblemWhoIsSeveral what={what} />
    case 'value-missing':
      return <Words.ProblemValueMissing what={what} />
    case 'fact-unlabelled':
      return <Words.ProblemFactUnlabelled />
    case 'fact-without-choices':
      return <Words.ProblemFactWithoutChoices what={what} />
    case 'fact-unused':
      return <Words.ProblemFactUnused what={what} />
    case 'requirement-empty':
      return <Words.ProblemRequirementEmpty />
    case 'condition-stale':
      return <Words.ProblemConditionStale />
    case 'permission-without-requirements':
      return <Words.ProblemPermissionWithoutRequirements />
    case 'choice-without-outcomes':
      return <Words.ProblemChoiceWithoutOutcomes />
    case 'choice-without-otherwise':
      return <Words.ProblemChoiceWithoutOtherwise />
    case 'case-without-outcome':
      return <Words.ProblemCaseWithoutOutcome />
    case 'example-incomplete':
      return <Words.ProblemExampleIncomplete what={what} />
    case 'example-stale':
      return <Words.ProblemExampleStale what={what} />
    case 'example-untitled':
      return <Words.ProblemExampleUntitled />
    case 'examples-need-yes':
      return <Words.ProblemExamplesNeedYes />
    case 'examples-need-no':
      return <Words.ProblemExamplesNeedNo />
    case 'examples-need-outcome':
      return <Words.ProblemExamplesNeedOutcome what={what} />
    case 'examples-skip-requirement':
      return <Words.ProblemExamplesSkipRequirement what={what} />
    case 'inherited-changed':
      return <Words.ProblemInheritedChanged what={what} />
    case 'repository-changed':
      return <Words.ProblemRepositoryChanged what={what} />
    case 'belongs-in-bylaws':
      return <Words.ProblemBelongsInBylaws />
    case 'belongs-in-pnp':
      return <Words.ProblemBelongsInPnp />
    case 'votes-outside-meeting':
      return <Words.ProblemVotesOutsideMeeting />
    case 'bylaws-changes-differ':
      return <Words.ProblemBylawsChangesDiffer />
    case 'bylaws-changes-unread':
      return <Words.ProblemBylawsChangesUnread />
    case 'standard-unknown':
      return <Words.ProblemStandardUnknown what={what} />
    case 'standard-twice':
      return <Words.ProblemStandardTwice what={what} />
    case 'standard-kind':
      return <Words.ProblemStandardKind what={what} />
    case 'standard-untold':
      return <Words.ProblemStandardUntold what={what} />
    case 'agreement-unknown':
      return <Words.ProblemAgreementUnknown what={what} />
    case 'agreement-twice':
      return <Words.ProblemAgreementTwice what={what} />
    case 'set-in-unknown':
      return <Words.ProblemSetInUnknown what={what} />
    case 'set-by-unknown':
      return <Words.ProblemSetByUnknown what={what} />
    case 'routine-twice':
      return <Words.ProblemRoutineTwice what={what} />
    case 'routine-without-procedure':
      return <Words.ProblemRoutineWithoutProcedure what={what} />
    case 'carries-out-unknown':
      return <Words.ProblemCarriesOutUnknown what={what} />
    case 'agenda-about-unknown':
      return <Words.ProblemAgendaAboutUnknown what={what} />
    case 'agenda-body-unknown':
      return <Words.ProblemAgendaBodyUnknown what={what} />
    case 'agenda-from-unknown':
      return <Words.ProblemAgendaFromUnknown what={what} />
    case 'agenda-to-unknown':
      return <Words.ProblemAgendaToUnknown what={what} />
    case 'agenda-line-twice':
      return <Words.ProblemAgendaLineTwice what={what} />
    case 'agenda-without-month':
      return <Words.ProblemAgendaWithoutMonth what={what} />
    case 'agenda-month-not-its':
      return <Words.ProblemAgendaMonthNotIts what={what} />
    case 'policies-inconsistent':
      return finding ? <Words.ProblemPoliciesInconsistent what={what} says={Object.values(wordsOf(handbook, finding)).join(' ')} /> : null
    case 'dues-paid-otherwise':
      return <Words.ProblemDuesPaidOtherwise what={what} />
    case 'dues-collected-otherwise':
      return (
        <>
          <Words.ProblemDuesCollectedOtherwise what={what} /> {own ? <Words.ProblemDuesCollectedOwn /> : <Words.ProblemDuesCollectedAgain />}
        </>
      )
    case 'dues-whole-to-vote':
    case 'dues-whole-to-stand':
      return (
        <>
          <DuesWhole code={code} what={what} /> {own ? <Words.ProblemDuesWholeOwn /> : <Words.ProblemDuesWholeAgain />}
        </>
      )
    case 'bylaws-long':
      return <Words.ProblemBylawsLong count={Number(what)} />
    case 'procedure-untitled':
      return <Words.ProblemProcedureUntitled />
    case 'procedure-unplaced':
      return <Words.ProblemProcedureUnplaced />
    case 'procedure-placed-twice':
      return <Words.ProblemProcedurePlacedTwice />
    case 'procedure-without-steps':
      return <Words.ProblemProcedureWithoutSteps />
    case 'step-empty':
      return <Words.ProblemStepEmpty what={what} />
    case 'step-unknown-policy':
      return <Words.ProblemStepUnknownPolicy what={what} />
    case 'step-unknown-goto':
      return <Words.ProblemStepUnknownGoto what={what} />
    case 'step-no-otherwise':
      return <Words.ProblemStepNoOtherwise what={what} />
    case 'position-untitled':
      return <Words.ProblemPositionUntitled />
    case 'position-unknown-body':
      return <Words.ProblemPositionUnknownBody />
    case 'position-on-nothing':
      return <Words.ProblemPositionOnNothing />
    case 'position-titled-alike':
      return <Words.ProblemPositionTitledAlike />
    case 'question-unplaced':
      return <Words.ProblemQuestionUnplaced what={what} />
    case 'question-without-options':
      return <Words.ProblemQuestionWithoutOptions what={what} />
    case 'question-after-nothing':
      return <Words.ProblemQuestionAfterNothing what={what} />
    case 'budget-without-year':
      return <Words.ProblemBudgetWithoutYear />
    case 'budget-off-fiscal-year':
      return <Words.ProblemBudgetOffFiscalYear what={what} />
    case 'budget-without-fiscal-year':
      return <Words.ProblemBudgetWithoutFiscalYear />
    case 'budget-year-twice':
      return <Words.ProblemBudgetYearTwice what={what} />
    case 'budgets-kept':
      return <Words.ProblemBudgetsKept what={what} />
    case 'spending-rule-unknown':
      return <Words.ProblemSpendingRuleUnknown what={what} />
    case 'spending-rule-twice':
      return <Words.ProblemSpendingRuleTwice what={what} />
    case 'spending-rule-kind':
      return <Words.ProblemSpendingRuleKind />
    case 'budget-spender-unknown':
      return <Words.ProblemBudgetSpenderUnknown what={what} />
    case 'committee-without-head':
      return <Words.ProblemCommitteeWithoutHead />
    case 'more-appointed-than-directors':
      return <Words.ProblemMoreAppointedThanDirectors what={what} />
    case 'committee-head-unknown':
      return <Words.ProblemCommitteeHeadUnknown what={what} />
    case 'binding-unknown-who':
      return <Words.ProblemBindingUnknownWho what={what} />
    case 'binding-unknown-policy':
      return <Words.ProblemBindingUnknownPolicy what={what} />
    case 'binding-to-nothing':
      return <Words.ProblemBindingToNothing />
    case 'binding-signed-by-many':
      return <Words.ProblemBindingSignedByMany />
    case 'binding-term-misfit':
      return <Words.ProblemBindingTermMisfit what={what} />
    case 'binding-terms-differ':
      return <Words.ProblemBindingTermsDiffer what={what} />
    case 'affiliate-unnamed':
      return <Words.ProblemAffiliateUnnamed />
    case 'affiliate-unknown-affiliation':
      return <Words.ProblemAffiliateUnknownAffiliation what={what} />
    case 'affiliate-same-address':
      return <Words.ProblemAffiliateSameAddress what={what} />
    case 'affiliate-is-nothing':
      return <Words.ProblemAffiliateIsNothing />
    case 'chapter-untitled':
      return <Words.ProblemChapterUntitled />
    case 'chapter-unknown-owner':
      return <Words.ProblemChapterUnknownOwner />
    case 'chapter-unowned':
      return <Words.ProblemChapterUnowned />
    case 'chapter-unknown-content':
      return <Words.ProblemChapterUnknownContent />
    case 'section-empty':
      return <Words.ProblemSectionEmpty what={what} />
    case 'section-unknown-policy':
      return <Words.ProblemSectionUnknownPolicy what={what} />
    case 'section-also-without-words':
      return <Words.ProblemSectionAlsoWithoutWords what={what} />
    case 'passage-not-in-words':
      return <Words.ProblemPassageNotInWords what={what} />
    case 'passage-unknown-policy':
      return <Words.ProblemPassageUnknownPolicy what={what} />
    case 'passage-without-rule':
      return <Words.ProblemPassageWithoutRule what={what} />
    case 'passage-named-twice':
      return <Words.ProblemPassageNamedTwice what={what} />
    case 'inconsistency-twice':
      return <Words.ProblemInconsistencyTwice what={what} />
    case 'inconsistency-unknown-policy':
      return <Words.ProblemInconsistencyUnknownPolicy what={what} />
    case 'policies-disagree':
      return <Words.ProblemPoliciesDisagree what={what} says={disagrees?.says ?? ''} other={disagrees?.other ?? ''} otherSays={disagrees?.otherSays ?? ''} />
  }
}

/** What a problem is about, and where in a draft it is put right. */
export const subjectOf = ({ about, code }: Pick<Problem, 'about' | 'code'>, handbook: Handbook, draft: string): { title: string | undefined; href: string } => {
  const at = `/drafts/${draft}`
  switch (about.kind) {
    case 'policy':
      return { title: handbook.policies[about.id]?.title, href: `${at}/policies/${about.id}` }
    case 'procedure':
      return { title: handbook.procedures[about.id]?.title, href: `${at}/procedures/${about.id}` }
    case 'chapter':
      return { title: handbook.pnp.chapters.find(({ id }) => id === about.id)?.title, href: `${at}/outline` }
    case 'article':
      return { title: handbook.bylaws.articles.find(({ id }) => id === about.id)?.title, href: `${at}/bylaws` }
    case 'organization':
      // Its name is asked with what it is for; the rest of what it is, with its chapters.
      return { title: handbook.organization.name, href: code === 'organization-unnamed' ? `${at}/checklist/name-and-purpose` : `${at}/outline` }
    case 'origin':
      return { title: handbook.origins[about.id]?.name, href: `${at}/inherit` }
    case 'position':
      return { title: handbook.positions[about.id]?.title, href: `${at}/structure` }
    case 'committee':
      return { title: handbook.committees[about.id]?.name, href: `${at}/structure` }
    case 'affiliation':
      return { title: handbook.affiliations[about.id]?.name, href: `${at}/affiliates` }
    case 'affiliate':
      return { title: handbook.affiliates[about.id]?.name, href: `${at}/affiliates` }
    case 'bylaws':
      return { title: undefined, href: `${at}/bylaws` }
    case 'inconsistencies':
      return { title: undefined, href: `${at}/inconsistencies` }
    case 'repository':
      return { title: undefined, href: at }
  }
}

/** What has no title yet, or never does. */
function Untitled({ about }: { about: Subject }) {
  if (about.kind === 'organization') return <Words.YourOrganization />
  if (about.kind === 'bylaws') return <Words.WriteBylaws />
  if (about.kind === 'inconsistencies') return <Words.DraftInconsistencies />
  if (about.kind === 'repository') return <Locale.InRepository />
  return about.id
}

/** Problems, each with a way to where it is put right; or without one, on the page that does, or `named` where there is none. */
export function Problems({ problems, handbook, draft, named = false }: { problems: readonly Problem[]; handbook: Handbook; draft?: string; named?: boolean }) {
  return (
    <ul className={styles.list}>
      {problems.map((problem, index) => {
        const subject = draft || named ? subjectOf(problem, handbook, draft ?? '') : undefined
        return (
          <li key={index}>
            {subject ? (
              <>
                {draft ? <Link href={subject.href}>{subject.title || <Untitled about={problem.about} />}</Link> : <strong>{subject.title || <Untitled about={problem.about} />}</strong>}{' '}
              </>
            ) : null}
            <Said problem={problem} handbook={handbook} />
          </li>
        )
      })}
    </ul>
  )
}
