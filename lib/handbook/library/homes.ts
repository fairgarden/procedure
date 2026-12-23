import { capitalize, days, months, options, permission, phrase } from '../basics/write.ts'
import type { ChoicePolicy, Term } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { all, answer, atLeast, atMost, count, duration, holds, yesNo } from './helpers.ts'
import { enoughOf, must, noMoreThan, procedure, step } from './rule.ts'

/**
 * What people who share a building, a street or a co-op come to need written
 * down: what happens when somebody pays late, changing one's own home,
 * renting it out, and where the cars go.
 */

const yesOrNo = options({ yes: 'Yes', no: 'No' })

const PAYING_LATE: Starter = asked({
  id: 'paying-late',
  stage: 'running',
  title: 'When somebody pays late',
  description: 'What happens when a monthly charge, or anything else that is owed, does not come: a reminder, a late fee, a plan to catch up, and what comes after that.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'grace', kind: 'number', label: 'How long after it is due does nothing happen?', unit: 'days', min: 0, max: 60, value: 10 },
    { id: 'fee', kind: 'number', money: true, label: 'How much is the late fee?', note: 'With 0, there is none. The law may say how much is too much.', min: 0, max: 1000, value: 25 },
    { id: 'further', kind: 'number', label: 'After how long is it for the executive committee to decide what comes next?', unit: 'days', min: 14, max: 365, value: 60 },
    { id: 'plan', kind: 'choice', label: 'Can somebody who cannot pay it all ask to pay over time?', options: yesOrNo, value: 'yes' },
  ],
  fill(answers) {
    const [grace, fee] = [answers.number('grace'), answers.number('fee')]
    const further = Math.max(answers.number('further'), grace + 2)
    const plan = answers.choice('plan') === 'yes'
    const later = fee > 0 ? 'fee' : 'reminder'
    const terms: Term[] = fee > 0 ? [{ id: 'late-fee', type: 'money', label: 'The late fee', value: fee }] : []
    const facts = (late: number, asked: boolean) => ({ 'days-late': late, ...(plan ? { 'keeping-to-a-plan': asked } : {}) })
    const policy: ChoicePolicy = {
      id: 'when-a-payment-is-late',
      title: 'When a payment is late',
      topic: 'money',
      kind: 'choice',
      purpose: 'The bills are paid by what everyone owes, and everyone who falls behind hears the same thing.',
      notes: `${fee > 0 ? 'The late fee is {late-fee}, once for each payment that is late. ' : ''}${plan ? 'Anybody can ask to pay it over time, and the treasurer agrees a plan with them, in writing. ' : ''}What somebody owes is told to nobody who does not need to know it.`,
      ...(terms.length > 0 ? { terms } : {}),
      lead: 'What comes of a payment that is late is',
      facts: [duration('days-late', 'the time since it was due', 'days'), ...(plan ? [yesNo('keeping-to-a-plan', 'they have a plan to pay it over time, in writing, and are keeping to it', 'they have no plan to pay it over time, or have not kept to it')] : [])],
      outcomes: [
        { id: 'nothing', label: 'nothing yet' },
        ...(plan ? [{ id: 'plan', label: 'what the plan says, and no late fee while they keep to it' }] : []),
        later === 'fee' ? { id: 'fee', label: 'a reminder, and the late fee' } : { id: 'reminder', label: 'a reminder' },
        { id: 'further', label: 'whatever the executive committee decides, once they have been asked what happened', authority: 'executive' },
      ],
      cases: [
        ...(plan ? [{ id: 'by-a-plan', condition: all(holds('keeping-to-a-plan')), outcome: 'plan' }] : []),
        { id: 'in-time', condition: all(atMost('days-late', grace)), outcome: 'nothing' },
        { id: 'long-overdue', condition: all(atLeast('days-late', further)), outcome: 'further' },
      ],
      otherwise: later,
      examples: [
        answer('a-few-days', 'As late as it can be with nothing said', 'nothing', facts(grace, false)),
        answer('forgot', 'Forgot, and a day past that', later, facts(grace + 1, false)),
        ...(plan ? [answer('lost-a-job', 'Lost a job, and pays a little each month as was agreed', 'plan', facts(further, true)), answer('plan-not-kept', 'A plan they stopped keeping to', 'further', facts(further, false))] : []),
        answer('no-word', 'No payment, and no word', 'further', facts(further, false)),
      ],
    }
    return {
      procedures: [
        procedure('a-payment-does-not-come', 'When a payment does not come', 'So nobody is surprised, and nobody has to be ashamed to ask.', 'Something that is owed has not come by the day it is due', 'It is paid, or there is a plan to', [
          step('look', 'The treasurer', 'sees how late it is', ['when-a-payment-is-late']),
          step('write', 'The treasurer', `writes to them, and to nobody else: what is owed${plan ? ', and that they can ask to pay it over time' : ''}`),
          step('settle', 'The treasurer', 'writes down what was agreed, and when it is paid'),
        ]),
      ],
      policies: [policy],
    }
  },
})

