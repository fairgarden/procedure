import { aboutOf, isFor, starterIsFor } from './about.ts'
import { boardName, hasBoard, hasExecutive, inTheirWords } from './bodies.ts'
import { IncompleteError } from '../forms/fields.ts'
import { addArticle, addChapter, addProcedure } from '../forms/outline.ts'
import { BASICS, boardOf, buildBasic, builtHere, notAsked, standingIn, usualAnswers, without, type Basic, type Standing } from './basics.ts'
import { KIND_OF_ORGANIZATION, kindOf } from './basics/kind.ts'
import { LEADING_BASIC } from './basics/board.ts'
import { BALLOT_BEFOREHAND, BOARD_SPECIAL, FROM_ELSEWHERE_BASIC, MEETINGS_BASIC } from './basics/meetings.ts'
import { capitalize, phrase } from './basics/write.ts'
import { BLANKS } from './blanks.ts'
import { fiscalYearOf } from './budget.ts'
import { unheldIn, WAYS_OUT, type Acting, type MeetsBy } from './coming-up.ts'
import { committeesForm, describe, seatedIn } from './committees.ts'
import { yearsDues } from './dues-ways.ts'
import { lowerFirst, monthName } from './english.ts'
import { canonical } from './files.ts'
import { holderOf } from './inherit.ts'
import { isKnown } from './left-to.ts'
import { YOUR_COMMITTEES, YOUR_PROGRAMS } from './limits.ts'
import { askedBy, BYLAWS_MILESTONE, BYLAWS_MILESTONES, isMilestone, type MilestoneId, type Stage } from './milestones.ts'
import { programsForm, programsIn, suiting } from './programs.ts'
import { keepingClear, regularMeetingsOf } from './meeting-days.ts'
import { isFixed } from './repository.ts'
import { idFrom, policiesHeld, policiesIn, type About, type Ask, type Chapter, type Committee, type Handbook, type Id, type Origin, type Policy, type Procedure, type Readers, type Said, type Section } from './model.ts'
import { possessive, withArticle } from './calling.ts'
import { saidOfSenders, USUAL_SENDER, type Sender } from './library/delegates.ts'
import { MEMBERSHIP_APPLICATION, WRITING_THE_APPLICATION } from './library/apps.ts'
import { FOUNDING_AGREEMENT } from './library/founding.ts'
import { likelyIn } from './name-tags.ts'
import { everywhere } from './naming.ts'
import { homesOf, inOrder, type Place } from './placement.ts'
import { answeredAs, forThem, saidFor, saidNow, type Answers, type Option, type Question } from './questions.ts'
import { readBack } from './readback.ts'
import { reportDatesAbove, reportDatesInEnglish } from './report-dates.ts'
import { buildStarter, isAdded, readersWritten, saidAs, STARTERS, writtenByStarter, type Starter } from './starters.ts'
import { STANDARDS, standardsIn } from './standards.ts'
import { actingFor, awayIn, budgetIsTheMembers, electionInBylaws, lookingAfter, meetsIn, meetsOf } from './between-meetings.ts'
import type { Candidate } from './suggest.ts'
import { monthSaidFor } from './subjects.ts'

/**
 * What an organization ought to have written down, and what it has: the basics
 * its bylaws settle, and the procedures it will need before long. There is one
 * list for everybody, and a parent organization can ask more of the groups that
 * follow it.
 *
 * An item is checked off by whatever settles it: the answers to its questions,
 * an example, something written by hand, or something that was there already.
 * Or it is put aside. Nothing has to be: it is a list, and not a gate.
 */
export interface Item {
  id: Id
  title: string
  asks: string
  why?: string
  place: Place
  /** How far along a group comes to need it: see `milestones.ts`. */
  milestone: Stage
  /** The parent that asks for it. */
  from?: { id: Id; name: string }
  /** The part of the bylaws it is. */
  basic?: Basic
  /** Questions that write it. */
  form?: Form
  /** Examples that settle it. */
  starters: readonly Starter[]
  /** The parent's own, to start from. */
  theirs?: { procedure?: Id; policy?: Id }
  /** For somebody writing it themselves. */
  prompts: readonly string[]
  /** Only for a group that does one of these: see `about.ts`. */
  for?: readonly About[]
  /** Only for one that said what it does: the list everybody had before it was asked stays as long as it was. */
  known?: true
  /** Not for one its board alone runs, nor for a federation. */
  members?: true
  /** Only for one with a board, whether it is all there is or its members elect it. */
  board?: true
  /** Only for one that is any of these kinds of non-profit, or a part of one that is. */
  kinds?: readonly string[]
  /** Only for one that is just starting: for as long as it has nothing written. */
  starting?: true
  /** What it makes is a part of how the group is run, and not words: its questions add to what is there. */
  makes?: 'committees' | 'programs'
  /** Only if they like: it is shown beside this other item, and on nobody's list until it is settled, so that nobody is told that they lack it. */
  beside?: Id
}

/** A few questions, and what is done with the answers to them. */
export interface Form {
  questions: readonly Question[]
  /** What its answers are kept under. */
  saidAs: Id
  /** What its questions would be answered by what the documents say by now: see `Starter`. */
  reads?(handbook: Handbook): Said
  /** What the group has besides what a question can say: see `Starter`. */
  has?(handbook: Handbook): Readonly<Record<Id, readonly string[]>>
  build(handbook: Handbook, answers: Answers): void
}

const formOf = (basic: Basic): Form => ({ questions: basic.questions, saidAs: basic.id, ...(basic.reads ? { reads: basic.reads } : {}), build: (handbook, answers) => buildBasic(handbook, basic, answers) })

/** An example's questions, where it has some. Answers that leave too little to write from are refused, as an empty answer to one that is needed is. */
export const formFor = (example: Starter): Form | undefined =>
  example.questions && {
    questions: example.questions,
    saidAs: saidAs(example),
    ...(example.reads ? { reads: example.reads } : {}),
    ...(example.has ? { has: example.has } : {}),
    build: (handbook, answers) => {
      const lacks = example.lacks?.(answers, handbook) ?? false
      // Of one that is as it was, that is for whoever answers it again to say.
      const lacking = typeof lacks === 'boolean' ? [] : lacks.filter(({ question }) => !answers.isUntouched?.(question))
      if (lacks === true || lacking.length > 0) throw new IncompleteError(lacking)
      buildStarter(handbook, example, answers)
    },
  }

/**
 * Its questions, answered already as the group did the last time; or, where it
 * never has, with each number its own rule for the same thing says (see
 * `readback.ts`), and else the way most do. What the documents say otherwise
 * by now, of what the form can read, comes before any of that.
 */
const asAsked = (handbook: Handbook, { questions: usual, saidAs, build, reads, has }: Form): Question[] => {
  const read = reads?.(handbook) ?? {}
  const besides = has?.(handbook) ?? {}
  const said = saidNow(handbook, saidAs, usual)
  const questions = fitting(handbook, usual, said).map((question): Question => {
    // One that nobody has to answer is only not answered.
    if (question.kind === 'text' && !question.optional && read[question.id] === '') return { ...question, value: '', unread: true }
    return question.kind === 'several' && besides[question.id]?.length ? { ...question, besides: besides[question.id] } : question
  })
  if (said) return answeredAs(questions, { ...said, ...read })
  const { numbers, units, choices, several } = readBack(handbook, questions, build)
  return questions.map((question): Question => {
    if (Object.hasOwn(read, question.id)) return answeredAs([question], read)[0]
    if (question.kind === 'choice' && Object.hasOwn(choices, question.id)) return { ...question, value: choices[question.id] }
    if (question.kind === 'several' && Object.hasOwn(several, question.id)) return { ...question, value: several[question.id] }
    if (question.kind !== 'number' || !Object.hasOwn(numbers, question.id)) return question
    return { ...question, value: numbers[question.id], ...(question.units && Object.hasOwn(units, question.id) ? { units: { ...question.units, value: units[question.id] } } : {}) }
  })
}

/** Every question that asks which other organization it is, and what its answer is kept under. */
const THEIRS = BASICS.flatMap(({ id, questions }) => questions.flatMap((question) => (question.kind === 'text' && question.theirs ? [{ basic: id, question: question.id }] : [])))

/** The other organization that has a say in this one, as it was named before; or its parent, where it has one. */
const theirNameIn = (handbook: Handbook): string => {
  for (const { basic, question } of THEIRS) {
    const said = saidFor(handbook, basic)?.[question]
    if (typeof said === 'string' && said) return said
  }
  const parents = Object.values(handbook.origins)
  return parents.length === 1 ? parents[0].name : ''
}

/** What a policy that fills a standard says, where it always says the same: but for an answer that is nobody by name, as a committee's own head, which is asked by itself. */
const saidIn = (handbook: Handbook, standard: string): string | undefined => {
  const policy = standardsIn(handbook).get(standard)
  return policy?.kind === 'choice' && policy.cases.every(({ outcome }) => isKnown(standard, outcome)) ? policy.outcomes.find(({ id }) => id === policy.otherwise)?.label.trim() : undefined
}

