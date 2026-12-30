import type { Report } from '../handbook/checks.ts'
import { placedInPolicy, placesIn, policyInEnglish } from '../handbook/english.ts'
import { canonical } from '../handbook/files.ts'
import { isFixed } from '../handbook/repository.ts'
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
  'organization-unnamed': () => 'The organization has no "name".',
  'answer-reworded': (what) => `The words of its answer “${what}” were changed, and the services know it by what it said before. Put the template's words back.`,
  'answer-unknown': (what) => `The services cannot go by its answer “${what}”: say it in the template's words.`,
  'policy-untitled': () => 'It has no "title".',
  'policy-unfinished-sentence': () => 'Its sentence is not finished: a permission needs "subject" and "action", and a choice needs "lead".',
  'policy-empty': () => 'A statement needs "text".',
  'policy-unplaced': () => 'It is printed nowhere. Put its id in the "policy" of one section of an article, or in the "policies" of one chapter.',
  'policy-placed-twice': () => 'It is printed in more than one place. Leave it in one section of an article, or in one chapter.',
  'fact-unlabelled': (what) => `A fact${what ? ` ("${what}")` : ''} has no "label", or is a yes-no with no "negative".`,
  'fact-without-choices': (what) => `The fact "${what}" needs two choices or more, each with a "label".`,
  'requirement-empty': () => 'One of its conditions has no "tests".',
  'condition-stale': () => 'A test is of a fact that is not in "facts", or of another type: "is" goes with yes-no, "compare" with number and money, "among" with choice and the ids of its choices. A number is held against a number, and money against money.',
  'permission-without-requirements': () => 'It asks nothing. Give it "requirements", or "always": true if anybody may.',
  'choice-without-outcomes': () => 'It needs two outcomes or more, each with a "label"; or one, and no cases.',
  'choice-without-otherwise': () => 'It needs "otherwise": the id of the outcome when no case fits.',
  'case-without-outcome': () => 'A case has an outcome that is not in "outcomes".',
  'example-incomplete': (what) => `The example "${what}" has to give every one of the facts, each with a value of its type.`,
  'example-stale': (what) => `The example "${what}" expects an outcome, or a requirement, that is not there.`,
  'examples-need-yes': () => 'None of its examples expects yes. Add one that does.',
  'examples-need-no': () => 'None of its examples expects no. Add one that does.',
  'examples-need-outcome': (what) => `None of its examples expects the outcome "${what}". Add one that does.`,
  'bylaws-changes-differ': () => 'Its numbers are not those in "bylaws/changes.json", and a change to the bylaws is held to both. Make the two say the same: the notice, the share of the votes, any quorum, and any share of everyone that does without notice.',
  'standard-unknown': (what) => `"standard" is "${what}", which is not one of the standard policies the services know.`,
  'standard-twice': (what) => `Another policy fills the standard "${what}" too. Leave "standard" on only one.`,
  'standard-kind': (what) => `The standard "${what}" asks another kind of question: its "kind" has to be the standard's.`,
  'agreement-unknown': (what) => `"standard" is "${what}", which is not one of the standard agreements the services know.`,
  'agreement-twice': (what) => `Another chapter is the standard agreement "${what}" too. Leave "standard" on only one.`,
  'set-in-unknown': (what) => `"setIn" is "${what}", which is no section of the bylaws or part of a document here.`,
  'set-by-unknown': (what) => `"setBy" names ${what}, which is no policy or procedure here.`,
  'routine-twice': (what) => `Another policy has a schedule term "${what}" too. A routine's id is its term's, so give one of them another.`,
  'agenda-about-unknown': (what) => `Of a schedule term's "agenda", "${what}" has an "about" that is not one of the standard policies the services know. Leave it out where it is about none of them.`,
  'agenda-body-unknown': (what) => `Of a schedule term's "agenda", "${what}" is for a "body" there is none of: "membership", "board" and "executive" where the organization has one, or "committee:{id}".`,
  'agenda-from-unknown': (what) => `Of a schedule term's "agenda", "${what}" has nobody there is in "from": "position:{id}" or "committee:{id}".`,
  'agenda-to-unknown': (what) => `Of a schedule term's "agenda", "${what}" is work for a committee there is none of: "to" is "committee:{id}".`,
  'agenda-line-twice': (what) => `Of a schedule term's "agenda", "${what}" has the "id" of another line in it.`,
  'agenda-month-not-its': (what) => `Of a schedule term's "agenda", "${what}" has "months" that the schedule does not have. The schedule has all of them, and each line those it is in.`,
  'question-unplaced': (what) => `The question "${what}" is nowhere in the form's text. Put its {id} on a line of its own where it is asked.`,
  'question-without-options': (what) => `The question "${what}" is answered with one or several of its "options", and has none.`,
  'question-after-nothing': (what) => `The question "${what}" has a "when" that names no earlier question answered with yes or no, or with one of its options, or an answer that is not one of those.`,
  'budget-without-year': () => 'It has "budget-line" terms and no "fiscal-year" term: the first day of the fiscal year it is for.',
  'budget-off-fiscal-year': (what) => `Its "fiscal-year" starts on ${what}, which is not when the organization's fiscal year starts, as the policy that fills finances.fairgarden.org/policies/fiscal-year says.`,
  'budget-year-twice': (what) => `Another budget's "fiscal-year", from ${what}, overlaps this one's. Keep one budget for each year.`,
  'spending-rule-unknown': (what) => `"spendingOf" is ${what}, which is no committee's id.`,
  'spending-rule-twice': (what) => `Another policy has "spendingOf": "${what}" too.`,
  'spending-rule-kind': () => 'A policy with "spendingOf" is a choice, whose outcomes are roles.',
  'carries-out-unknown': (what) => `"carriesOut" names ${what}, which is no policy here with a schedule term of that id, or is a way to pay the dues, which nobody carries out.`,
  'inherited-changed': (what) => `"${what}" is the parent organization's, and is not as it came. Leave it out of what you give back.`,
  'repository-changed': (what) => `"${what}" is kept in the repository this site is built from, and is not as it is there. Leave it out of what you give back.`,
  'procedure-untitled': () => 'It has no "title".',
  'procedure-unplaced': () => 'It is in no chapter. Put its id in the "procedures" of one.',
  'procedure-placed-twice': () => 'It is in more than one chapter. Leave it in one.',
  'procedure-without-steps': () => 'It has no "steps".',
  'step-empty': (what) => `Step ${what} needs both "actor" and "action".`,
  'step-unknown-policy': (what) => `Step ${what} turns on a policy that does not exist.`,
  'step-unknown-goto': (what) => `Step ${what} goes to a step that does not exist.`,
  'position-untitled': () => 'It has no "title".',
  'more-appointed-than-directors': (what) => `Another organization appoints as many directors as there can be, which is ${what}, or more. Appoint fewer, have more, or say that it appoints all of them.`,
  'committee-head-unknown': (what) => `Its "head" or "secretary" (${what}) is no position sitting on it, or both are the same one.`,
  'affiliate-unnamed': () => 'It has no "name".',
  'affiliate-unknown-affiliation': (what) => `It has an affiliation there is none of: ${what}. Each is the id of a file in affiliations/.`,
  'affiliate-same-address': (what) => `has the same address as ${what}: each affiliate has a service of its own, or none`,
  'binding-unknown-who': (what) => `Its "binds" is for "${what}", which is no file in affiliates/ or affiliations/.`,
  'binding-unknown-policy': (what) => `Its "binds" has in "to" what the documents do not: ${what}.`,
  'binding-to-nothing': () => 'Its "binds" has nothing in "to".',
  'binding-signed-by-many': () => 'It takes signatures, and binds each that is one kind of affiliate. Each signs for itself: bind each by a policy of its own.',
  'binding-term-misfit': (what) => `It settles something as another type than the policies it binds them to ask it, or as none of their choices: ${what}. Give the term the type of the fact with its id.`,
  'binding-terms-differ': (what) => `Another policy binds the same ones to the same thing, and settles this differently: ${what}.`,
  'position-unknown-body': () => 'It sits on a body that does not exist. "board" and "executive" are there only where the organization has one, and a committee is "committee:{id}".',
  'chapter-untitled': () => 'It has no "title".',
  'chapter-unknown-owner': () => 'Its "owner" is not the id of a committee.',
  'chapter-unknown-content': () => 'It lists a procedure or a policy that does not exist.',
  'section-empty': (what) => `The section "${what}" has neither "text" nor a "policy".`,
  'section-unknown-policy': (what) => `The section "${what}" has a policy that does not exist.`,
  'section-also-without-words': (what) => `The section "${what}" has more than one policy but no words of its own: only a section with words can have more, each read from them.`,
  'passage-not-in-words': (what) => `The passage "${what}" is not in the words it is under, or is in another passage of them. Its "text" is whole lines of the section's "text", exactly, with the number or dash before it.`,
  'passage-unknown-policy': (what) => `The passage "${what}" is read with a policy that does not exist, in its "readWith".`,
  'passage-named-twice': (what) => `Two passages, or a passage and a part, under the same heading have the id "${what}".`,
  'inconsistency-twice': (what) => `"${what}" is noted twice, under the same id.`,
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
    case 'committee':
      return partPath('committees', about.id)
    case 'affiliation':
      return partPath('affiliations', about.id)
    case 'affiliate':
      return partPath('affiliates', about.id)
    case 'organization':
      return 'organization.json'
    case 'bylaws':
      return 'bylaws/order.json'
    case 'origin':
      return 'The parent organization'
    case 'inconsistencies':
      return 'inconsistencies.json'
    case 'repository':
      return 'The repository'
  }
}