const CHANGING_A_HOME: Starter = asked({
  id: 'changing-a-home',
  stage: 'running',
  title: 'Changing a home',
  description: 'What somebody needs before work starts on their own home: who agrees, who does the work, and what the neighbors hear.',
  topic: 'spaces',
  chapter: 'Homes',
  questions: [
    { id: 'which', kind: 'text', label: 'For which work do they have to ask?', value: 'anything that can be seen from outside, or that touches a wall, a pipe or a wire' },
    { id: 'approves', kind: 'text', who: true, label: 'Who agrees to it?', value: 'the executive committee' },
    { id: 'takes', kind: 'several', label: 'What does it take?', options: options({ licensed: 'Whoever does the work is licensed for it', insured: 'Whoever does the work is insured', permit: 'The permits it needs are there', neighbors: 'The neighbors were told' }), value: ['licensed', 'insured', 'permit', 'neighbors'] },
    { id: 'notice', kind: 'number', more: true, label: 'How long beforehand are the neighbors told?', unit: 'days', min: 1, max: 60, value: 7 },
    { id: 'answer', kind: 'number', more: true, label: 'How soon do they have an answer?', unit: 'days', min: 1, max: 90, value: 30 },
  ],
  fill(answers) {
    const which = phrase(answers.text('which'))
    const approves = phrase(answers.text('approves'))
    const takes = answers.several('takes')
    const notice = answers.number('notice')
    return {
      procedures: [
        procedure('asking-to-change-a-home', 'Asking to change a home', 'So the building is still sound afterwards, and nobody is surprised by the noise.', `Somebody would like to do some work: ${which}`, 'The work is done, and looks as it was said to', [
          step('ask', 'Whoever lives there', 'writes down what they would like to do, who will do it, and when'),
          step('answer', capitalize(approves), `answers within ${days(answers.number('answer'))}; a no says what would make it a yes`),
          step('start', 'Whoever lives there', 'starts once everything is in place', ['starting-work-on-a-home', 'Wait until what is missing is there.']),
        ]),
      ],
      policies: [
        permission(
          { id: 'starting-work-on-a-home', title: 'Starting work on a home', topic: 'spaces', purpose: 'What one does to their home, the others live with.', notes: `This is for ${which}. Stopping something that cannot wait, such as a burst pipe, is not work on a home: it is stopped at once, and what it takes to repair is asked about.`, subject: 'Work on a home', action: 'start' },
          [
            must('agreed', ['home-work-agreed', `${approves} agreed to it in writing`, 'nobody has agreed to it in writing'], 'It is agreed to first, in writing.', ['told-a-neighbor', 'Only mentioned to a neighbor']),
            ...(takes.includes('licensed') ? [must('licensed', ['worker-licensed', 'whoever does it is licensed for it', 'whoever does it is not licensed for it'], 'Whoever does the work is licensed for it.', ['a-handy-cousin', 'A cousin who is good with wires'])] : []),
            ...(takes.includes('insured') ? [must('insured', ['worker-insured', 'whoever does it is insured', 'whoever does it is not insured'], 'Whoever does the work is insured.', ['no-insurance', 'No insurance to show'])] : []),
            ...(takes.includes('permit') ? [must('permits', ['permits-in-hand', 'every permit it needs is there', 'a permit is missing'], 'The permits are there first.', ['permit-on-its-way', 'The permit is still on its way'])] : []),
            ...(takes.includes('neighbors') ? [enoughOf('neighbors', duration('days-neighbors-told', 'the notice the neighbors had', 'days'), notice, `The neighbors are told at least ${days(notice)} beforehand.`, ['told-too-late', 'The neighbors heard a day too late'])] : []),
          ],
          { id: 'a-new-kitchen', title: 'A new kitchen, with everything in place' }
        ),
      ],
    }
  },
})

