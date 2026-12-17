import type { Report } from '../handbook/checks.ts'
import { placedIn, policyInEnglish } from '../handbook/english.ts'
import { canonical } from '../handbook/files.ts'
import { holderOf } from '../handbook/inherit.ts'
import { decides, type Handbook } from '../handbook/model.ts'
import { PROBLEMS, type Problem, type Subject } from '../handbook/structure.ts'
import { partPath } from './parts.ts'

/**
 * What the checks say of an agent's work, as it can act on it: the file, and
 * what would put it right. The same is said to people on the page, in their
 * words rather than the files'.
 */

type ErrorCode = { [Code in keyof typeof PROBLEMS]: (typeof PROBLEMS)[Code] extends 'error' ? Code : never }[keyof typeof PROBLEMS]

const ERRORS: Record<ErrorCode, (what: string) => string> = {
  organization_unnamed: () => 'The organization has no "name".',
  policy_untitled: () => 'It has no "title".',
  policy_unfinished_sentence: () => 'Its sentence is not finished: a permission needs "subject" and "action", and a choice needs "lead".',
  policy_empty: () => 'A statement needs "text".',
  policy_unplaced: () => 'It is printed nowhere. Put its id in the "policy" of one section of an article, or in the "policies" of one chapter.',
  policy_placed_twice: () => 'It is printed in more than one place. Leave it in one section of an article, or in one chapter.',
  fact_unlabelled: (what) => `A fact${what ? ` ("${what}")` : ''} has no "label", or is a yes_no with no "negative".`,
  fact_without_choices: (what) => `The fact "${what}" needs two choices or more, each with a "label".`,
  requirement_empty: () => 'One of its conditions has no "tests".',
  condition_stale: () => 'A test is of a fact that is not in "facts", or of another type: "is" goes with yes_no, "compare" with number and money, "among" with choice and the ids of its choices. A number is held against a number, and money against money.',
  permission_without_requirements: () => 'It asks nothing. Give it "requirements", or "always": true if anybody may.',
  choice_without_outcomes: () => 'It needs two outcomes or more, each with a "label"; or one, and no cases.',
  choice_without_otherwise: () => 'It needs "otherwise": the id of the outcome when no case fits.',
  case_without_outcome: () => 'A case has an outcome that is not in "outcomes".',
  example_incomplete: (what) => `The example "${what}" has to give every one of the facts, each with a value of its type.`,
  example_stale: (what) => `The example "${what}" expects an outcome, or a requirement, that is not there.`,
  examples_need_yes: () => 'None of its examples expects yes. Add one that does.',
  examples_need_no: () => 'None of its examples expects no. Add one that does.',
  examples_need_outcome: (what) => `None of its examples expects the outcome "${what}". Add one that does.`,
  bylaws_changes_differ: () => 'Its numbers are not those in "bylaws/changes.json", which are what a change to the bylaws is held to. Make the two say the same: the notice, the share of the votes, any quorum, and any share of everyone that does without notice.',
  inherited_changed: (what) => `"${what}" is the parent organization's, and is not as it came. Leave it out of what you give back.`,
  procedure_untitled: () => 'It has no "title".',
  procedure_unplaced: () => 'It is in no chapter. Put its id in the "procedures" of one.',
  procedure_placed_twice: () => 'It is in more than one chapter. Leave it in one.',
  procedure_without_steps: () => 'It has no "steps".',
  step_empty: (what) => `Step ${what} needs both "actor" and "action".`,
  step_unknown_policy: (what) => `Step ${what} turns on a policy that does not exist.`,
  step_unknown_goto: (what) => `Step ${what} goes to a step that does not exist.`,
  position_untitled: () => 'It has no "title".',
  position_unknown_body: () => 'It sits on a body that does not exist. "board" and "executive" are there only where the organization has one, and a committee is "committee:{id}".',
  chapter_untitled: () => 'It has no "title".',
  chapter_unknown_owner: () => 'Its "owner" is not the id of a committee.',
  chapter_unknown_content: () => 'It lists a procedure or a policy that does not exist.',
  section_empty: (what) => `The section "${what}" has neither "text" nor a "policy".`,
  section_unknown_policy: (what) => `The section "${what}" has a policy that does not exist.`,
}

const fileOf = (about: Subject): string => {
  switch (about.kind) {
    case 'policy':
      return partPath('policies', about.id)
    case 'procedure':
      return partPath('procedures', about.id)
    case 'chapter':
      return partPath('chapters', about.id)
    case 'article':
      return partPath('articles', about.id)
    case 'position':
      return partPath('positions', about.id)
    case 'organization':
      return 'organization.json'
    case 'bylaws':
      return 'bylaws/order.json'
    case 'origin':
      return 'The parent organization'
  }
}