/** With the usual answers of a group like this one: its own name where that is asked for, and nothing about growing for one that says it grows nothing. */
const fitting = (handbook: Handbook, questions: readonly Question[], said?: Said): Question[] => {
  const about = aboutOf(handbook)
  const { name } = handbook.organization
  const whole = yearsDues(handbook)
  return suiting(handbook, forThem(handbook, questions), said).map((question): Question => {
    if (question.kind === 'number' && question.comesTo) return { ...question, comesTo: { ...question.comesTo, ...(whole === undefined ? {} : { whole }) } }
    if (question.kind === 'text' && question.named) return name ? { ...question, value: name } : question
    const already = question.kind === 'text' && question.saidBy ? saidIn(handbook, question.saidBy) : undefined
    if (already) return { ...question, value: already } as Question
    if (question.kind === 'text' && question.theirs) return { ...question, value: theirNameIn(handbook) }
    if (!about || about.includes('grows') || !('elsewhere' in question) || question.elsewhere === undefined) return question
    return { ...question, value: question.elsewhere } as Question
  })
}

/** Each question about a color, with whoever here most often has it to tick. One that is nobody's yet, and most likely stays so, is out of the way, unless they all are. */
const offering = (handbook: Handbook, questions: readonly Question[]): Question[] => {
  if (!questions.some((question) => question.kind === 'text' && question.tint)) return [...questions]
  const likely = likelyIn(handbook)
  const some = [...likely.values()].some((who) => who.length > 0)
  return questions.map((question): Question => {
    if (question.kind !== 'text' || !question.tint) return question
    const offers = likely.get(question.tint) ?? []
    return { ...question, offers, ...(some && offers.length === 0 && !question.value ? { more: true } : {}) }
  })
}

/** What whoever acts for the members does with something in a month they don't meet in, by the name of the first there is. */
const takingIt = ([first, second]: readonly Acting[]): string | undefined =>
  first && `${first.who} ${first.many ? 'take' : 'takes'} it in that month${second ? `, or ${lowerFirst(second.who)}, where ${first.many ? 'they don’t' : 'it doesn’t'} meet then either` : ''}`

type Picked = Extract<Question, { kind: 'choice' }>
type Listed = Extract<Question, { kind: 'rows' }>

/** The month of one, with when whoever it is for meets, who has it in their place now, and what the bylaws say of it. */
const inItsMonth = (handbook: Handbook, meets: MeetsBy, question: Picked & Required<Pick<Picked, 'comesUp'>>, then: string | undefined): Picked => {
  const { before, is, title } = question.comesUp
  const away = before === 'membership' ? awayIn(handbook, title, then === 'kept') : []
  // Where they meet in every month as well, once another body has it for them.
  const theirs = meets[before === 'acting' ? lookingAfter(handbook) : before] ?? (away.length > 0 ? meetsOf(handbook, 'membership', true) : undefined)
  const set = is === 'election' ? electionInBylaws(handbook) : undefined
  const year = is === 'budget' ? fiscalYearOf(handbook) : undefined
  const paid = is === 'dues' ? monthSaidFor(handbook, 'dues') : undefined
  const { organization } = handbook
  const note = [
    // Whoever looks after it, by the same name as in what is written from it.
    is === 'insurance' && hasBoard(organization) && hasExecutive(organization) ? `The ${boardName(organization)} votes on it, before it runs out.` : question.note,
    set && `Your bylaws hold it in ${monthName(set)}.`,
    year && (year.of ? `${capitalize(possessive(year.of.name))} fiscal year begins in ${monthName(year.month)}, and yours with it.` : `Yours begins in ${monthName(year.month)}.`),
    paid && `Yours are paid in ${monthName(paid)}.`,
  ]
  return {
    ...question,
    note: note.filter(Boolean).join(' '),
    comesUp: { ...question.comesUp, ...(theirs ? { meets: theirs } : {}), ...(away.length > 0 ? { away } : {}), ...(set ? { set } : {}), ...(is === 'budget' && budgetIsTheMembers(handbook) ? { theirs: true } : {}) },
  }
}

/** Each of a list, with when everybody meets, and what others have in place of the members now. */
const inTheirMonths = (handbook: Handbook, meets: MeetsBy, question: Listed): Listed => {
  const away = Object.fromEntries(
    question.value.flatMap(({ what, before, then }) => {
      const its = before === 'membership' && what ? awayIn(handbook, capitalize(phrase(what)), then === 'kept') : []
      return its.length > 0 ? [[what, its] as const] : []
    })
  )
  const members = Object.keys(away).length > 0 ? meetsOf(handbook, 'membership', true) : undefined
  return { ...question, meets: { ...meets, ...(members ? { membership: members } : {}) }, ...(members ? { away } : {}) }
}

/** Each question about the month in which something comes before a meeting, with whose meetings are not in every month, so that what becomes of it in the others can be asked. */
const knowingWhenTheyMeet = (handbook: Handbook, questions: readonly Question[]): Question[] => {
  const isAbout = (question: Question) => (question.kind === 'choice' ? question.comesUp !== undefined || question.unheld !== undefined : question.kind === 'rows' && question.columns.some(({ unheld }) => unheld))
  if (!questions.some(isAbout)) return [...questions]
  const [meets, taking] = [meetsIn(handbook), takingIt(actingFor(handbook))]
  const named = (options: readonly Option[] = []) => options.map((option) => (option.value === 'taken' && taking ? { ...option, label: taking } : option))
  const thenOf = (id: Id) => questions.find((other): other is Picked => other.kind === 'choice' && other.unheld?.of === id)
  const known = questions.map((question): Question => {
    if (question.kind === 'rows' && isAbout(question)) return inTheirMonths(handbook, meets, { ...question, columns: question.columns.map((column) => (column.unheld ? { ...column, options: named(column.options) } : column)) })
    return question.kind === 'choice' && question.comesUp ? inItsMonth(handbook, meets, { ...question, comesUp: question.comesUp }, thenOf(question.id)?.value) : question
  })
  return known.map((question): Question => {
    if (question.kind !== 'choice' || !question.unheld) return question
    const month = known.find((other): other is Picked => other.kind === 'choice' && other.id === question.unheld!.of)
    const unheld = month?.comesUp && unheldIn({ ...month.comesUp, month: month.value, ways: WAYS_OUT.filter((way) => question.options.some(({ value }) => value === way)) })
    // To give something back is only an answer once somebody else has it, and they meet.
    const options = question.options.filter(({ value, again }) => !again || unheld?.again || value === question.value)
    return { ...question, options: named(options) }
  })
}

/** The question about the treasurer's report, with why it starts from the month it does, where a sponsor wants one by a date. */
const knowingWhoWantsReports = (handbook: Handbook, questions: readonly Question[]): Question[] => {
  const wanted = reportDatesAbove(handbook)
  if (wanted.length === 0) return [...questions]
  return questions.map((question): Question =>
    question.kind === 'choice' && question.comesUp?.is === 'money'
      ? { ...question, note: [question.note, ...wanted.map(({ of, ...dates }) => `${of.name} wants a report ${reportDatesInEnglish(dates)}.`)].filter(Boolean).join(' ') }
      : question
  )
}

/**
 * The same, in this group's own words for whoever votes, and acts, in it. When
 * it meets starts from a day that nothing else is on, and says which are
 * taken, in its parent's words and not in its own.
 */
export const questionsIn = (handbook: Handbook, form: Form): Question[] => {
  const usual = asAsked(handbook, form)
  // What they have of their own is said in their words already.
  const theirs = offering(
    handbook,
    inTheirWords(handbook, usual).map((question, at): Question => {
      const { besides } = usual[at] as { besides?: readonly string[] }
      return question.kind === 'several' && besides ? { ...question, besides } : question
    })
  )
  const asked = knowingWhoWantsReports(handbook, knowingWhenTheyMeet(handbook, theirs))
  if (form.saidAs !== MEETINGS_BASIC.id && form.saidAs !== LEADING_BASIC.id) return asked
  // What they said already is theirs to say again.
  const answered = saidFor(handbook, form.saidAs)?.day !== undefined
  // A board of its own keeps clear of when the members meet as well.
  const besides = form.saidAs === LEADING_BASIC.id ? regularMeetingsOf(handbook).filter(({ who }) => who === 'members') : []
  return keepingClear(handbook, asked, { besides, answered })
}

/** Its questions as they are, but for one that this group has to answer, since its documents do so in words that cannot be read: what its answers are read by, once they are sent. */
export const readBy = (handbook: Handbook, form: Form): Question[] => {
  const unread = new Map(asAsked(handbook, form).flatMap((question) => (question.kind === 'text' && question.unread ? [[question.id, question]] : [])))
  return form.questions.map((question) => unread.get(question.id) ?? question)
}

const starter = (id: Id): Starter[] => STARTERS.filter((candidate) => candidate.id === id)

