import { aboutOf } from './about.ts'
import { options } from './basics/write.ts'
import { hasBoard } from './bodies.ts'
import type { Form } from './checklist.ts'
import { createCommittee } from './committee-list.ts'
import { inFull, nameKey, onList, type ListOf } from './committee-names.ts'
import { YOUR_COMMITTEES } from './limits.ts'
import { idFrom, type About, type Ask, type Committee, type Handbook, type Id, type SuggestedCommittee } from './model.ts'
import { isFixed } from './repository.ts'

/**
 * The committees a group starts with: picked from those most groups like it
 * have, each with what it does and somebody to head it. A parent can have
 * suggestions of its own in place of these, as a land trust does for its
 * gardens: see `Ask` in `model.ts`.
 */
interface Usual extends SuggestedCommittee {
  /** Only for a group that does one of these; one that never said is offered it all the same. */
  for?: readonly About[]
  /** Not where its board alone votes. */
  members?: true
  /** One that most who have committees have. */
  most?: true
}

const A_PLACE = ['space', 'homes', 'grows', 'animals'] as const

/** Those a board often has for its own work. */
const OF_THE_BOARD: readonly SuggestedCommittee[] = [
  { name: 'Finance Committee', purpose: 'Looks over the budget and the accounts for the board.', handles: ['Goes over the budget before the board does', 'Looks over the accounts'] },
  { name: 'Audit Committee', purpose: 'Has the books checked by somebody who does not keep them.', handles: ['Chooses who checks the books', 'Tells the board what they found'] },
  { name: 'Governance Committee', purpose: 'Keeps the policies up to date, and shows new directors how the board works.', handles: ['Looks over each policy in its turn', 'Welcomes new directors'] },
]

const USUAL: readonly Usual[] = [
  { name: 'Membership Committee', purpose: 'Welcomes people who want to join, and keeps track of the members.', handles: ['Answers everyone who asks to join', 'Shows newcomers how things work', 'Keeps the list of members'], members: true, most: true },
  { name: 'Credentialing Committee', purpose: 'Sees to it that a name or an address somebody gave is right, where the group relies on it.', handles: ['Checks somebody’s details when they ask', 'Tells them what was done, and what is still needed'] },
  { name: 'Events Committee', purpose: 'Plans events, and tells people about them.', handles: ['Plans events', 'Tells people about them', 'Finds people to help on the day'], most: true },
  { name: 'Operations and Maintenance Committee', purpose: 'Keeps the place running day to day: repairs, tools, cleaning and trash.', handles: ['Plans workdays', 'Fixes what is broken', 'Looks after the tools and supplies'], for: A_PLACE, most: true },
  { name: 'Special Projects Committee', purpose: 'Sees through whatever changes the place, from the proposal to the last workday.', handles: ['Collects ideas for new projects', 'Looks over each proposal', 'Plans the work on what was agreed'], for: A_PLACE },
  { name: 'Programs Committee', purpose: 'Runs what the group offers, and looks for ways to do it better.', handles: ['Plans each program', 'Asks the people who come how it went'], for: ['programs', 'help', 'children', 'awards'] },
  { name: 'Volunteers Committee', purpose: 'Finds volunteers, shows them what to do and thanks them.', handles: ['Finds volunteers', 'Shows them what to do', 'Thanks them'], for: ['volunteers'] },
  { name: 'Fundraising and Grants Committee', purpose: 'Raises money, and applies for grants.', handles: ['Applies for grants', 'Runs fundraisers', 'Thanks everyone who gives'] },
  { name: 'Finance Committee', purpose: 'Keeps an eye on the money, with the treasurer.', handles: ['Drafts the budget with the treasurer', 'Looks over the books'] },
  { name: 'Communications Committee', purpose: 'Keeps people informed: the website, the newsletter and the mailing list.', handles: ['Keeps the website up to date', 'Sends the newsletter'] },
]

/** What to offer a group: its parent's suggestions, or those for a group that does what it does; and never one it has. */
export const committeesFor = (handbook: Handbook, theirs?: Ask['committees']): (SuggestedCommittee & { id: Id; most?: true })[] => {
  const about = aboutOf(handbook)
  const have = new Set(Object.values(handbook.committees).map(({ name }) => nameKey(name)))
  const offered: readonly Usual[] = theirs ?? USUAL.filter((usual) => (!usual.for || !about || usual.for.some((each) => about.includes(each))) && !(usual.members && handbook.organization.boardRun))
  const taken: Id[] = []
  return offered.flatMap(({ name, purpose, handles, most }) => {
    const id = idFrom(name, taken, 'committee')
    taken.push(id)
    return have.has(nameKey(name)) ? [] : [{ id, name, purpose, handles, most }]
  })
}