/** What nobody writing here by hand could get wrong, and so the checks do not look for: a name that is no one's. */
const misnamed = (handbook: Handbook): string[] =>
  Object.values(handbook.policies).flatMap((policy) => {
    const file = partPath('policies', policy.id)
    const terms = placesIn(policy.terms)
    const placed = placedInPolicy(policy)
    return [
      ...[...placed].filter((id) => !terms.has(id)).map((id) => `${file}: its words have {${id}} in them, and none of its "terms" has that id.`),
      ...(decides(policy) ? policy.facts : []).flatMap((fact) =>
        fact.type === 'yes-no' && fact.policy && !Object.hasOwn(handbook.policies, fact.policy) ? [`${file}: the fact "${fact.id}" is answered by the policy "${fact.policy}", which does not exist.`] : []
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
      isFixed(after, { kind: 'articles', id: article.id })
        ? []
        : article.sections
            .filter((section) => section.text && !section.policy && !same(section, had(article.id, section.id)))
            .map(({ title, id }): OnlyText => ({ of: 'section', file: partPath('articles', article.id), title: title || id }))
    ),
    ...Object.values(after.policies)
      .filter((policy) => policy.kind === 'statement' && policy.text && !policy.terms?.length && !isFixed(after, { kind: 'policies', id: policy.id }) && !same(policy, before?.policies[policy.id]))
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