/** The procedures nearly every group comes to need, in the order it does. */
const PROCEDURES: readonly ({ starter: Id; milestone: MilestoneId } & Pick<Item, 'id' | 'title' | 'asks' | 'why' | 'prompts' | 'for' | 'known' | 'members' | 'kinds' | 'starting' | 'beside'>)[] = [
  { id: FOUNDING_AGREEMENT, milestone: 'starting', title: 'Your founding agreement', asks: 'What are you starting, and who are its first members?', why: 'Articles of incorporation name the people who start a corporation. Every new group needs that said, whether or not it ever files any: until it is, nobody can tell who may vote on the bylaws.', starter: FOUNDING_AGREEMENT, prompts: ['What is it called, and what is it for?', 'Who starts it, and which of them takes an office?', 'Is it, or will it be, a corporation?'], starting: true },
  { id: 'holding-a-meeting', milestone: 'sharing', title: 'Holding a meeting', asks: 'What happens, from booking the place to the minutes?', starter: 'monthly-meeting', prompts: ['Who books the place?', 'Who sends the notice, and when?', 'How is something put on the agenda?', 'How are votes counted, and who writes them down?', 'Who gets the minutes?'] },
  { id: 'setting-the-agenda', beside: 'holding-a-meeting', milestone: 'sharing', title: 'Setting the agenda', asks: 'How does something get on the agenda, and by when?', why: 'Without it, a meeting decides things that nobody had time to think about, and what somebody wanted to bring up is found out on the day.', starter: 'setting-the-agenda', prompts: ['How long before the meeting can something be added?', 'Whom do you ask?', 'What about something that cannot wait?'] },
  { id: 'the-year', milestone: 'sharing', title: 'The year', asks: 'What comes up every year, and in which month?', why: 'The budget, the election, and the insurance come round whether or not anybody remembers. Written down once, each is on the agenda of the right meeting when its month comes, whoever is in office by then.', starter: 'what-the-year-brings', prompts: ['When is the budget voted on, and the officers elected?', 'How often does the treasurer report on the money?', 'What runs out unless somebody renews it?', 'What work comes back every year, and which committee does it?'], known: true },
  { id: 'welcoming-a-member', milestone: 'sharing', title: 'Welcoming a new member', asks: 'What happens between somebody asking to join and being a member?', starter: 'who-belongs', prompts: ['Who answers somebody who asks?', 'What do they do first?', 'Who decides, and when?', 'What happens on their first day?'] },
  { id: MEMBERSHIP_APPLICATION, milestone: 'growing', title: 'Your membership application', asks: 'What do you ask somebody who wants to join, and what do they agree to?', why: 'Without one, everybody is asked something else, and nobody is told what is expected of them until they are in.', starter: WRITING_THE_APPLICATION, prompts: ['What do you want to know about them?', 'What do they have to agree to?', 'What about somebody who cannot agree to all of it?'], members: true },
  { id: 'looking-over-applicants', milestone: 'growing', title: 'Somebody asks to join', asks: 'Who looks over somebody who asks, and what are they at first?', starter: 'looking-over-applicants', prompts: ['Who answers them, and says when they are in?', 'Are they a member in full at once, or on trial?'], members: true, known: true },
  { id: 'collecting-the-dues', milestone: 'growing', title: 'Collecting the dues', asks: 'What are the dues, how can they be paid, and who keeps the record?', starter: 'dues-each-year', prompts: ['What does each member pay for a year?', 'Once a year, every month, or in parts over the season?', 'What does somebody pay who joins late in the year?', 'Who keeps the record of who has paid?'], members: true, known: true },
  { id: 'checking-details', milestone: 'growing', title: 'Checking somebody’s details', asks: 'Who sees to it that a name or an address is right, and how?', why: 'Sooner or later the group has to rely on one: to make out a check to a legal name, to send a letter that has to arrive, or to print a name tag. If nobody has said who checks it, either nobody does, or somebody asks for more than they need.', starter: 'checking-somebodys-details', prompts: ['Who checks them: the secretary, or a committee?', 'How is a legal name checked, and how is an address?', 'What is said to them, and what is never kept?', 'Can whoever checks a detail change it, or lock it?'] },
  { id: 'name-tag-colors', beside: 'checking-details', milestone: 'growing', title: 'Colors for name tags', asks: 'What color are name tags?', why: 'With a color for whoever looks after the money, signs people up or runs the events, somebody new sees at a glance whom to ask. Each such tag says in words what its color is for as well. Leave out any color you have no use for: with none, every name tag is white.', starter: 'name-tag-colors', prompts: ['Whom do people look for most often?', 'Which positions and committees have a color, and which one?', 'What color is everybody else’s?'] },
  { id: 'holding-an-election', milestone: 'growing', title: 'Holding an election', asks: 'How do people stand, and how are the votes counted?', starter: 'officers', prompts: ['How is somebody nominated?', 'Who counts?', 'What happens in a tie?', 'When do they start?'] },
  { id: 'spending', milestone: 'sharing', title: 'Spending money', asks: 'Who says yes to a purchase, and how is it paid?', starter: 'spending-money', prompts: ['Who is asked first?', 'Up to how much can one person say yes?', 'Where does the receipt go?'] },
  { id: 'adopting-a-budget', milestone: 'sharing', title: 'Adopting a budget', asks: 'What does the group expect to take in and spend this year, and who may spend each part?', starter: 'budget', prompts: ['What comes in, and from where?', 'What is spent, on what kinds of thing?', 'Which lines are given to a committee, an officer or a task force to spend?', 'Why each line is there, and why so much'] },
  { id: 'paying-somebody-back', milestone: 'sharing', title: 'Paying somebody back', asks: 'How does somebody who paid for something get their money?', starter: 'paying-members-back', prompts: ['What do they hand in, and by when?', 'Who pays them, and how soon?'] },
  { id: 'handling-a-complaint', milestone: 'caring', title: 'Handling a complaint', asks: 'What happens when one member is upset with another?', starter: 'complaints', prompts: ['Who do they tell?', 'How soon is it heard?', 'How is each side heard?', 'Who tells them what was decided?'] },
  { id: 'when-someone-is-hurt', milestone: 'caring', title: 'Children, and when someone is hurt', asks: 'Who does what when something goes wrong?', starter: 'children-and-safety', prompts: ['What is done first?', 'Who is told, and when?', 'What is written down?'], for: ['children', 'space', 'programs', 'help', 'volunteers'] },
  { id: 'looking-after-the-space', milestone: 'doing', title: 'Looking after the space', asks: 'What has to be done again and again, how often, and who sees that it is?', starter: 'the-space', prompts: ['What has to be done every day, or every week?', 'In which months?', 'Who asks people to do it, and finds someone when they cannot?', 'How does the next person know when it was last done?'], for: ['grows'] },
  { id: 'keeping-records', milestone: 'lasting', title: 'Keeping records', asks: 'What is kept, for how long, and where?', starter: 'records', prompts: ['Who keeps the minutes and the accounts?', 'How long is each kept?', 'Who can see what is about a person?'] },
  { id: 'starting-a-committee', milestone: 'sharing', title: 'Starting a committee', asks: 'How does a piece of the work get people of its own?', starter: 'committees', prompts: ['Who can propose one?', 'How is its head chosen?', 'How does it report?'] },
  { id: 'sharing-things-out', milestone: 'doing', title: 'Sharing things out', asks: 'Who gets what the group has only so many of, and what keeping one asks?', starter: 'sharing-a-resource', prompts: ['What is shared out: plots, beds, lockers?', 'Who can have one, and in what order?', 'What does keeping one ask, and when does it go back?'], for: ['shares', 'grows'] },
  { id: 'each-members-share', milestone: 'growing', title: 'Each member’s share', asks: 'What does each member give the group in a year?', starter: 'doing-ones-share', prompts: ['How many hours, and of what?', 'How many meetings?', 'Who keeps count, and reminds people?'], members: true },
  { id: 'when-rules-are-broken', milestone: 'caring', title: 'When rules are broken', asks: 'What happens when a member breaks a rule, the first time and after?', starter: 'steps-of-discipline', prompts: ['Who gives a warning?', 'When is there a fine, or a suspension?', 'How can a member appeal?'], members: true },
  { id: 'opening-and-closing', milestone: 'doing', title: 'Opening and closing', asks: 'When is the space open, when does it go quiet, and when is it locked?', starter: 'closing-time', prompts: ['When does music stop?', 'When does everyone leave?', 'Who locks up?'], for: ['space'] },
  { id: 'taking-on-projects', milestone: 'doing', title: 'Taking on projects', asks: 'How does something new for the space get proposed, paid for and built?', starter: 'projects', prompts: ['What goes in a proposal?', 'Who approves it?', 'Who sees it through?'], for: ['space'] },
  // What a group is asked once it has said what it does.
  { id: 'who-gets-help', milestone: 'doing', title: 'Who gets help', asks: 'Who is it for, how often, and what are they asked?', starter: 'who-gets-help', prompts: ['Who is it for?', 'What are they asked, and what are they never asked?', 'Who decides when it is not clear?'], for: ['help'], known: true },
  { id: 'signing-up', milestone: 'doing', title: 'Signing up for something', asks: 'What does it take to be in a class, on a team or at a camp?', starter: 'signing-up', prompts: ['From what age?', 'What is signed, and by whom?', 'What if they cannot pay?'], for: ['programs'], known: true },
  { id: 'holding-an-event', milestone: 'doing', title: 'Holding an event', asks: 'Who says yes to one, and what has to be ready first?', starter: 'events', prompts: ['Who says yes?', 'How far ahead are people told?', 'Who is in charge on the day?'], for: ['programs'], known: true },
  { id: 'working-with-children', milestone: 'caring', title: 'Who may work with children', asks: 'What is checked before somebody is trusted with children, or with anybody at risk?', starter: 'working-with-children', prompts: ['What is checked, and how often?', 'May they help before it is done?', 'Who keeps track?'], for: ['children', 'help'], known: true },
  { id: 'somebody-being-harmed', milestone: 'caring', title: 'When somebody may be being harmed', asks: 'Who is told, and how soon?', starter: 'when-somebody-may-be-harmed', prompts: ['Who in the group is told?', 'When are the authorities told?'], for: ['children', 'help'], known: true },
  { id: 'welcoming-a-volunteer', milestone: 'growing', title: 'Welcoming a volunteer', asks: 'What happens between somebody offering to help and helping?', starter: 'new-volunteers', prompts: ['Who meets them?', 'What are they shown first?'], for: ['volunteers'], known: true },
  { id: 'hiring', milestone: 'outside', title: 'Hiring somebody', asks: 'Who agrees to a job, and how is somebody chosen for it?', starter: 'hiring', prompts: ['Who agrees to the job, and its pay?', 'Who may not be hired?'], for: ['staff'], known: true },
  { id: 'what-the-leader-is-paid', milestone: 'outside', title: 'Paying whoever is in charge', asks: 'Who sets it, and what is it compared with?', starter: 'paying-whoever-runs-it', prompts: ['Who sets it?', 'What is it compared with?'], for: ['staff'], known: true },
  { id: 'accepting-gifts', milestone: 'outside', title: 'Accepting a gift', asks: 'Who says yes to money, or anything else, and to what comes with it?', starter: 'gifts', prompts: ['Who can say yes?', 'What if it comes with conditions?'], for: ['gifts'], known: true },
  { id: 'money-for-something', milestone: 'outside', title: 'Gifts meant for one thing', asks: 'How does the group see that it is spent on that?', starter: 'money-given-for-something', prompts: ['Who keeps track?', 'Is whoever gave it told?'], for: ['gifts'], known: true },
  { id: 'no-side-in-politics', milestone: 'outside', title: 'Within our purposes, and no side in elections', asks: 'Who checks that what is done in our name is what we are for, and takes nobody’s side?', starter: 'purposes-and-politics', prompts: ['Who checks, and when?', 'What about a sign on the fence, or a candidate who asks to speak?', 'What can somebody do in their own name?'], kinds: ['charity', 'under'] },
  { id: 'giving-out-money', milestone: 'doing', title: 'Giving out grants', asks: 'How does the group choose who has them?', starter: 'giving-out-money', prompts: ['Who chooses?', 'By what?', 'Who may not have one?'], for: ['awards'], known: true },
  { id: 'raising-money', milestone: 'outside', title: 'Raising money', asks: 'Who says yes to a car wash, a raffle or an appeal, and who counts the cash?', starter: 'a-fundraiser', prompts: ['Who says yes?', 'Who counts the cash?', 'Does it need a license?'], for: ['gifts'], known: true },
  { id: 'paying-late', milestone: 'doing', title: 'When somebody pays late', asks: 'What happens when a monthly charge does not come?', starter: 'paying-late', prompts: ['How long is nothing said?', 'Is there a late fee?', 'What if they cannot pay?'], for: ['homes'], known: true },
  { id: 'changing-a-home', milestone: 'doing', title: 'Changing a home', asks: 'What does somebody need before work starts on their own home?', starter: 'changing-a-home', prompts: ['For which work do they ask?', 'Who agrees?', 'Who can do the work?'], for: ['homes'], known: true },
  { id: 'renting-out-a-home', milestone: 'doing', title: 'Leasing out a home', asks: 'Can somebody lease their home out, and for how long at least?', starter: 'renting-out-a-home', prompts: ['For how long at least?', 'Who is told who moves in?'], for: ['homes'], known: true },
  { id: 'animals-going-home', milestone: 'doing', title: 'Finding an animal a home', asks: 'What is seen to before an animal goes home with somebody?', starter: 'adopting-out-an-animal', prompts: ['Who can take one home?', 'What is done first?', 'What if it does not work out?'], for: ['animals'], known: true },
  { id: 'animals-staying', milestone: 'doing', title: 'Looking after an animal for a while', asks: 'Who can have one at home until it has a home of its own?', starter: 'fostering-an-animal', prompts: ['How many at once?', 'Who pays for what?'], for: ['animals'], known: true },
  { id: 'what-comes-round-again', milestone: 'lasting', title: 'What comes round again', asks: 'What has to be done every week, month or year, and who sees that it is?', starter: 'what-comes-round', prompts: ['What has to be filed, renewed, cleaned or checked?', 'How often is each?', 'Who sees that it is done?'], known: true },
  { id: 'signing-contracts', milestone: 'outside', title: 'Signing a contract', asks: 'Who can sign the group up to something, for how much and how long?', starter: 'signing-a-contract', prompts: ['Who can sign alone, and up to how much?', 'Who reads it first?', 'How may it be sent to the other side?'], known: true },
  { id: 'looking-after-our-apps', milestone: 'lasting', title: 'Who looks after our apps', asks: 'Who can change how people join, sign in, or read these documents?', starter: 'looking-after-our-apps', prompts: ['Who looks after each?', 'Who agrees to a change?', 'Who writes down who holds which position?'], known: true },
  { id: 'accounts-on-our-site', milestone: 'lasting', title: 'Accounts on our site', asks: 'Who may have an account, and what may another service be given from it?', starter: 'accounts-on-our-site', prompts: ['From what age?', 'What may another service be given, once somebody agrees?', 'How long is it kept what an account did?', 'How soon is one closed, and by whom?'], known: true },
  { id: 'writing-to-people', milestone: 'lasting', title: 'Writing to people', asks: 'Who may send people email and mail, and who reads what they write back?', starter: 'writing-to-people', prompts: ['Which services may write to people?', 'What goes by certified mail?', 'Who reads the answers, and looks at what did not arrive?'], known: true },
  { id: 'speaking-up', milestone: 'caring', title: 'Reporting something serious', asks: 'Who is told when money is missing, or the law is being broken?', starter: 'something-serious', prompts: ['Who do they tell?', 'And if it is about that person?'], known: true },
  { id: 'peoples-details', milestone: 'lasting', title: 'What we know about people', asks: 'Who may see the list of members, and what happens if something about somebody gets out?', starter: 'what-we-know-about-people', prompts: ['Who may see the list of members?', 'When may it be passed on?', 'Who is told if it gets out?'], known: true },
  { id: 'looking-over-policies', milestone: 'lasting', title: 'Looking over our policies', asks: 'How often is each one read again, and by whom?', starter: 'looking-over-our-policies', prompts: ['How often?', 'Who sees that it happens?'], known: true },
]