/** Those a parent suggests that the bylaws give a seat, by name. */
export const seatedIn = (theirs: Ask['committees'] = []): string[] => theirs.flatMap(({ name, seated }) => (seated ? [name] : []))

/** Changes `handbook`: a committee that says nothing of what it does says what one of its name usually does. */
export const describe = (handbook: Handbook, theirs: Ask['committees'] = []): void => {
  for (const [id, committee] of Object.entries(handbook.committees)) {
    if (committee.purpose || committee.handles || isFixed(handbook, { kind: 'committees', id })) continue
    const known = [...theirs, ...USUAL].find(({ name }) => nameKey(name) === nameKey(committee.name))
    if (known) handbook.committees[id] = { ...committee, ...(known.purpose ? { purpose: known.purpose } : {}), ...(known.handles ? { handles: [...known.handles] } : {}) }
  }
}

/** The questions that make them. They add to the committees there are, so what was picked the last time is not kept. */
export const committeesForm = (handbook: Handbook, theirs?: Ask['committees']): Form => {
  const offered = committeesFor(handbook, theirs)
  const have = new Set(Object.values(handbook.committees).map(({ name }) => nameKey(name)))
  // Not where the board is all there is: every committee is its own.
  const board = hasBoard(handbook.organization) && !handbook.organization.boardRun
  const boards = board ? OF_THE_BOARD.filter(({ name }) => !have.has(nameKey(name))) : []
  const first = offered.length > 0 && Object.keys(handbook.committees).length === 0
  return {
    saidAs: YOUR_COMMITTEES,
    questions: [
      ...(offered.length > 0
        ? [
            {
              id: 'which',
              kind: 'several' as const,
              label: 'Which of these do you want?',
              note: 'Each chooses its own head, who runs its meetings, unless the members would rather elect one. You can change its name and what it does afterwards.',
              options: offered.map(({ id, name, purpose }) => ({ value: id, label: name, ...(purpose ? { note: purpose } : {}) })),
              value: first ? offered.filter(({ most }) => most).map(({ id }) => id) : [],
            },
          ]
        : []),
      ...(boards.length > 0
        ? [
            {
              id: 'boards',
              kind: 'several' as const,
              label: 'Does the board want board committees of its own?',
              note: 'The board creates these itself, says who is on each, and hears from them.',
              options: boards.map(({ name, purpose }) => ({ value: idFrom(name, [], 'committee'), label: name, ...(purpose ? { note: purpose } : {}) })),
              value: [],
            },
          ]
        : []),
      {
        id: 'others',
        kind: 'rows',
        label: 'Any others?',
        note: 'One on each line. A committee goes on; a task force is for a single job, and done once it has reported on it. Leave it empty if there are none.',
        columns: [
          { id: 'name', label: 'Committee' },
          { id: 'does', label: 'What it does' },
          {
            id: 'of',
            label: 'What kind',
            options: options(
              board
                ? { members: 'Member committee', 'members-task-forces': 'Member task force', board: 'Board committee', 'board-task-forces': 'Board task force' }
                : { members: 'Committee', 'members-task-forces': 'Task force' }
            ),
          },
        ],
        value: [],
        most: 12,
      },
    ],
    build(draft, answers) {
      const picked = offered.length > 0 ? answers.several('which') : []
      const theBoards = boards.length > 0 ? answers.several('boards') : []
      const wanted: Pick<Committee, 'name' | 'of' | 'taskForce' | 'purpose' | 'handles'>[] = [
        ...offered.filter(({ id }) => picked.includes(id)),
        ...boards.filter(({ name }) => theBoards.includes(idFrom(name, [], 'committee'))).map((committee) => ({ ...committee, of: 'board' as const })),
        ...answers.rows('others').flatMap(({ name = '', does, of }) => {
          const kind = onList(of as ListOf)
          return name.trim() ? [{ name: inFull(name.trim(), kind.taskForce), ...kind, ...(does?.trim() ? { purpose: does.trim() } : {}) }] : []
        }),
      ]
      for (const { name, ...committee } of wanted) {
        if (Object.values(draft.committees).some((there) => nameKey(there.name) === nameKey(name))) continue
        createCommittee(draft, name, committee)
      }
    },
  }
}
