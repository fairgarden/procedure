import type { ListOf } from './committee-names.ts'

/** How long what another organization is called can be, where it goes in what is asked of it: "… has not agreed to it in writing". Apart from `model.ts`, which no form in a browser loads. */
export const LONGEST_NAME = 120

/** Who approves the changes to a chapter, on its form, where that is everybody who votes: no committee's id. */
export const MEMBERS_ADOPT = '(members)'
export const BOARD_ADOPTS = '(board)'

/** The checklist's item that makes the committees a group starts with: see `committees.ts`. */
export const YOUR_COMMITTEES = 'your-committees'
/** The checklist's item that starts the programs a group has: see `programs.ts`. */
export const YOUR_PROGRAMS = 'your-programs'

/** What the chapter with the list of committees is called, and that policy with it: see `committee-list.ts`. */
export const LIST_CHAPTER = 'Member committees'
export const BOARD_LIST_CHAPTER = 'Board committees'

/** What makes a committee, on its form, where that is a list of them and no section of the bylaws: no heading's name. */
export const ON_LIST = { members: '(list)', 'members-task-forces': '(task-force)', board: '(board)', 'board-task-forces': '(board-task-force)' } as const satisfies Record<ListOf, string>