const COMMITTEES: Item = {
  id: YOUR_COMMITTEES,
  title: 'Your committees',
  asks: 'Which parts of the work have a few people of their own, and what does each do?',
  why: 'A few people who care about something get further with it than a meeting of everybody does. Most groups start with two or three. The members adopt the list as a policy, so adding another takes a vote and no change to the bylaws.',
  place: 'pnp',
  milestone: 'sharing',
  makes: 'committees',
  starters: [],
  prompts: ['Which parts of the work take more than one person?', 'What does each committee do, and what does it leave to others?', 'Who heads it?'],
}

const PROGRAMS: Item = {
  id: YOUR_PROGRAMS,
  title: 'Your programs',
  asks: 'What do you put on for people, who runs each, and who can come?',
  why: 'A program is what people outside know a group by: the concerts, the workshops, the workdays. Each has a page with what it is, when it is on, who may help and how one is held, and whichever committee runs it can change it without asking anybody else.',
  place: 'pnp',
  milestone: 'doing',
  makes: 'programs',
  starters: [],
  prompts: ['What do people come to you for?', 'Which committee runs each?', 'Who can lead one, or help at it?'],
  for: ['programs', 'space', 'grows', 'children', 'help'],
  known: true,
}

const DEFAULT: readonly Item[] = [
  ...BASICS.map(
    (basic): Item => ({
      id: basic.id,
      title: basic.title,
      asks: basic.asks,
      why: basic.why,
      place: 'bylaws',
      milestone: BYLAWS_MILESTONES[basic.id] ?? BYLAWS_MILESTONE,
      basic,
      form: formOf(basic),
      starters: STARTERS.filter(({ bylaws }) => bylaws?.sections.some(({ policy }) => policy !== undefined && basic.policies.includes(policy))),
      prompts: basic.prompts,
      ...(basic.id === 'directors' ? { board: true as const } : {}),
    })
  ),
  ...PROCEDURES.flatMap(({ starter: example, ...item }): Item[] => {
    const starters = starter(example)
    // Grievances are one set of questions, which write what the bylaws say and the steps.
    const form = item.id === 'handling-a-complaint' ? formOf(BASICS.find(({ id }) => id === 'grievances')!) : formFor(starters[0])
    const written: Item = { ...item, place: 'pnp', starters, ...(form ? { form } : {}) }
    // The committees there are come before how there is another.
    // And what a group puts on, before how any one thing it puts on is agreed to.
    return item.id === 'starting-a-committee' ? [COMMITTEES, written] : item.id === 'holding-an-event' ? [PROGRAMS, written] : [written]
  }),
]