const RENTING_OUT: Starter = asked({
  id: 'renting-out-a-home',
  stage: 'running',
  title: 'Renting out a home',
  description: 'Whether somebody can rent their home to somebody else, for how long at least, and what the others are told.',
  topic: 'spaces',
  chapter: 'Homes',
  questions: [
    { id: 'least', kind: 'number', label: 'What is the shortest it can be rented for?', unit: 'months', note: 'This is what keeps out rentals by the night.', min: 1, max: 24, value: 6 },
    { id: 'lived', kind: 'number', label: 'How long do they have to have lived there first?', unit: 'months', note: 'With 0, not at all.', min: 0, max: 60, value: 12 },
    { id: 'most', kind: 'number', more: true, label: 'At most how many homes can be rented out at once?', unit: 'homes', note: 'With 0, any number.', min: 0, max: 1000, value: 0 },
    { id: 'told', kind: 'text', who: true, more: true, label: 'Who is told who is moving in?', value: 'the secretary' },
  ],
  fill(answers) {
    const [least, lived, most] = [answers.number('least'), answers.number('lived'), answers.number('most')]
    const told = phrase(answers.text('told'))
    return {
      procedures: [
        procedure('renting-it-out', 'Renting out a home', 'So whoever moves in knows the rules, and everyone knows who to call.', 'Somebody would like to rent out their home', 'Somebody new lives there, and has read the rules', [
          step('tell', 'Whoever owns it', `tells ${told} for how long, and who is moving in`),
          step('check', capitalize(told), 'sees whether it can be rented out', ['renting-it-out-is-fine', 'Say what would have to change.']),
          step('welcome', capitalize(told), 'welcomes whoever moves in, and gives them the rules everyone goes by'),
        ]),
      ],
      policies: [
        permission(
          { id: 'renting-it-out-is-fine', title: 'Renting out a home', topic: 'spaces', purpose: 'Homes are for living in, and the people next door are people one can come to know.', notes: 'Whoever owns the home still answers for it. Nobody is turned away for who they are: the law on fair housing goes for everyone who rents.', subject: 'A home', action: 'be rented out' },
          [
            enoughOf('long-enough', duration('months-rented-for', 'the time it is rented for', 'months'), least, `It is rented for at least ${months(least)}.`, ['for-a-weekend', 'A month too short']),
            ...(lived > 0 ? [enoughOf('lived-there', duration('months-lived-there', 'the time they have lived there', 'months'), lived, `Whoever owns it lives there for ${months(lived)} first.`, ['just-bought', 'Bought to rent out'])] : []),
            ...(most > 0 ? [noMoreThan('not-too-many', count('homes-rented-out', 'the number of homes that will be rented out'), most, `No more than ${most} homes are rented out at once.`, ['one-too-many', 'One more than that'])] : []),
            must('told', ['told-who-moves-in', `${told} was told who is moving in`, 'nobody was told who is moving in'], `They tell ${told} who is moving in.`, ['a-stranger-with-keys', 'Nobody knows who has the keys']),
          ],
          { id: 'a-year-abroad', title: 'Away for a year, and renting to a friend' }
        ),
      ],
    }
  },
})

const PARKING: Starter = asked({
  id: 'parking',
  stage: 'running',
  title: 'Parking',
  description: 'Who may park where, for how long, and what happens before anything is towed.',
  topic: 'spaces',
  chapter: 'The Space',
  questions: [
    { id: 'whose', kind: 'choice', label: 'Whose are the spaces?', options: options({ anybody: 'Whoever comes first', own: 'Each is somebody’s own' }), value: 'anybody' },
    { id: 'longest', kind: 'number', label: 'How long can a car stay without moving?', unit: 'days', note: 'With 0, as long as it likes.', min: 0, max: 90, value: 14 },
    { id: 'warning', kind: 'number', more: true, label: 'How long after a note on the window can one be towed?', unit: 'days', min: 1, max: 30, value: 3 },
  ],
  fill(answers) {
    const own = answers.choice('whose') === 'own'
    const [longest, warning] = [answers.number('longest'), answers.number('warning')]
    return {
      procedures: [
        procedure('a-car-where-it-should-not-be', 'A car where it should not be', 'So nobody comes back to an empty space without having been told.', 'A car is parked where it should not be', 'The space is free again', [
          step('see', 'Whoever sees it', 'looks whether it can be there', ['parking-here', 'Try to find whose it is.']),
          step('note', 'Whoever looks after the space', 'leaves a note on it: what is wrong, by when it has to be moved, and who to call'),
          step('tow', 'Whoever looks after the space', `has it towed only once ${days(warning)} have passed since the note, or at once if it blocks a way out or a fire hydrant`),
        ]),
      ],
      policies: [
        permission(
          { id: 'parking-here', title: 'Parking here', topic: 'spaces', purpose: 'There is room for everyone who needs it, and always a way out.', subject: 'A car', action: 'be parked here' },
          [
            must('way-out', ['leaves-the-way-clear', 'it leaves every way in and out clear', 'it blocks a way in or out'], 'Every way in and out stays clear, for a fire engine above all.', ['across-the-gate', 'Across the gate']),
            ...(own ? [must('theirs', ['the-space-is-theirs', 'the space is theirs, or its holder said that they could', 'the space is somebody else’s'], 'It is in a space of theirs, or one they were lent.', ['in-a-neighbors', 'In a neighbor’s space'])] : []),
            ...(longest > 0 ? [noMoreThan('not-forgotten', duration('days-without-moving', 'the time since it last moved', 'days'), longest, `It moves at least every ${days(longest)}.`, ['flat-tires', 'Standing there a day too long'])] : []),
          ],
          { id: 'here-for-the-day', title: 'Parked well, and there for the day' }
        ),
      ],
    }
  },
})

export const HOME_STARTERS: readonly Starter[] = [PAYING_LATE, CHANGING_A_HOME, RENTING_OUT, PARKING]
