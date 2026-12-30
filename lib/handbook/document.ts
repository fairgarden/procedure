import { affiliatesIn, affiliationsOf } from './affiliates.ts'
import { AT_MEETING_SAID } from './amending.ts'
import { boardName, executiveName, hasBoard } from './bodies.ts'
import { votersOf } from './calling.ts'
import { boardAdopts } from './changes.ts'
import { capitalize, notesInEnglish, policyText, shareName } from './english.ts'
import { JOINING_SAID } from './committee-names.ts'
import { meetsSaid } from './regular-days.ts'
import { policiesIn, type Committee, type Handbook, type Id, type Part, type Policy, type Position } from './model.ts'
import { homesOf, type Home } from './placement.ts'
import { calledAsItWas } from './positions.ts'
import { paragraphs, procedureText } from './text.ts'

/**
 * The two documents, whole, as plain text: what `Documents.tsx` sets out on a
 * page, with the same numbers. Each rule and procedure says what programs know
 * it by, for a reader that has its Rego as well.
 */

const numbered = ({ place, number: [part, number], heading, item }: Home): string => `${heading ?? `${place === 'bylaws' ? 'Section' : 'Policy'} ${part}.${number}`}${item ? `${heading ? ' ' : ''}(${item})` : ''}`

/** "Section 2.3", or "Policy 4.1": where a policy is printed. */
export const referenceOf = (handbook: Handbook, policy: Id): string | undefined => {
  const home = homesOf(handbook).get(policy)
  return home && numbered(home)
}

const wordsOf = (handbook: Handbook, policy: Policy) =>
  paragraphs(policyText(policy, handbook.organization), notesInEnglish(policy, handbook.organization), policy.purpose && `Why: ${policy.purpose}`)

/** Whose approval a change takes that everybody who votes has adopted: nobody’s, but for what is the board’s own to adopt. */
export const decidedByVoters = (handbook: Handbook): string =>
  `What the ${votersOf(handbook.organization).many} decide at a meeting takes nobody else’s approval${boardAdopts(handbook) ? `, but for a chapter that the ${boardName(handbook.organization)} adopts itself` : ''}.`

export const bylawsText = (handbook: Handbook): string => {
  const { articles, changes } = handbook.bylaws
  const { noticeDays, votes, quorum, withoutNotice, consent, atMeeting } = changes
  const share = ({ numerator, denominator }: { numerator: number; denominator: number }) => shareName(numerator, denominator)
  const who = votersOf(handbook.organization).many
  return paragraphs(
    ...articles.map((article, a) =>
      paragraphs(
        `ARTICLE ${a + 1}. ${article.title}`,
        ...article.sections.map((section, s) => {
          const policy = section.policy && Object.hasOwn(handbook.policies, section.policy) ? handbook.policies[section.policy] : undefined
          const more = policiesIn({ ...section, policy: undefined }).filter((id) => Object.hasOwn(handbook.policies, id)).map((id) => paragraphs(`Read from it as well [${id}]:`, wordsOf(handbook, handbook.policies[id])))
          return paragraphs(`Section ${a + 1}.${s + 1}: ${section.title || policy?.title}${policy ? ` [${policy.id}]` : ''}`, section.text, policy && wordsOf(handbook, policy), ...more)
        })
      )
    ),
    // Not before there are any: it would read as if the group had decided it.
    articles.length > 0 && `ARTICLE ${articles.length + 1}. How these bylaws change`,
    articles.length > 0 && [
      noticeDays > 0 ? `${capitalize(who)} are told of a change at least ${noticeDays} days before they vote on it.` : 'No notice of a change has to be given.',
      `It takes ${votes.atLeast ? 'at least' : 'more than'} ${share(votes)} of ${votes.of === 'present' ? `the ${who} present, abstaining or not` : 'the votes cast'}.`,
      quorum && `At least ${share(quorum)} of everyone entitled to vote has to take part.`,
      withoutNotice && noticeDays > 0 && `With more than ${share(withoutNotice)} of everyone entitled to vote in favor, it takes no notice.`,
      consent && `${capitalize(consent)} has to agree to it as well, in writing.`,
      atMeeting && AT_MEETING_SAID[atMeeting],
    ]
      .filter(Boolean)
      .join(' ')
  )
}