const EVERYBODYS: ReadonlyMap<Id, Item> = new Map(DEFAULT.map((item) => [item.id, item]))

/** Everything on everybody's list that a parent can have something of its own in place of. */
export const REPLACEABLE: readonly Pick<Item, 'id' | 'title' | 'place'>[] = DEFAULT

/** What a few of the items are, where nobody but the board votes: the same questions, asked of its directors. */
const OF_A_BOARD: Readonly<Record<Id, Partial<Pick<Item, 'title' | 'asks' | 'why'>>>> = {
  'who-belongs': { title: 'Who serves on the board', asks: 'Who can be a director, and who says yes?', why: 'Without it, a seat goes to whoever a director happens to know, and nobody can say why it was them.' },
  'good-standing': { title: 'Which directors may vote' },
  'membership-ends': { title: 'When a director leaves', asks: 'How does someone stop being a director, and how can the others end it?' },
  'ending-or-dividing': { title: 'Ending the organization', asks: 'What happens if it comes to an end?', why: 'One that never decided this ends with nobody knowing where its money, and everything else it has, should go.' },
  leading: { title: 'The executive committee', asks: 'Who looks after things between the board meetings, and what may it decide?' },
}

/** The same, in a federation, where some of it is about the organizations in it. */
const ofAFederation = ({ one }: Sender): Readonly<Record<Id, Partial<Pick<Item, 'title' | 'asks'>>>> => ({
  'who-belongs': { title: 'Who belongs, and whom they send', asks: `How does ${withArticle(one)} join, and how many delegates does it send?` },
  'membership-ends': { title: `When ${withArticle(one)} leaves`, asks: `How does ${withArticle(one)} stop belonging, and how can the delegates end it?` },
})

/** What it said it is for, where it was asked. */
const purposeOf = (handbook: Handbook): string => {
  const said = saidFor(handbook, 'name-and-purpose')?.purpose
  return typeof said === 'string' ? said : ''
}

/** What a question starts from, where the documents say already: what they call whoever votes. */
const asSaid = (handbook: Handbook, item: Item): Item => {
  const { organization } = handbook
  const said: Record<Id, Question['value']> = {
    ...(item.id === 'who-belongs'
      ? {
          votes: organization.boardRun ? 'board' : organization.sends ? 'delegates' : 'members',
          called: organization.boardRun || organization.sends ? '' : (organization.member?.many ?? ''),
          organizations: organization.sends && organization.sends.many !== USUAL_SENDER.many ? organization.sends.many : '',
        }
      : {}),
    // A delegate comes to vote: what an organization does all year is its own.
    ...(item.id === 'good-standing' && organization.sends ? { hours: 0 } : {}),
    ...(item.id === 'good-standing' && organization.boardRun ? { dues: 'no' } : {}),
    ...(item.id === 'meetings' && organization.boardRun ? { special: BOARD_SPECIAL } : {}),
    // One that is there to support another has it named already, by itself or as what it has goes to.
    ...(item.id === 'ending-or-dividing' && kindOf(handbook)?.supports ? { assets: 'named' } : {}),
    ...(item.id === FOUNDING_AGREEMENT ? { purpose: purposeOf(handbook) } : {}),
    ...(item.id === KIND_OF_ORGANIZATION ? { kind: Object.keys(handbook.origins).length > 0 ? 'under' : 'charity' } : {}),
  }
  if (item.form && item.id === 'leading' && organization.boardRun) {
    // Its board is who meets already.
    const questions = item.form.questions.map((question) => (question.kind === 'choice' && question.id === 'leads' ? { ...question, options: question.options.filter(({ value }) => value === 'executive'), value: 'executive' } : question))
    return { ...item, form: { ...item.form, questions } }
  }
  if (item.form && item.id === FROM_ELSEWHERE_BASIC.id && organization.boardRun) {
    // A director decides by being there: no other member of a board sends in a ballot.
    const questions = item.form.questions.flatMap((question) =>
      question.kind === 'choice' && question.id === 'absent' ? [{ ...question, options: question.options.filter(({ value }) => value !== BALLOT_BEFOREHAND) }] : question.id === 'matters' ? [] : [question]
    )
    return { ...item, form: { ...item.form, questions } }
  }
  if (item.form && item.id === 'ending-or-dividing' && organization.boardRun) {
    // A board does not divide into local groups.
    const questions = item.form.questions.map((question) =>
      question.kind === 'choice' && question.id === 'by'
        ? { ...question, options: question.options.filter(({ value }) => value === 'whole'), value: 'whole' }
        : Object.hasOwn(said, question.id)
          ? ({ ...question, value: said[question.id] } as Question)
          : question
    )
    return { ...item, form: { ...item.form, questions } }
  }
  const elsewhere = notAsked(organization, item.id)
  if (item.form && elsewhere.length > 0) return { ...item, form: { ...item.form, questions: item.form.questions.filter(({ id }) => !elsewhere.includes(id)) } }
  const sent = saidOfSenders(item.id, organization.sends)
  if (!item.form || (Object.keys(said).length === 0 && !sent)) return item
  const questions = item.form.questions.map((question) => (Object.hasOwn(said, question.id) ? ({ ...question, value: said[question.id] } as Question) : question))
  return { ...item, form: { ...item.form, questions: sent ? everywhere(questions, sent) : questions } }
}

/** An item whose questions start from what a parent would say: the rest of them stay as they are for everybody. */
const startedFrom = (item: Item, answers: Ask['answers']): Item => {
  if (!item.form || !answers) return item
  const said = (question: Question): Question => {
    if (!Object.hasOwn(answers, question.id)) return question
    const answer = answers[question.id]
    return answeredAs([question], { [question.id]: question.kind === 'text' && Array.isArray(answer) ? answer.join('\n') : answer })[0]
  }
  return { ...item, form: { ...item.form, questions: item.form.questions.map(said) } }
}

/** Everything there is to settle, as it is kept: enough to tell what is settled, and not yet in the group's words. */
const itemsOf = (handbook: Handbook): Item[] => {
  const { organization, origins } = handbook
  const instead = new Map<Id, Ask>()
  const asked = Object.values(origins).flatMap((origin) =>
    (origin.asks ?? []).map((ask): Item => {
      const { id, title, asks = '', place, starter: example, procedure, policy } = ask
      // When the parent says, or when everybody comes to the one it stands in for; and otherwise with the rest of what it asks.
      const milestone = isMilestone(ask.milestone) ? ask.milestone : (EVERYBODYS.get(id)?.milestone ?? askedBy(origin.id))
      const own: Item = {
        id,
        title,
        asks,
        place,
        milestone,
        from: { id: origin.id, name: origin.name },
        starters: example ? starter(example) : [],
        ...(example && place === 'pnp' && starter(example)[0]?.questions ? { form: formFor(starter(example)[0]) } : {}),
        ...(procedure || policy ? { theirs: { procedure, policy } } : {}),
        prompts: asks ? [asks] : [],
      }
      // Everybody's, in the parent's words, and with what it has to start from: where the item is kept and what settles it stay as they are for everybody.
      const everybodys = DEFAULT.find((item) => item.id === id)
      if (!everybodys) return startedFrom(own, ask.answers)
      instead.set(id, ask)
      const { for: _for, known: _known, members: _members, board: _board, kinds: _kinds, starting: _starting, beside: _beside, ...item } = asSaid(handbook, everybodys)
      return startedFrom({ ...item, ...own, place: item.place, asks: asks || item.asks, starters: example ? own.starters : item.starters, prompts: item.prompts }, ask.answers)
    })
  )
  const about = aboutOf(handbook)
  const called = (item: Item): Item => ({ ...item, ...(organization.boardRun ? OF_A_BOARD[item.id] : {}), ...(organization.sends ? ofAFederation(organization.sends)[item.id] : {}), ...(about && !about.includes('children') ? WITHOUT_CHILDREN[item.id] : {}) })
  const suggested = instead.get(YOUR_COMMITTEES)?.committees
  const made = (item: Item): Item => {
    if (item.makes === 'committees') return { ...item, form: committeesForm(handbook, suggested) }
    if (item.makes === 'programs') return { ...item, form: programsForm(handbook) }
    if (item.id !== 'leading' || !item.form) return item
    // Those the bylaws would name are the ones a parent suggests for it, and each says what it does.
    const [{ questions, build, ...form }, seated] = [item.form, seatedIn(suggested).map((name) => ({ name }))]
    return {
      ...item,
      form: {
        ...form,
        questions: seated.length > 0 ? questions.map((question) => (question.kind === 'rows' && question.id === 'seated-committees' ? { ...question, value: seated } : question)) : questions,
        build(draft, answers) {
          build(draft, answers)
          describe(draft, suggested)
        },
      },
    }
  }
  return [...asked, ...DEFAULT.filter(({ id }) => !instead.has(id)).map((item) => asSaid(handbook, called(item)))].map(made)
}