/** What nobody writing here by hand could get wrong, and so the checks do not look for: a name that is no one's. */
const misnamed = (handbook: Handbook): string[] =>
  Object.values(handbook.policies).flatMap((policy) => {
    const file = partPath('policies', policy.id)
    const terms = new Set(policy.terms?.map(({ id }) => id))
    const placed = new Set([...(policy.kind === 'statement' ? placedIn(policy.text) : []), ...placedIn(policy.notes)])
    return [
      ...[...placed].filter((id) => !terms.has(id)).map((id) => `${file}: its words have {${id}} in them, and none of its "terms" has that id.`),
      ...(decides(policy) ? policy.facts : []).flatMap((fact) =>
        fact.type === 'yes_no' && fact.policy && !Object.hasOwn(handbook.policies, fact.policy) ? [`${file}: the fact "${fact.id}" is answered by the policy "${fact.policy}", which does not exist.`] : []
      ),
    ]
  })

const isError = (problem: Problem): problem is Problem & { code: ErrorCode } => PROBLEMS[problem.code] === 'error'

/** Something that is only words: a person can read it, and no program can go by it. */
export interface OnlyText {
  of: 'section' | 'policy'
  file: string
  title: string
}

/**
 * What has no policy behind it that a program can use: a section of the bylaws
 * that is text alone, or a statement that settles nothing by name. Somebody
 * may write that by hand, and have a reason. An agent is asked not to, so this
 * is of what is new in `after`, or different from `before`.
 */
export const onlyText = (after: Handbook, before?: Handbook): OnlyText[] => {
  const had = (article: string, section: string) => before?.bylaws.articles.find(({ id }) => id === article)?.sections.find(({ id }) => id === section)
  const same = (a: unknown, b: unknown) => canonical(a ?? null) === canonical(b ?? null)
  return [
    ...after.bylaws.articles.flatMap((article) =>
      holderOf(after, { kind: 'articles', id: article.id })
        ? []
        : article.sections
            .filter((section) => section.text && !section.policy && !same(section, had(article.id, section.id)))
            .map(({ title, id }): OnlyText => ({ of: 'section', file: partPath('articles', article.id), title: title || id }))
    ),
    ...Object.values(after.policies)
      .filter((policy) => policy.kind === 'statement' && policy.text && !policy.terms?.length && !holderOf(after, { kind: 'policies', id: policy.id }) && !same(policy, before?.policies[policy.id]))
      .map(({ title, id }): OnlyText => ({ of: 'policy', file: partPath('policies', id), title: title || id })),
  ]
}

const toSay = ({ of, file, title }: OnlyText): string =>
  of === 'section'
    ? `${file}: the section "${title}" is only text, which no program can use. Give it a "policy": a permission or a choice where it decides something, or a statement with "terms" where it settles something.`
    : `${file}: "${title}" is a statement with no "terms", so no program can tell what it settles. Make it a permission or a choice if it decides something. If not, give it a term for each thing in it, and write its text with them.`

/** The same, said to an agent. */
export const onlyTextIn = (after: Handbook, before?: Handbook): string[] => onlyText(after, before).map(toSay)

/** Everything that has to be put right, a line for each. None, when it could be put in as it is. */
export const findingsIn = ({ problems, examples, compiler }: Pick<Report, 'problems' | 'examples' | 'compiler'>, handbook: Handbook): string[] => {
  const options = { currency: handbook.organization.currency }
  return [
    ...problems.filter(isError).map(({ code, about, what }) => `${fileOf(about)}: ${ERRORS[code](what ?? '')}`),
    ...misnamed(handbook),
    ...examples
      .filter(({ passed }) => !passed)
      .map(({ policy: id, example: exampleId, answer, difference }) => {
        const policy = handbook.policies[id]
        const example = decides(policy) ? policy.examples.find((candidate) => candidate.id === exampleId) : undefined
        const english = policyInEnglish(policy, options)
        const why = answer?.kind === 'permission' && !answer.allow && english.kind === 'permission' ? ` What stands in the way: ${Object.keys(answer.reasons).join(', ') || 'nothing'}.` : ''
        return `${partPath('policies', id)}: the example "${example?.title || exampleId}" does not come out as it expects. ${difference ?? ''}${why} Either the rule is wrong, or the example is. Ask me which, if what we agreed does not say.`
      }),
    ...(compiler ? [`${compiler.policy ? partPath('policies', compiler.policy) : 'The policies'}: it would not compile. ${compiler.message}`] : []),
  ]
}

/** More than this at once is the same thing wrong many times. */
const MOST = 60

/** What somebody copies to their agent when its answer will not do. */
export const tellAgent = (findings: readonly string[]): string =>
  [
    'The app read your JSON, and these have to be put right:',
    '',
    ...findings.slice(0, MOST).map((finding) => `- ${finding.slice(0, 600)}`),
    ...(findings.length > MOST ? [`- And ${findings.length - MOST} more like them.`] : []),
    '',
    'Put each one right. If that changes what we agreed, ask me first, in plain words. Then give me the whole JSON again in one code block: everything you are changing, and not only what you put right.',
  ].join('\n')
