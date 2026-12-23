import { options, sentence } from '../basics/write.ts'
import type { Policy, StatementPolicy, Term } from '../model.ts'
import { namesFounders } from '../readers.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { oneOf, words } from './terms.ts'

/**
 * Founding: what articles of incorporation do, for any new group, whether or
 * not it ever files anything. They say what is being started, and name the
 * people who start it, who are its members without anybody having to let them
 * in. Everything else is the bylaws' to say.
 */

export const FOUNDING_AGREEMENT = 'founding-agreement'
export const FOUNDING_MEMBERS = 'founding-members'

const INCORPORATED = {
  no: 'The group is not a corporation. This agreement says what its articles of incorporation would, and nothing is filed for it to begin.',
  planned: 'Articles of incorporation are to be filed for the group, saying what this agreement says. Once they are, they come before this agreement and before the bylaws.',
  filed: 'The group’s articles of incorporation are filed. They come before this agreement and before the bylaws.',
} as const

const EMAIL = /[\s,;<(]*[^\s<>,;:"()]+@[^\s<>,;:"()]+\.[^\s<>,;:"()]+[>)]*/g

/**
 * Everybody on a list with a person on each line, as it goes in a sentence:
 * "Ana Ruiz, President; Ben Okafor". An address is left out: these are read by
 * every member, and Members keeps those.
 */
export const foundersOn = (list: string): string =>
  list
    .split(/[\r\n;]+/)
    .map((line) => line.replace(EMAIL, '').replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, ''))
    .filter(Boolean)
    .join('; ')
    // The sentence it ends has a full stop of its own.
    .replace(/\.$/, '')

/** Everybody a founding agreement names, each with the office they take, to sign it: none, for any other policy. */
export const foundersIn = (policy: Policy | undefined): string[] => {
  const named = policy && namesFounders(policy) ? policy.terms?.find(({ id }) => id === 'members') : undefined
  return named?.type === 'text' ? named.value.split(/\s*;\s*/).filter(Boolean) : []
}

const starting = (name: string, purpose: string): StatementPolicy => ({
  id: 'what-we-are-starting',
  title: 'What we are starting',
  topic: 'other',
  kind: 'statement',
  purpose: 'Everyone who starts it agrees to the same thing.',
  notes: 'It says what was true the day it began. A new name or purpose later on goes in the bylaws, and this stays as it is.',
  text: `The people named in this agreement start {name}, on the day that they adopt it.${purpose ? ' What it is for: {purpose}' : ''}`,
  terms: [words('name', 'What it is called', name || 'this group'), ...(purpose ? [words('purpose', 'What it is for', sentence(purpose))] : [])],
})

const founders = (names: string): StatementPolicy => ({
  id: FOUNDING_MEMBERS,
  title: 'The founding members',
  topic: 'membership',
  kind: 'statement',
  purpose: 'Somebody has to be a member before anybody can be voted in, or the bylaws adopted.',
  notes: 'Everyone after them joins the way the bylaws say. Somebody who leaves is still a founder: their name stays here.',
  text: 'The first members are those named here, from the day that this is adopted, with every right that a member has. Nobody else has to say yes to them. An office after a name is theirs until the first election. They are: {members}.',
  terms: [words('members', 'The first members, and the office of each who takes one', names)],
})

const incorporation = (value: keyof typeof INCORPORATED): StatementPolicy => {
  const said: Term = oneOf('incorporation', 'Whether it is a corporation', value, INCORPORATED)
  return {
    id: 'whether-it-is-incorporated',
    title: 'Articles of incorporation',
    topic: 'other',
    kind: 'statement',
    purpose: 'Nobody has to guess whether the group is a legal body, or which document counts first.',
    notes:
      'What a corporation has to file, and where, differs from place to place. Most ask for its name, its purpose, an address, somebody there to be reached by, and who its first directors are; a charity’s articles also say where everything goes if it ends. Where a group is not incorporated, its members can owe what it owes in many places. None of this is legal advice.',
    text: '{incorporation}',
    terms: [said],
  }
}

/** What a list has where nobody was named yet: only ever in an example. */
const NOBODY_YET = 'the people who sign it'

export const FOUNDING_STARTERS: Starter[] = [
  asked({
    id: FOUNDING_AGREEMENT,
    stage: 'bylaws',
    title: 'A founding agreement',
    description: 'What a new group starts from: what it is, and who its first members are. It does what articles of incorporation do, whether or not the group ever files any.',
    topic: 'membership',
    chapter: 'Founding agreement',
    questions: [
      { id: 'name', kind: 'text', named: true, label: 'What is it called?', example: 'Maple Street Community Garden', value: '' },
      { id: 'purpose', kind: 'text', optional: true, lines: 3, label: 'What is it for, in a sentence or two?', example: 'To bring neighbors together to look after a shared garden.', value: '' },
      {
        id: 'founders',
        kind: 'text',
        needed: true,
        lines: 6,
        label: 'Who are the first members?',
        note: 'One person a line. Where somebody takes an office, put it after a comma. Only names: Members asks for their addresses, to invite them.',
        example: 'Ana Ruiz, President\nBen Okafor, Secretary\nCam Li',
        value: '',
      },
      {
        id: 'incorporated',
        kind: 'choice',
        label: 'Is it a corporation?',
        note: 'Many groups never are, and this agreement is all they need to begin.',
        options: options({
          no: 'No',
          planned: ['Not yet, and it is going to be', 'What this agreement says is most of what the articles of incorporation ask for.'],
          filed: ['Yes', 'Its articles of incorporation are filed.'],
        }),
        value: 'no',
      },
    ],
    fill: (answers) => ({
      procedures: [],
      policies: [starting(answers.text('name'), answers.text('purpose')), founders(foundersOn(answers.text('founders')) || NOBODY_YET), incorporation(answers.choice('incorporated') as keyof typeof INCORPORATED)],
      adoptedBy: 'membership',
    }),
  }),
]
