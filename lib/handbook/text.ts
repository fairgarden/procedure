import { isMilestone, MILESTONE_NAMES } from './milestones.ts'
import { affiliationsOf } from './affiliates.ts'
import { boundIn, boundTitle, signatureLine } from './bindings.ts'
import { headingTitles } from './headings.ts'
import { boardName, executiveName, hasBoard, hasExecutive } from './bodies.ts'
import { votersOf } from './calling.ts'
import { committeeKind } from './committee-names.ts'
import { notesInEnglish, policyText, shareName } from './english.ts'
import { policiesIn, type Binds, type Handbook, type Part, type Readers, type Signature } from './model.ts'
import { INCONSISTENCIES } from './files.ts'

const KIND_OF_COMMITTEE = { organization: (what: string) => `An organization ${what}`, member: (what: string) => `A member ${what}`, board: (what: string) => `A board ${what}` } as const

/**
 * Each file of the documents as plain text, for showing what a draft changes:
 * two people reading a change should not have to read JSON to.
 */

export const paragraphs = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join('\n\n')

export const procedureText = ({ procedures, policies }: Pick<Handbook, 'procedures' | 'policies'>, id: string): string | undefined => {
  const procedure = Object.hasOwn(procedures, id) ? procedures[id] : undefined
  if (!procedure) return undefined
  const { title, purpose, trigger, outcome, steps } = procedure
  const numbers = new Map(steps.map((step, index) => [step.id, index + 1]))
  return paragraphs(
    title,
    purpose,
    trigger && `Starts when: ${trigger}`,
    ...steps.map((step, index) =>
      [
        `${index + 1}. ${step.actor} ${step.action}`,
        step.details,
        ...step.policies.map(({ policy, otherwise, goTo }) => {
          const next = goTo === 'end' ? 'It ends there.' : goTo ? `Go to step ${numbers.get(goTo)}.` : undefined
          const no = [otherwise, next].filter(Boolean).join(' ')
          return `   Policy: ${policies[policy]?.title ?? policy}${no ? `. If not: ${no}` : ''}`
        }),
      ]
        .filter(Boolean)
        .join('\n')
    ),
    outcome && `Ends when: ${outcome}`
  )
}

const fraction = ({ numerator, denominator }: { numerator: number; denominator: number }) => shareName(numerator, denominator)

/** Who has signed it, where it takes both sides to, each time they have. */
const signed = ({ signings }: Binds) => {
  if (!signings) return ''
  const by = (signature: Signature | undefined) => (signature ? `${signatureLine(signature)}, ${signature.on}${signature.paper ? ', on paper' : ''}` : 'not yet')
  return ['\nIn effect once both sides have signed.', ...(signings.length > 0 ? signings : [{ us: undefined, them: undefined }]).map(({ us, them }, index) => `${index === 0 ? 'Signed' : 'What changed, signed'} by this organization: ${by(us)}; by them: ${by(them)}`)].join('\n')
}

/** Who can read a policy, where somebody has said. */
const CAN_READ: Record<Readers, string> = {
  members: 'Only people in this organization can read this.',
  terms: 'Anyone can read this, in the terms of membership.',
  privacy: 'Anyone can read this, in the privacy policy.',
}