/** An item in the group's own words. Saying a whole list of them takes a while: only what somebody is shown is. */
const inWords = ({ organization }: Pick<Handbook, 'organization'>, { form, starters, ...item }: Item): Item => ({
  ...inTheirWords({ organization }, item),
  ...(form ? { form } : {}),
  starters: starters.map((each) => named({ organization }, each)),
})

/** Everything there is to settle: what its parent asks, and then what any group might. */
export const everyItemOf = (handbook: Handbook): Item[] => itemsOf(handbook).map((item) => inWords(handbook, item))

/** An example, in this group's own words: but its questions, which `questionsIn` says as they are asked. Said twice, a "voting member" would be a voting voting member. */
export const named = (handbook: Pick<Handbook, 'organization'> & Partial<Pick<Handbook, 'answers'>>, { questions, fill, reads, has, settles, ...example }: Starter): Starter => ({
  ...inTheirWords(handbook, example),
  ...(questions ? { questions } : {}),
  ...(fill ? { fill } : {}),
  ...(reads ? { reads } : {}),
  ...(has ? { has } : {}),
  ...(settles ? { settles } : {}),
})

/** What a few are called where no children take part. */
const WITHOUT_CHILDREN: Readonly<Record<Id, Partial<Pick<Item, 'title' | 'asks'>>>> = {
  'when-someone-is-hurt': { title: 'When someone is hurt' },
  'working-with-children': { title: 'Who may work with people at risk', asks: 'What is checked before somebody is trusted with anybody who could be harmed?' },
}

/** Whether an item is for a group like this one: what its parent asks always is. */
const isTheirs = (handbook: Handbook, item: Item): boolean =>
  item.from !== undefined || (item.beside === undefined && isFor(handbook, item) && !(item.starting && Object.keys(handbook.policies).length > 0) && !(item.known && !aboutOf(handbook)) && !(item.members && (handbook.organization.boardRun || handbook.organization.sends)) && !(item.board && !boardOf(handbook.organization)) && !(item.kinds && !item.kinds.includes(kindOf(handbook)?.kind ?? '')))

/** What is on an organization's list: what is for a group like it, and anything else it has settled. */
export const checklistOf = (handbook: Handbook): Item[] => {
  const theirs = itemsOf(handbook)
    .filter((item) => isTheirs(handbook, item) || standingOfItem(handbook, item) === 'settled')
    .map((item) => inWords(handbook, item))
  if (!aboutOf(handbook)) return theirs
  // What a group like this one is there to do leads its procedures: what every group has can wait.
  const particular = (item: Item) => item.place === 'pnp' && !item.from && item.for !== undefined
  const first = theirs.findIndex((item) => item.place === 'pnp' && !item.from)
  // The fewer kinds of groups it is for, the more it says about this one.
  const leading = theirs.filter(particular).sort((one, other) => one.for!.length - other.for!.length)
  return [...theirs.slice(0, first).filter((item) => !particular(item)), ...leading, ...theirs.slice(first).filter((item) => !particular(item))]
}

/** What is not, and other groups write down: to be found, and taken up, by one that turns out to need it. */
export const othersOf = (handbook: Handbook): Item[] =>
  itemsOf(handbook)
    .filter((item) => !isTheirs(handbook, item) && standingOfItem(handbook, item) !== 'settled')
    .map((item) => inWords(handbook, item))

/** Where the questions are that a policy or a procedure was written from, under `drafts/…`: changing an answer is easier than changing it. */
export const askedFor = (handbook: Handbook, kind: 'policies' | 'procedures', id: Id): string | undefined => {
  const answered = (form?: Form) => form !== undefined && saidFor(handbook, form.saidAs) !== undefined
  // Its own, or a group's it wrote over in its place (see `takenOver`).
  const has = (example: Starter) => (example[kind].some((thing) => thing.id === id) || (kind === 'policies' && writtenByStarter(handbook, example).includes(id))) && !example.bylaws?.sections.some(({ policy }) => policy === id)
  const item = itemsOf(handbook).find(
    ({ form, basic, starters }) => answered(form) && (kind === 'policies' && basic ? [...basic.policies, ...(basic.more ?? [])].includes(id) : !basic && starters.some(has))
  )
  if (item) return `checklist/${item.id}`
  const example = STARTERS.find((candidate) => answered(formFor(candidate)) && has(candidate))
  return example && `starters/${example.id}`
}

export const itemIn = (handbook: Handbook, id: Id): Item | undefined => {
  const item = itemsOf(handbook).find((one) => one.id === id)
  return item && inWords(handbook, item)
}

/** Everything settled in some documents, by the ids of the items: to ask of many at once. */
export const settledIn = (handbook: Handbook): Set<Id> =>
  new Set(itemsOf(handbook).flatMap((item) => (standingOfItem(handbook, item) === 'settled' ? [item.id] : [])))

/**
 * The standards that settle an item, where they are not just those its own
 * questions or its example write. A group that wrote its documents long before
 * it had a checklist has its own names for all of this, and what a rule fills
 * is what says which it is.
 */
const SETTLED_BY: Readonly<Record<Id, readonly string[]>> = {
  'name-and-purpose': ['procedure/mission'],
  'who-belongs': ['membership/joining', 'membership/trial-membership'],
  [FOUNDING_AGREEMENT]: ['membership/founding-members'],
  'membership-ends': ['membership/expulsion', 'membership/leaving', 'membership/discipline'],
  electing: ['meetings/elections', 'meetings/nominations'],
  meetings: ['meetings/when-the-members-meet', 'meetings/regular-meetings', 'meetings/annual-meeting'],
  'from-elsewhere': ['meetings/remote-participation'],
  'conflicts-of-interest': ['procedure/conflicts-of-interest', 'meetings/conflicts-at-a-meeting'],
  leading: ['membership/board', 'meetings/executive-committee', 'meetings/executive-meetings', 'meetings/board-quorum'],
  directors: ['membership/directorship', 'membership/board-makeup'],
  committees: ['procedure/committee-creation', 'procedure/committees', 'procedure/additional-committees', 'procedure/committee-makeup'],
  grievances: ['membership/due-process', 'membership/grievances', 'membership/grievance-timing', 'membership/grievance-presiding', 'procedure/disputes'],
  // Whose the record of dues is, the bylaws' question on good standing asks too: that alone collects none.
  'collecting-the-dues': ['membership/dues-payment', 'membership/dues-collection', 'membership/dues-proration', 'membership/dues-timing'],
  'adopting-a-budget': ['finances/budget', 'finances/budget-preparation'],
  'paying-somebody-back': ['finances/reimbursement'],
  'handling-a-complaint': ['membership/due-process', 'membership/grievance-timing', 'membership/grievance-presiding'],
  'when-someone-is-hurt': ['operations/children', 'operations/incident-reports'],
  'keeping-records': ['documents/records'],
  'opening-and-closing': ['operations/hours-of-use', 'operations/public-hours', 'operations/open-hours', 'operations/locking-up'],
}

const nameOf = (short: string) => short.replace('/', '.fairgarden.org/policies/')

const standardsFor = (item: Item): Set<string> => {
  if (Object.hasOwn(SETTLED_BY, item.id)) return new Set(SETTLED_BY[item.id].map(nameOf))
  // One in place of everybody's is settled by what settles theirs as well.
  const starters = [...item.starters, ...((item.from && EVERYBODYS.get(item.id)?.starters) || [])]
  const usual = item.basic ? item.basic.policies : starters.flatMap(({ policies }) => policies.map(({ id }) => id))
  return new Set(STANDARDS.flatMap((standard) => (standard.usual && usual.includes(standard.usual) ? [standard.name] : [])))
}

/** Those the bylaws ask about: a rule for joining does not say what is done when somebody asks to. */
const OF_THE_BYLAWS = new Set(DEFAULT.filter(({ place }) => place === 'bylaws').flatMap((item) => [...standardsFor(item)]))

/** What there is that fills one of its standards, under whatever name: sections of the bylaws, procedures that go by such a rule, and the rule itself where the P&P holds it. */
const fillingFor = (handbook: Handbook, item: Item): { sections: Set<Section>; procedures: Set<Id>; policies: Set<Id> } => {
  const standards = standardsFor(item)
  const usual = new Set(STANDARDS.flatMap((standard) => (standard.usual && standards.has(standard.name) ? [standard.usual] : [])))
  const fills = (id: Id) => {
    if (!Object.hasOwn(handbook.policies, id)) return false
    const { standard } = handbook.policies[id]
    return standard ? standards.has(standard) : usual.has(id)
  }
  const held = handbook.pnp.chapters.flatMap(policiesHeld)
  const inPnp = [...new Set(held)].filter(fills).flatMap((id) => (handbook.policies[id].covers ? [] : [handbook.policies[id]]))
  if (item.place === 'bylaws') {
    const sections = handbook.bylaws.articles.flatMap((article) => article.sections.filter((section) => !section.covers && policiesIn(section).some(fills)))
    // Some have in their P&P what most have in their bylaws, such as their rules of order.
    return { sections: new Set(sections), procedures: new Set(), policies: new Set(sections.length > 0 ? [] : inPnp.map(({ id }) => id)) }
  }
  const procedures = Object.values(handbook.procedures).filter((procedure) => !procedure.covers && procedure.steps.length > 0 && goesBy(procedure).some(fills))
  const alone = inPnp.filter(({ standard }) => !(standard && OF_THE_BYLAWS.has(standard)))
  // What a parent asks is answered wherever the group says it, its bylaws as much as anywhere.
  const sections = item.from ? handbook.bylaws.articles.flatMap((article) => article.sections.filter((section) => !section.covers && policiesIn(section).some(fills))) : []
  return { sections: new Set(sections), procedures: new Set(procedures.map(({ id }) => id)), policies: new Set(alone.map(({ id }) => id)) }
}

