import { isMilestone, MILESTONE_NAMES } from './milestones.ts'
import { affiliationsOf } from './affiliates.ts'
import { boundIn, boundTitle, signatureLine } from './bindings.ts'
import { headingTitles } from './headings.ts'
import { changesInWords } from './amending.ts'
import { boardName, executiveName, hasBoard, inTheirWords } from './bodies.ts'
import { votersOf } from './calling.ts'
import { committeeKind, JOINING_SAID } from './committee-names.ts'
import { meetsSaid } from './regular-days.ts'
import { notesInEnglish, policyText, shareName } from './english.ts'
import { policiesIn, type Binds, type Handbook, type Part, type Readers, type Signature } from './model.ts'
import { HOW_THEY_CHANGE, INCONSISTENCIES } from './files.ts'
import { differsUnsaid } from './differences.ts'
import { organizationText, settingsSaid, type Said } from './settings-said.ts'
import { agreementNamed } from './standards.ts'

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
  if (path === 'organization.json') return organizationText(organization)
  if (path === 'bylaws/changes.json') {
    const { noticeDays, votes, quorum, withoutNotice, consent, atMeeting } = bylaws.changes
    return `Notice: ${noticeDays} days\nVotes: ${votes.atLeast ? 'at least' : 'more than'} ${fraction(votes)}${votes.of === 'present' ? ' of the members present' : ''}\nQuorum: ${quorum ? fraction(quorum) : 'none'}${withoutNotice ? `\nWithout notice: more than ${fraction(withoutNotice)} of everyone entitled to vote` : ''}${consent ? `\nAgreed to as well by: ${consent}` : ''}${atMeeting ? `\nAt the meeting: ${atMeeting === 'within' ? 'its words can be changed, no further than what was sent' : 'voted on as it was sent'}` : ''}`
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
      ...(handbook.inconsistencies ?? []).map(({ title, question, says, reading, policies: named, finding }) =>
        [title, `To settle: ${question}`, says, reading && `Meanwhile: ${reading}`, named.length > 0 && `Policies: ${named.map((id) => policies[id]?.title ?? id).join(', ')}`, finding && 'The checks found it.'].filter(Boolean).join('\n')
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
          chapter.standard && `The standard agreement it is: ${agreementNamed(chapter.standard)?.title ?? chapter.standard}`,
          chapter.intro,
          ...policiesIn(chapter).map((policy) => `Policy: ${policies[policy]?.title ?? policy}`),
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
    return committee && paragraphs(committee.name, KIND_OF_COMMITTEE[committeeKind(handbook.organization, committee)](committee.taskForce ? 'task force' : 'committee'), committee.reportsBy && `Reports by ${committee.reportsBy}`, committee.purpose, committee.handles?.map((line) => `- ${line}`).join('\n'), committee.joining && JOINING_SAID[committee.joining], committee.meets && meetsSaid(committee.meets))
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

/** What each file is called that there is one of, in the words the pages have for it (`the-articles` and those around it), for whoever is told of a change outside of a page. */
const ONE_OF_A_KIND: Record<string, string> = {
  'organization.json': 'The organization’s name, and who decides in it',
  'bylaws/title.json': 'The title of the bylaws',
  'bylaws/articles.json': 'The articles of the bylaws',
  'bylaws/changes.json': 'How the bylaws change',
  'checklist.json': 'The checklist',
  [INCONSISTENCIES]: 'Inconsistencies to resolve',
  'pnp/chapters.json': 'The chapters of the policies and procedures',
  'pnp/changes.json': 'How the policies and procedures change',
}

/** What a file is called, whichever it is: by its own name, where neither of the documents gives it any other. */
export const titleOfFile = (path: string, sides: readonly Handbook[]): string =>
  Object.hasOwn(ONE_OF_A_KIND, path) ? ONE_OF_A_KIND[path] : (nameOfFile(path, sides)?.trim() || path.slice(path.indexOf('/') + 1).replace(/\.json$/, ''))

/** Files that list everything there is: the articles, the chapters, and where the documents disagree with themselves. */
const LISTS = new Set(['bylaws/articles.json', 'pnp/chapters.json', INCONSISTENCIES])

/** A title is over a text already, and is not its first line as well where both sides have the same. */
export const untitled = (title: string, sides: readonly (string | null)[]): (string | null)[] => {
  const start = `${title}\n\n`
  return sides.every((side) => side === null || side.startsWith(start)) ? sides.map((side) => side && side.slice(start.length)) : [...sides]
}

/** Said of a change that nothing else says. */
export const SOMETHING_ELSE = 'Something else about it changed.'

const lines = (said: readonly Said[]): string => said.map(({ text }) => text).join('\n')

/** All that is said of something that is new, or gone, as a whole. */
const wholeText = (handbook: Handbook, path: string): string => paragraphs(textOf(handbook, path), lines(settingsSaid(handbook, path).filter(({ onlyChanged }) => !onlyChanged)))

/**
 * How the bylaws change, where only one side has any: as a sentence, since
 * there is nothing on the other to set it beside. It says when it holds, or
 * whoever votes on the first bylaws would take it for what that vote takes.
 */
const ruleOfOneSide = (before: Handbook, after: Handbook, path: string): { before: string; after: string } | undefined => {
  const [had, has] = [before, after].map(({ bylaws }) => bylaws.articles.length > 0)
  if (path !== HOW_THEY_CHANGE || had === has) return undefined
  const said = (handbook: Handbook) => inTheirWords(handbook, changesInWords(handbook.bylaws.changes))
  return { before: had ? said(before) : '', after: has ? `This is for every change once these bylaws are adopted. ${said(after)}` : '' }
}

/**
 * Both sides of a file that differs, as they are worth reading. One section
 * more in the bylaws is that section, and not every article there is; a rule
 * or a procedure is shown whole, since a word changed in it is read in its
 * place.
 *
 * What it has besides its words comes after them, where that changes: who
 * heads a committee, or what other apps ask of a policy. What there are no
 * words for is said to have changed, so that nobody agrees to a change
 * without being told that there is one.
 */
export const sidesOf = (before: Handbook, after: Handbook, path: string): { before: string; after: string } => {
  const rule = ruleOfOneSide(before, after, path)
  if (rule) return rule
  const [was, is] = [before, after].map((handbook) => textOf(handbook, path))
  if (was === undefined || is === undefined) return { before: was === undefined ? '' : wholeText(before, path), after: is === undefined ? '' : wholeText(after, path) }
  const settings = [before, after].map((handbook) => settingsSaid(handbook, path))
  const [had, has] = settings.map((all) => new Set(all.map(({ text }) => text)))
  const words = LISTS.has(path) && was && is ? apart(was, is) : [was, is]
  const all = (handbook: Handbook) => paragraphs(textOf(handbook, path), lines(settingsSaid(handbook, path)))
  return {
    before: paragraphs(words[0], lines(settings[0].filter(({ text }) => !has.has(text)))),
    after: paragraphs(words[1], lines(settings[1].filter(({ text }) => !had.has(text))), differsUnsaid(before, after, path, all) && SOMETHING_ELSE),
  }
}

/** The paragraphs of each that the other does not have. */
const apart = (...sides: [string, string]): string[] => {
  const parts = sides.map((side) => side.split('\n\n'))
  const [had, has] = parts.map((part) => new Set(part))
  return [parts[0].filter((part) => !has.has(part)), parts[1].filter((part) => !had.has(part))].map((left) => left.join('\n\n'))
}

/**
 * All of what a file says, where a change to it is better read whole than as
 * a redline: one that is new, one that is gone, and one that said nothing at
 * all before, as the bylaws of a group writing its first. Nothing, for any
 * other change: words taken out of what is there are struck through, and
 * words put in are marked as put in, so nobody takes one for the other.
 */
export const wholeOf = (before: Handbook, after: Handbook, path: string, change: 'added' | 'changed' | 'removed'): { text: string; gone: boolean } | undefined => {
  const rule = ruleOfOneSide(before, after, path)
  if (rule) return { text: rule.after || rule.before, gone: !rule.after }
  if (change === 'removed') return { text: wholeText(before, path), gone: true }
  if (change === 'added' || !textOf(before, path)) return { text: wholeText(after, path), gone: false }
  return undefined
}