/** Undefined where there is no such file. */
export const textOf = (handbook: Handbook, path: string): string | undefined => {
  const [folder, file = ''] = path.split('/')
  const id = file.replace(/\.json$/, '')
  const { organization, bylaws, pnp, policies, committees } = handbook
  if (path === 'organization.json') return [organization.name, organization.currency, organization.timeZone, hasBoard(organization) && `Board: ${boardName(organization)}`, hasExecutive(organization) && hasBoard(organization) && 'An executive committee that acts for the board', organization.executive && `Executive committee: ${organization.executive}`].filter(Boolean).join('\n')
  if (path === 'bylaws/changes.json') {
    const { noticeDays, votes, quorum, withoutNotice, consent } = bylaws.changes
    return `Notice: ${noticeDays} days\nVotes: ${votes.atLeast ? 'at least' : 'more than'} ${fraction(votes)}${votes.of === 'present' ? ' of the members present' : ''}\nQuorum: ${quorum ? fraction(quorum) : 'none'}${withoutNotice ? `\nWithout notice: more than ${fraction(withoutNotice)} of everyone entitled to vote` : ''}${consent ? `\nAgreed to as well by: ${consent}` : ''}`
  }
  if (path === 'checklist.json') {
    const { unneeded = [], because = {}, local = [] } = handbook.checklist ?? {}
    return paragraphs(
      unneeded.length > 0 && `Does without: ${unneeded.map((id) => `${id.replaceAll('-', ' ')}${Object.hasOwn(because, id) ? ` (${because[id]})` : ''}`).join(', ')}`,
      local.length > 0 && ['Asks of its local groups:', ...local.map(({ title, asks, milestone }) => `- ${title}${asks ? `: ${asks}` : ''}${isMilestone(milestone) ? ` (when: ${MILESTONE_NAMES[milestone]})` : ''}`)].join('\n')
    )
  }
  if (path === INCONSISTENCIES) {
    return paragraphs(
      ...(handbook.inconsistencies ?? []).map(({ title, question, says, reading, policies: named }) =>
        [title, `To settle: ${question}`, says, reading && `Meanwhile: ${reading}`, named.length > 0 && `Policies: ${named.map((id) => policies[id]?.title ?? id).join(', ')}`].filter(Boolean).join('\n')
      )
    )
  }
  if (path === 'bylaws/title.json') return bylaws.title
  if (path === 'pnp/changes.json') return [`Approvals: ${pnp.changes.approvals}`, pnp.changes.affiliatesWithin && `Affiliated organizations go by a change within: ${pnp.changes.affiliatesWithin} days`, pnp.changes.referredDecide && 'A committee a change is referred to approves it, in place of the one that referred it'].filter(Boolean).join('\n')
  if (path === 'bylaws/articles.json') {
    return paragraphs(
      ...bylaws.articles.map((article, a) =>
        paragraphs(
          `Article ${a + 1}: ${article.title}`,
          ...article.sections.map((section, s) =>
            [
              `Section ${a + 1}.${s + 1}${section.title ? `: ${section.title}` : ''}`,
              section.text,
              ...policiesIn(section).map((policy) => `Policy: ${policies[policy]?.title ?? policy}`),
            ]
              .filter(Boolean)
              .join('\n')
          )
        )
      )
    )
  }
  if (path === 'pnp/chapters.json') {
    return paragraphs(
      ...pnp.chapters.map((chapter, c) =>
        [
          `Chapter ${c + 1}: ${chapter.title}`,
          chapter.adoptedBy === 'membership' && `Adopted by: the ${votersOf(organization).many}`,
          chapter.adoptedBy === 'board' && `Adopted by: the ${boardName(organization)}`,
          chapter.program && 'A program',
          `Looked after by: ${chapter.owner ? (committees[chapter.owner]?.name ?? chapter.owner) : (hasBoard(organization) ? `the ${boardName(organization)}` : `the ${executiveName(organization)}`)}`,
          chapter.intro,
          ...(chapter.parts ?? []).map(function partText(part: Part): string {
            return [part.title, part.text, ...policiesIn(part).map((policy) => `Policy: ${policies[policy]?.title ?? policy}`), ...(part.parts ?? []).map(partText), part.closing].filter(Boolean).join('\n')
          }),
          chapter.closing,
          ...chapter.procedures.map((procedure) => `Procedure: ${handbook.procedures[procedure]?.title ?? procedure}`),
          ...chapter.policies.map((policy) => `Policy: ${policies[policy]?.title ?? policy}`),
        ]
          .filter(Boolean)
          .join('\n')
      )
    )
  }
  if (folder === 'procedures') return procedureText(handbook, id)
  if (folder === 'committees') {
    const committee = Object.hasOwn(committees, id) ? committees[id] : undefined
    return committee && paragraphs(committee.name, KIND_OF_COMMITTEE[committeeKind(handbook.organization, committee)](committee.taskForce ? 'task force' : 'committee'), committee.reportsBy && `Reports by ${committee.reportsBy}`, committee.purpose, committee.handles?.map((line) => `- ${line}`).join('\n'))
  }
  if (folder === 'affiliations') {
    const affiliation = Object.hasOwn(handbook.affiliations, id) ? handbook.affiliations[id] : undefined
    return affiliation && [`What an affiliated organization can be: ${affiliation.name}`, affiliation.setIn && `Set out in: ${headingTitles(handbook).get(affiliation.setIn) ?? affiliation.setIn}`].filter(Boolean).join('\n')
  }
  if (folder === 'affiliates') {
    const affiliate = Object.hasOwn(handbook.affiliates, id) ? handbook.affiliates[id] : undefined
    return affiliate && [`An affiliated organization: ${affiliate.name}`, affiliate.affiliations.length > 0 && `Is: ${affiliationsOf(handbook, affiliate).join(', ')}`, affiliate.url && `Told of a change at: ${affiliate.url}`].filter(Boolean).join('\n')
  }
  if (folder === 'origins') {
    const origin = Object.hasOwn(handbook.origins, id) ? handbook.origins[id] : undefined
    return origin && `${origin.kind === 'parent' ? 'Followed' : 'Taken over'}: ${origin.name}${origin.version ? `, version ${origin.version}` : ''}`
  }
  if (folder === 'positions') {
    const position = Object.hasOwn(handbook.positions, id) ? handbook.positions[id] : undefined
    const on = position?.on.map((body) => (body.startsWith('committee:') ? (committees[body.slice('committee:'.length)]?.name ?? body) : `the ${body === 'executive' ? executiveName(organization) : body === 'board' ? boardName(organization) : body}`))
    return position && paragraphs(position.title, position.duties, on?.length ? `Sits on: ${on.join(', ')}` : undefined, position.chosen && `Comes to it: ${position.chosen}`, position.signs && 'Signs for the organization')
  }
  if (folder === 'policies') {
    const policy = Object.hasOwn(policies, id) ? policies[id] : undefined
    return (
      policy &&
      paragraphs(
        policy.title,
        policy.kind === 'statement' && policy.binds && `Binds: ${boundIn(handbook, policy.binds.who)?.name ?? policy.binds.who}\nTo: ${policy.binds.to.map((to) => boundTitle(handbook, to)).join('; ')}${signed(policy.binds)}`,
        policyText(policy, organization),
        notesInEnglish(policy, organization),
        policy.purpose,
        policy.readers && CAN_READ[policy.readers]
      )
    )
  }
  return undefined
}