export const proceduresText = (handbook: Handbook): string => {
  const { organization, positions, committees, pnp, policies, procedures } = handbook
  const called = (body: string) =>
    body.startsWith('committee:') ? (committees[body.slice('committee:'.length)]?.name ?? body) : `the ${body === 'executive' ? executiveName(organization) : body === 'board' ? boardName(organization) : body}`
  const lead = hasBoard(organization) ? boardName(organization) : executiveName(organization)
  // What it is known by goes after its name, unless that is what another is called by now: then it is said for what it is.
  const known = (kept: Position | Committee, name: string, ref: string): [title: string, note: string | false] => {
    const other = calledAsItWas(handbook, kept)
    return other ? [name, `Known as [${ref}], from a name it had before. “${other}” is another.`] : [`${name} [${ref}]`, false]
  }
  return paragraphs(
    Object.keys(positions).length + Object.keys(committees).length > 0 && 'WHO DOES WHAT',
    ...Object.values(positions).map((position) => {
      const { id, title, duties, on, chosen, signs } = position
      const [first, note] = known(position, title, `position:${id}`)
      return [first, duties, on.length > 0 && `Sits on: ${on.map(called).join(', ')}.`, chosen && `Comes to it: ${chosen}.`, signs && 'Signs for the organization.', note].filter(Boolean).join('\n')
    }),
    ...Object.values(committees).map((committee) => {
      const { id, name, purpose, handles, of, taskForce, reportsBy, joining, meets } = committee
      const [first, note] = known(committee, name, `committee:${id}`)
      return [first, of && `A board ${taskForce ? 'task force' : 'committee'}, which answers to the ${boardName(organization)}.`, taskForce && `For a single job, and done once it has reported on it${reportsBy ? `, by ${reportsBy}` : ''}.`, purpose, ...(handles ?? []).map((line) => `- ${line}`), joining && JOINING_SAID[joining], meets && meetsSaid(meets), note].filter(Boolean).join('\n')
    }),
    Object.keys(handbook.affiliates).length > 0 &&
      ['AFFILIATED ORGANIZATIONS', ...affiliatesIn(handbook).map((affiliate) => `- ${[affiliate.name, affiliationsOf(handbook, affiliate).join(', ')].filter(Boolean).join(': ')} [affiliate:${affiliate.id}]`)].join('\n'),
    ...pnp.chapters.map((chapter, c) =>
      paragraphs(
        `CHAPTER ${c + 1}. ${chapter.title}`,
        chapter.adoptedBy === 'membership' && `Adopted by the ${votersOf(organization).many}, who vote on every change to it.`,
        chapter.adoptedBy === 'board' && hasBoard(organization) && `Adopted by the ${boardName(organization)}, which makes every change to it itself.`,
        chapter.program && 'A program: something the group puts on for people, with what it runs by.',
        `Looked after by the ${(chapter.owner && committees[chapter.owner]?.name) || lead}.`,
        chapter.intro,
        // A document, as it is written: each part's heading and words, and the policies read from them.
        ...chapter.parts?.map(function partText(part: Part): string {
          return paragraphs(
            part.title,
            part.text,
            ...policiesIn(part)
              .filter((id) => Object.hasOwn(policies, id))
              .map((id) => paragraphs(`Read from it [${id}]:`, wordsOf(handbook, policies[id]))),
            ...(part.parts ?? []).map(partText),
            part.closing
          )
        }) ?? [],
        chapter.closing,
        ...chapter.procedures.map((id, p) => Object.hasOwn(procedures, id) && `Procedure ${c + 1}.${p + 1} [${id}]: ${procedureText(handbook, id)}`),
        ...chapter.policies.map((id, p) => Object.hasOwn(policies, id) && paragraphs(`Policy ${c + 1}.${p + 1}: ${policies[id].title} [${id}]`, wordsOf(handbook, policies[id])))
      )
    ),
    'HOW THE P&P CHANGE',
    `A change takes the approval of ${pnp.changes.approvals === 1 ? 'one person' : `${pnp.changes.approvals} people`} from whoever looks after each part it touches.${pnp.changes.referredDecide ? ' Where a committee refers a change to another one, that one’s approval is what it takes in place of its own.' : ''} ${decidedByVoters(handbook)} Where it and the bylaws differ, the bylaws are what counts.${pnp.changes.affiliatesWithin ? ` An affiliated organization looks over a change to these documents, and goes by it, within ${pnp.changes.affiliatesWithin} days.` : ''}`
  )
}