/** Whether it has been settled, by whichever way. */
export const standingOfItem = (handbook: Handbook, item: Item): Standing => {
  const written = standingAsWritten(handbook, item)
  if (written === 'settled' || written === 'started') return written
  const { sections, procedures, policies } = fillingFor(handbook, item)
  return sections.size + procedures.size + policies.size > 0 ? 'settled' : written
}

/** Those of some rules that the group has put in the P&P instead of its bylaws. */
const movedOf = ({ pnp }: Handbook, rules: readonly Id[] = []): Id[] => (rules.length > 0 ? pnp.chapters.flatMap(({ policies }) => policies.filter((id) => rules.includes(id))) : [])

/** By its own questions or example, or by what was said to settle it. */
const standingAsWritten = (handbook: Handbook, item: Item): Standing => {
  if (item.makes === 'committees' && Object.values(handbook.committees).some(({ taskForce }) => !taskForce)) return 'settled'
  if (item.makes === 'programs' && programsIn(handbook).length > 0) return 'settled'
  const written = item.basic ? standingIn(handbook, item.basic) : 'open'
  if (written === 'settled') return 'settled'
  const sections = handbook.bylaws.articles.flatMap((article) => article.sections).filter(({ covers }) => covers === item.id)
  const procedures = Object.values(handbook.procedures).filter(({ covers }) => covers === item.id)
  if (sections.some(({ text, policy }) => text || policy) || procedures.some(({ steps }) => steps.length > 0)) return 'settled'
  if (Object.values(handbook.policies).some(({ covers }) => covers === item.id) || movedOf(handbook, item.basic?.policies).length > 0) return 'settled'
  // An example settles a procedure by being there; a rule in the bylaws is the basic's to judge.
  const there = (example: Starter) =>
    item.place === 'pnp' && example.procedures.length > 0
      ? example.procedures.some(({ id }) => Object.hasOwn(handbook.procedures, id))
      : isAdded(handbook, example)
  if (!item.basic && item.starters.some(there)) return 'settled'
  if (written === 'started' || sections.length + procedures.length > 0) return 'started'
  return handbook.checklist?.unneeded?.includes(item.id) ? 'unneeded' : 'open'
}

interface Written {
  sections: ({ section: Section } & Whose)[]
  procedures: ({ procedure: Procedure } & Whose)[]
  /** Those in no section, which are in the P&P. */
  policies: ({ policy: Policy } & Whose)[]
  /** For the item that makes them. */
  committees: { committee: Committee; fixed: boolean }[]
  /** For the item that starts them. */
  programs: { program: Chapter; fixed: boolean }[]
}

/** The parent's it is, where it is one's; and whether it is not to be changed here, for that or because the repository has it. */
export interface Whose {
  holder?: Origin
  fixed: boolean
}

export const whoseIs = (handbook: Handbook, thing: { kind: 'articles' | 'policies' | 'procedures'; id: Id }): Whose => ({ holder: holderOf(handbook, thing), fixed: isFixed(handbook, thing) })

/** Who will be able to read what settles it, once that is adopted: as most answer its questions, and by its examples. */
export const readersOfItem = (handbook: Handbook, { basic, starters }: Item): Set<Readers> =>
  readersWritten([...(basic ? builtHere(handbook, basic, usualAnswers(basic.questions)).policies : []), ...starters.flatMap(({ policies }) => policies)])

/** What settles it, and whose that is. */
export const writtenFor = (handbook: Handbook, item: Item): Written => {
  const rules = new Set([...(item.basic?.policies ?? []), ...(item.basic?.more ?? []), ...item.starters.flatMap(({ bylaws }) => bylaws?.sections.flatMap(({ policy }) => policy ?? []) ?? [])])
  const examples = new Set(item.place === 'pnp' ? item.starters.flatMap(({ procedures }) => procedures.map(({ id }) => id)) : [])
  // Where there are no steps to go by them, its rules are all that it writes.
  const alone = new Set(item.place === 'pnp' ? item.starters.flatMap(({ procedures, policies }) => (procedures.length > 0 ? [] : policies.map(({ id }) => id))) : [])
  // Only where nothing else settles it: beside its own answers, a rule like it is another matter.
  const filling = standingAsWritten(handbook, item) === 'settled' ? undefined : fillingFor(handbook, item)
  const sections = handbook.bylaws.articles.flatMap(({ id, sections }) =>
    sections
      // What another item's answers wrote is shown there.
      .filter((section) => section.covers === item.id || (!section.covers && item.place === 'bylaws' && section.policy !== undefined && rules.has(section.policy)) || filling?.sections.has(section))
      .map((section) => ({ section, ...whoseIs(handbook, { kind: 'articles', id }) }))
  )
  const moved = new Set(movedOf(handbook, [...(item.basic?.policies ?? []), ...(item.basic?.more ?? [])]))
  return {
    sections,
    procedures: inOrder(handbook, 'procedures')
      .filter(({ id, covers }) => covers === item.id || examples.has(id) || filling?.procedures.has(id))
      .map((procedure) => ({ procedure, ...whoseIs(handbook, { kind: 'procedures', id: procedure.id }) })),
    policies: inOrder(handbook, 'policies')
      .filter(({ id, covers }) => (covers === item.id || moved.has(id) || alone.has(id) || filling?.policies.has(id)) && !sections.some(({ section }) => policiesIn(section).includes(id)))
      .map((policy) => ({ policy, ...whoseIs(handbook, { kind: 'policies', id: policy.id }) })),
    committees: item.makes === 'committees' ? Object.values(handbook.committees).map((committee) => ({ committee, fixed: isFixed(handbook, { kind: 'committees', id: committee.id }) })) : [],
    programs: item.makes === 'programs' ? programsIn(handbook).map((program) => ({ program, fixed: isFixed(handbook, { kind: 'chapters', id: program.id }) })) : [],
  }
}

/** The policies a procedure goes by: what its steps turn on, and what it carries out. */
export const goesBy = ({ carriesOut, steps }: Procedure): Id[] => [...new Set([...(carriesOut ? [carriesOut.policy] : []), ...steps.flatMap((step) => step.policies.map(({ policy }) => policy))])]

/** What the items of the bylaws are for. */
const OF_BASICS: ReadonlySet<Id> = new Set(BASICS.flatMap(({ policies, more = [] }) => [...policies, ...more]))

/**
 * The rules an item shows after what settles it: those its steps turn on, and
 * what its answers wrote besides, as the open hours are with opening and
 * closing. Not what another item is for, which is shown with that: the officers
 * are written with an election as well.
 */
export const shownWith = (handbook: Handbook, item: Item, { sections, procedures, policies }: Written): Id[] => {
  const above = new Set([...sections.flatMap(({ section }) => policiesIn(section)), ...policies.map(({ policy }) => policy.id)])
  const besides = item.starters.flatMap((starter) => writtenByStarter(handbook, starter)).filter((id) => !OF_BASICS.has(id))
  return [...new Set([...procedures.flatMap(({ procedure }) => goesBy(procedure)), ...besides])].filter((id) => !above.has(id) && Object.hasOwn(handbook.policies, id))
}

/** All an item says, with the rules its sections and steps turn on, to compare. */
const inFull = (handbook: Handbook, item: Item) => {
  const { sections, procedures, policies, committees, programs } = writtenFor(handbook, item)
  const rules = [...new Set([...sections.flatMap(({ section }) => policiesIn(section)), ...procedures.flatMap(({ procedure }) => goesBy(procedure))])].sort()
  return { sections, procedures, policies, committees, programs, rules: rules.map((id) => (Object.hasOwn(handbook.policies, id) ? handbook.policies[id] : id)) }
}

/** Whether a draft has an item just as what it started from has it, and has it at all. */
export const untouched = (handbook: Handbook, before: Handbook, item: Item): boolean =>
  !isOpen(standingOfItem(before, item)) && canonical(inFull(handbook, item)) === canonical(inFull(before, item))

export const isOpen = (standing: Standing): boolean => standing === 'open' || standing === 'started'

/*
 * A draft's title, while it is the one the checklist gave it.
 */

/** What a draft settles of the checklist that `base`, what it started from, does not: in the list's order. What it puts aside it writes nothing for. */
export const draftedItems = (handbook: Handbook, base: Handbook): Item[] =>
  checklistOf(handbook).filter((item) => {
    if (standingOfItem(handbook, item) !== 'settled') return false
    const before = itemIn(base, item.id)
    return !before || standingOfItem(base, before) !== 'settled'
  })