/** What the thing in a file is called, by the first of the documents that has it. Nothing, for a file that is not one of several: the articles, or how the bylaws change. */
export const nameOfFile = (path: string, sides: readonly Handbook[]): string | undefined => {
  const [folder, file = ''] = path.split('/')
  const id = file.replace(/\.json$/, '')
  for (const handbook of sides) {
    if (folder === 'policies' || folder === 'procedures' || folder === 'positions') {
      if (Object.hasOwn(handbook[folder], id) && handbook[folder][id].title) return handbook[folder][id].title
    } else if (folder === 'committees' || folder === 'affiliations' || folder === 'affiliates' || folder === 'origins') {
      if (Object.hasOwn(handbook[folder], id) && handbook[folder][id].name) return handbook[folder][id].name
    }
  }
  return undefined
}

/** Files that list everything there is: the articles, the chapters, and where the documents disagree with themselves. */
const LISTS = new Set(['bylaws/articles.json', 'pnp/chapters.json', INCONSISTENCIES])

/**
 * Both sides of a file that differs, as they are worth reading. One section
 * more in the bylaws is that section, and not every article there is; a rule
 * or a procedure is shown whole, since a word changed in it is read in its
 * place.
 */
export const sidesOf = (before: Handbook, after: Handbook, path: string): { before: string; after: string } => {
  const sides = [before, after].map((handbook) => textOf(handbook, path) ?? '')
  if (!LISTS.has(path) || sides.some((side) => !side)) return { before: sides[0], after: sides[1] }
  const parts = sides.map((side) => side.split('\n\n'))
  const [had, has] = parts.map((part) => new Set(part))
  return {
    before: parts[0].filter((part) => !has.has(part)).join('\n\n'),
    after: parts[1].filter((part) => !had.has(part)).join('\n\n'),
  }
}

/**
 * All of what a file says, where a change to it is better read whole than as
 * a redline: one that is new, one that is gone, and one that said nothing at
 * all before, as the bylaws of a group writing its first. Nothing, for any
 * other change: words taken out of what is there are struck through, and
 * words put in are marked as put in, so nobody takes one for the other.
 */
export const wholeOf = (before: Handbook, after: Handbook, path: string, change: 'added' | 'changed' | 'removed'): { text: string; gone: boolean } | undefined => {
  if (change === 'removed') return { text: textOf(before, path) ?? '', gone: true }
  if (change === 'added' || !textOf(before, path)) return { text: textOf(after, path) ?? '', gone: false }
  return undefined
}
