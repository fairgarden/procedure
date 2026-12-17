import type { ReactNode } from 'react'
import { LocaleDrafts as Words } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Problem, Subject } from '@fairgarden/procedure/lib/handbook/structure'
import { Link } from '@fairgarden/procedure/lib/link'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** What is wrong, in words. */
function Said({ problem: { code, what = '' } }: { problem: Problem }): ReactNode {
  switch (code) {
    case 'organization_unnamed':
      return <Words.ProblemOrganizationUnnamed />
    case 'organization_without_time_zone':
      return <Words.ProblemOrganizationWithoutTimeZone />
    case 'policy_untitled':
      return <Words.ProblemPolicyUntitled />
    case 'policy_unfinished_sentence':
      return <Words.ProblemPolicyUnfinishedSentence />
    case 'policy_empty':
      return <Words.ProblemPolicyEmpty />
    case 'policy_unplaced':
      return <Words.ProblemPolicyUnplaced />
    case 'policy_placed_twice':
      return <Words.ProblemPolicyPlacedTwice />
    case 'policy_unused':
      return <Words.ProblemPolicyUnused />
    case 'fact_unlabelled':
      return <Words.ProblemFactUnlabelled />
    case 'fact_without_choices':
      return <Words.ProblemFactWithoutChoices what={what} />
    case 'fact_unused':
      return <Words.ProblemFactUnused what={what} />
    case 'requirement_empty':
      return <Words.ProblemRequirementEmpty />
    case 'condition_stale':
      return <Words.ProblemConditionStale />
    case 'permission_without_requirements':
      return <Words.ProblemPermissionWithoutRequirements />
    case 'choice_without_outcomes':
      return <Words.ProblemChoiceWithoutOutcomes />
    case 'choice_without_otherwise':
      return <Words.ProblemChoiceWithoutOtherwise />
    case 'case_without_outcome':
      return <Words.ProblemCaseWithoutOutcome />
    case 'example_incomplete':
      return <Words.ProblemExampleIncomplete what={what} />
    case 'example_stale':
      return <Words.ProblemExampleStale what={what} />
    case 'example_untitled':
      return <Words.ProblemExampleUntitled />
    case 'examples_need_yes':
      return <Words.ProblemExamplesNeedYes />
    case 'examples_need_no':
      return <Words.ProblemExamplesNeedNo />
    case 'examples_need_outcome':
      return <Words.ProblemExamplesNeedOutcome what={what} />
    case 'examples_skip_requirement':
      return <Words.ProblemExamplesSkipRequirement what={what} />
    case 'inherited_changed':
      return <Words.ProblemInheritedChanged what={what} />
    case 'belongs_in_bylaws':
      return <Words.ProblemBelongsInBylaws />
    case 'belongs_in_pnp':
      return <Words.ProblemBelongsInPnp />
    case 'votes_outside_meeting':
      return <Words.ProblemVotesOutsideMeeting />
    case 'bylaws_changes_differ':
      return <Words.ProblemBylawsChangesDiffer />
    case 'bylaws_changes_unread':
      return <Words.ProblemBylawsChangesUnread />
    case 'bylaws_long':
      return <Words.ProblemBylawsLong count={Number(what)} />
    case 'procedure_untitled':
      return <Words.ProblemProcedureUntitled />
    case 'procedure_unplaced':
      return <Words.ProblemProcedureUnplaced />
    case 'procedure_placed_twice':
      return <Words.ProblemProcedurePlacedTwice />
    case 'procedure_without_steps':
      return <Words.ProblemProcedureWithoutSteps />
    case 'step_empty':
      return <Words.ProblemStepEmpty what={what} />
    case 'step_unknown_policy':
      return <Words.ProblemStepUnknownPolicy what={what} />
    case 'step_unknown_goto':
      return <Words.ProblemStepUnknownGoto what={what} />
    case 'step_no_otherwise':
      return <Words.ProblemStepNoOtherwise what={what} />
    case 'position_untitled':
      return <Words.ProblemPositionUntitled />
    case 'position_unknown_body':
      return <Words.ProblemPositionUnknownBody />
    case 'position_on_nothing':
      return <Words.ProblemPositionOnNothing />
    case 'chapter_untitled':
      return <Words.ProblemChapterUntitled />
    case 'chapter_unknown_owner':
      return <Words.ProblemChapterUnknownOwner />
    case 'chapter_unowned':
      return <Words.ProblemChapterUnowned />
    case 'chapter_unknown_content':
      return <Words.ProblemChapterUnknownContent />
    case 'section_empty':
      return <Words.ProblemSectionEmpty what={what} />
    case 'section_unknown_policy':
      return <Words.ProblemSectionUnknownPolicy what={what} />
  }
}

/** What a problem is about, and where in a draft it is put right. */
const subjectOf = (about: Subject, handbook: Handbook, draft: string): { title: string | undefined; href: string } => {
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
      return { title: handbook.organization.name, href: `${at}/outline` }
    case 'origin':
      return { title: handbook.origins[about.id]?.name, href: `${at}/inherit` }
    case 'position':
      return { title: handbook.positions[about.id]?.title, href: `${at}/structure` }
    case 'bylaws':
      return { title: undefined, href: `${at}/bylaws` }
  }
}

/** What has no title yet, or never does. */
function Untitled({ about }: { about: Subject }) {
  if (about.kind === 'organization') return <Words.EditOutline />
  if (about.kind === 'bylaws') return <Words.WriteBylaws />
  return about.id
}

/** Problems, each with a way to where it is put right; or without one, on the page that does, or `named` where there is none. */
export function Problems({ problems, handbook, draft, named = false }: { problems: readonly Problem[]; handbook: Handbook; draft?: string; named?: boolean }) {
  return (
    <ul className={styles.list}>
      {problems.map((problem, index) => {
        const subject = draft || named ? subjectOf(problem.about, handbook, draft ?? '') : undefined
        return (
          <li key={index}>
            {subject ? (
              <>
                {draft ? <Link href={subject.href}>{subject.title || <Untitled about={problem.about} />}</Link> : <strong>{subject.title || <Untitled about={problem.about} />}</strong>}{' '}
              </>
            ) : null}
            <Said problem={problem} />
          </li>
        )
      })}
    </ul>
  )
}