/** As many as are named in a title; the rest are counted. */
const NAMED = 3

/** A title after the first, as it reads inside a sentence: "meetings", but "MLT reports" as it is. */
const inSentence = (title: string) => (/^\p{Lu}\p{Ll}/u.test(title) ? title[0].toLowerCase() + title.slice(1) : title)

/**
 * A draft's title, from what it settles of the checklist: "Electing
 * officers", "Electing officers and meetings", "Electing officers, meetings
 * and committees", "Electing officers, meetings and 2 more". Nothing, for
 * nothing.
 */
export const titleFor = (items: readonly Pick<Item, 'title'>[]): string => {
  const titles = items.map(({ title }, index) => (index === 0 ? title : inSentence(title)))
  if (titles.length <= 1) return titles.join('')
  if (titles.length <= NAMED) return `${titles.slice(0, -1).join(', ')} and ${titles.at(-1)}`
  return `${titles.slice(0, NAMED - 1).join(', ')} and ${titles.length - (NAMED - 1)} more`
}

/**
 * The title of a draft the checklist started, after a change: what it settles
 * now, or the title it had where that is nothing. Only for one the app
 * named (its `kind` is `checklist`): one somebody named, even the same, is
 * theirs.
 */
export const retitled = (title: string, after: Handbook, base: Handbook): string => titleFor(draftedItems(after, base)) || title

/*
 * Checking one off by hand.
 */

const chapterOfOurs = (handbook: Handbook, title: string) =>
  handbook.pnp.chapters.find((chapter) => chapter.title === title && !isFixed(handbook, { kind: 'chapters', id: chapter.id })) ?? addChapter(handbook, title)

/** Somewhere empty to write it: a section of the bylaws, or a procedure, whose id this answers. */
export const writeItem = (handbook: Handbook, item: Item): Id | undefined => {
  without(handbook, item.id)
  if (item.place === 'pnp') {
    const there = Object.values(handbook.procedures).find(({ covers }) => covers === item.id)
    if (there) return there.id
    const procedure = addProcedure(handbook, { title: item.title, chapter: chapterOfOurs(handbook, item.title).id })
    procedure.covers = item.id
    return procedure.id
  }
  if (standingOfItem(handbook, item) !== 'open') return undefined
  addArticle(handbook, item.title).sections.push({ id: idFrom(item.title, [], 'section'), title: item.title, covers: item.id })
  return undefined
}

const policiesOfPnp = ({ pnp, policies }: Handbook) => pnp.chapters.flatMap((chapter) => chapter.policies.flatMap((id) => (Object.hasOwn(policies, id) ? [policies[id]] : [])))

/** What could be said to settle it already: a section, a procedure or a policy of one's own that settles nothing else. */
export const couldSettle = (handbook: Handbook, { place }: Item): { value: string; title: string }[] =>
  place === 'pnp'
    ? [
        ...inOrder(handbook, 'procedures')
          .filter(({ id, covers, steps }) => !covers && steps.length > 0 && !isFixed(handbook, { kind: 'procedures', id }))
          .map(({ id, title }) => ({ value: `procedures/${id}`, title })),
        ...policiesOfPnp(handbook)
          .filter(({ id, covers }) => !covers && !isFixed(handbook, { kind: 'policies', id }))
          .map(({ id, title }) => ({ value: `policies/${id}`, title })),
      ]
    : handbook.bylaws.articles
        .filter(({ id }) => !isFixed(handbook, { kind: 'articles', id }))
        .flatMap((article) =>
          article.sections
            .filter(({ covers, text, policy }) => !covers && (text || policy))
            .map((section) => ({ value: `${article.id}/${section.id}`, title: `${article.title}: ${section.title}` }))
        )

/** Say that something that is there settles it. */
export const settleWith = (handbook: Handbook, item: Item, value: string): void => {
  if (!couldSettle(handbook, item).some((thing) => thing.value === value)) return
  without(handbook, item.id)
  if (item.place === 'pnp') {
    const [kind, id] = value.split('/')
    ;(kind === 'procedures' ? handbook.procedures : handbook.policies)[id].covers = item.id
    return
  }
  const [article, section] = value.split('/')
  const found = handbook.bylaws.articles.find(({ id }) => id === article)?.sections.find(({ id }) => id === section)
  if (found) found.covers = item.id
}

/** Start from the parent's own: a copy, which is this organization's to change. `from` is the parent's documents, where they are not in these. */
export const copyTheirs = (handbook: Handbook, item: Item, from: Handbook = handbook): void => {
  without(handbook, item.id)
  const { procedure, policy } = item.theirs ?? {}
  if (procedure && Object.hasOwn(from.procedures, procedure)) {
    const { from: origin, ...theirs } = structuredClone(from.procedures[procedure])
    const copy: Procedure = { ...theirs, id: idFrom(theirs.title, Object.keys(handbook.procedures), 'procedure'), covers: item.id, ...(origin ? { from: origin } : {}) }
    handbook.procedures[copy.id] = copy
    chapterOfOurs(handbook, item.title).procedures.push(copy.id)
  } else if (policy && Object.hasOwn(from.policies, policy)) {
    const theirs = structuredClone(from.policies[policy])
    const id = idFrom(theirs.title, Object.keys(handbook.policies), 'policy')
    handbook.policies[id] = { ...theirs, id, covers: item.id }
    if (item.place === 'pnp') chapterOfOurs(handbook, item.title).policies.push(id)
    else addArticle(handbook, item.title).sections.push({ id: idFrom(theirs.title, [], 'section'), title: theirs.title, policy: id, covers: item.id })
  }
}

/*
 * Starting from one.
 */

/** Everything a draft could start from, what is not settled yet first. */
export const candidatesIn = (handbook: Handbook): Candidate[] => {
  const items = checklistOf(handbook)
  const open = items.filter((item) => isOpen(standingOfItem(handbook, item)))
  const offered = new Set(items.flatMap(({ starters }) => starters.map(({ id }) => id)))
  // Those on the list are offered there, beside their questions; and those for a group like this one come first.
  const examples = STARTERS.filter((example) => !offered.has(example.id) && !example.replaces && !isAdded(handbook, example))
  return [
    ...open.map(({ id, title, asks }) => ({ start: `item:${id}`, title, about: asks })),
    ...[...examples.filter(({ id }) => starterIsFor(handbook, id)), ...examples.filter(({ id }) => !starterIsFor(handbook, id))].map(({ id, title, description }) => ({ start: `starter:${id}`, title, about: description })),
  ]
}

/**
 * What a group has already, to change rather than to write again: whatever of
 * the checklist it has settled, and each policy and procedure of its own. Not
 * a parent's, nor the repository's, which are nobody's to change here.
 */
export const oursIn = (handbook: Handbook): Candidate[] => [
  ...checklistOf(handbook).flatMap((item) => {
    const { sections, procedures, policies } = standingOfItem(handbook, item) === 'settled' ? writtenFor(handbook, item) : { sections: [], procedures: [], policies: [] }
    return [...sections, ...procedures, ...policies].some(({ fixed }) => !fixed) ? [{ start: `item:${item.id}`, title: item.title, about: item.asks, to: `checklist/${item.id}` }] : []
  }),
  ...(['policies', 'procedures'] as const).flatMap((kind) =>
    inOrder(handbook, kind)
      .filter(({ id }) => !isFixed(handbook, { kind, id }))
      .map(({ id, title, purpose }) => ({ start: `${kind}:${id}`, title: title || id, about: purpose ?? '', to: askedFor(handbook, kind, id) ?? `${kind}/${id}` }))
  ),
]

/** Everything in force that somebody can go to, wherever it is written: a parent's as well, since they go by it too. */
export const readable = (handbook: Handbook): Candidate[] => {
  const homes = homesOf(handbook)
  const all = (['policies', 'procedures'] as const).flatMap((kind) => inOrder(handbook, kind).map(({ id, title, purpose }) => ({ kind, id, title: title || id, about: purpose ?? '' })))
  // Two of one name are told apart by where each is.
  const named = Map.groupBy(all, ({ title }) => title)
  const whereOf = (kind: 'policies' | 'procedures', id: Id) =>
    kind === 'policies' ? (homes.get(id)?.heading ?? handbook.bylaws.articles.find((article) => article.id === homes.get(id)?.part)?.title ?? handbook.pnp.chapters.find((chapter) => chapter.id === homes.get(id)?.part)?.title) : handbook.pnp.chapters.find(({ procedures }) => procedures.includes(id))?.title
  return all.map(({ kind, id, title, about }) => {
    const where = named.get(title)!.length > 1 ? whereOf(kind, id) : undefined
    return { start: `${kind}:${id}`, title: where && where !== title ? `${title} (${where})` : title, about, to: `/${kind}/${id}` }
  })
}

/** What anything can be written with, when there is nothing nearer: for a title that nothing is about. */
export const blankCandidates = (): Candidate[] => BLANKS.map(({ id, title, description }) => ({ start: `blank:${id}`, title, about: description }))

