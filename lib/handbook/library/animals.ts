import { capitalize, days, options, permission, phrase } from '../basics/write.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { all, count, duration, holds, yesNo } from './helpers.ts'
import { enoughOf, must, mustNot, noMoreThan, procedure, step } from './rule.ts'

/**
 * What a group that looks after animals decides again and again: who can take
 * one home, for good or for a while, and what is done for one that is not
 * going to get better.
 */

const ADOPTING: Starter = asked({
  id: 'adopting-out-an-animal',
  stage: 'running',
  title: 'Finding an animal a home',
  description: 'What is seen to before an animal goes home with somebody, and what happens if it does not work out.',
  topic: 'programs',
  chapter: 'Animals',
  questions: [
    { id: 'age', kind: 'number', label: 'How old does whoever takes it home have to be?', unit: 'years', min: 16, max: 30, value: 21 },
    { id: 'takes', kind: 'several', label: 'What else does it take?', options: options({ met: 'They met the animal, and so did everyone at home', allowed: 'Their home allows animals', references: 'Somebody was asked about them, such as a vet', vet: 'The animal has seen a vet, with its shots', fixed: 'The animal cannot have young, or will be seen to once it is old enough' }), value: ['met', 'allowed', 'vet', 'fixed'] },
    { id: 'back', kind: 'choice', more: true, label: 'Does an animal always come back to the group if it does not work out?', options: options({ yes: ['Yes, whenever that is', 'It is never sold, or given to somebody else.'], no: 'No' }), value: 'yes' },
    { id: 'decides', kind: 'text', who: true, more: true, label: 'Who says yes?', value: 'whoever knows the animal best' },
  ],
  fill(answers) {
    const age = answers.number('age')
    const takes = answers.several('takes')
    const decides = phrase(answers.text('decides'))
    const back = answers.choice('back') === 'yes'
    return {
      procedures: [
        procedure('an-animal-goes-home', 'An animal goes home with somebody', 'So it goes home once, and stays.', 'Somebody would like to give an animal a home', 'It is home, or somebody else is looked for', [
          step('meet', 'Whoever would like it', 'comes to meet it, more than once if they can'),
          step('decide', capitalize(decides), 'sees whether it is a good home for this animal', ['taking-an-animal-home', 'Say kindly what stands in the way, and which other animal might suit them.']),
          step('sign', 'Whoever would like it', `signs that they will look after it${back ? ', and that it comes back to the group if they ever cannot' : ''}`),
          step('call', 'Somebody from the group', 'calls after a week, and again after a month, to ask how it is going'),
        ]),
      ],
      policies: [
        permission(
          { id: 'taking-an-animal-home', title: 'Taking an animal home', topic: 'programs', purpose: 'It has been let down once already.', ...(back ? { notes: 'It comes back to the group if it does not work out, whenever that is, and nobody is blamed for it.' } : {}), subject: 'Somebody', action: 'take an animal home for good' },
          [
            enoughOf('old-enough', duration('adopters-age', 'their age', 'years'), age, `Whoever takes it home is at least ${age}.`, ['too-young', 'A year too young']),
            ...(takes.includes('met') ? [must('met', ['everyone-met-the-animal', 'they met it, and so did everyone at home', 'somebody at home has not met it'], 'Everyone who will live with it has met it.', ['a-surprise', 'A surprise for the family'])] : []),
            ...(takes.includes('allowed') ? [must('allowed', ['home-allows-animals', 'their home allows animals', 'their home does not allow animals'], 'Their home allows animals.', ['against-the-lease', 'Against their lease'])] : []),
            ...(takes.includes('references') ? [must('references', ['somebody-asked-about-them', 'somebody who knows them was asked about them', 'nobody was asked about them'], 'Somebody who knows them is asked first.', ['nobody-asked', 'Nobody to ask about them yet'])] : []),
            ...(takes.includes('vet') ? [must('vet', ['seen-by-a-vet', 'a vet has seen it, and it has its shots', 'a vet has not seen it yet'], 'A vet sees it first, and it has its shots.', ['not-seen-yet', 'Came in yesterday'])] : []),
            ...(takes.includes('fixed') ? [must('fixed', ['cannot-have-young', 'it cannot have young, or there is a day to see to that', 'it could have young'], 'It cannot have young, or there is a day to see to that.', ['could-have-young', 'No day set for it'])] : []),
          ],
          { id: 'a-good-home', title: 'A good home, and everyone has met it' }
        ),
      ],
    }
  },
})

const FOSTERING: Starter = asked({
  id: 'fostering-an-animal',
  stage: 'running',
  title: 'Looking after an animal for a while',
  description: 'Who can have one of the group’s animals at home until it has a home of its own, how many at once, and who pays for it.',
  topic: 'programs',
  chapter: 'Animals',
  questions: [
    { id: 'most', kind: 'number', label: 'How many can somebody have at once?', unit: 'animals', note: 'A mother and her young count as one.', min: 1, max: 20, value: 2 },
    { id: 'visit', kind: 'choice', label: 'Does somebody from the group see their home first?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
    { id: 'apart', kind: 'number', more: true, label: 'How long is a new animal kept apart from their own?', unit: 'days', min: 0, max: 30, value: 14 },
    { id: 'pays', kind: 'text', more: true, label: 'What does the group pay for?', value: 'food, and any vet it agreed to first' },
  ],
  fill(answers) {
    const [most, apart] = [answers.number('most'), answers.number('apart')]
    return {
      procedures: [
        procedure('an-animal-stays-with-somebody', 'An animal stays with somebody', 'So there is room for the next one, and it learns what a home is like.', 'An animal needs somewhere to stay', 'It has a home of its own, or is back with the group', [
          step('ask', 'Whoever looks after the animals', 'asks who has room', ['looking-after-one-at-home', 'Ask somebody else, or see to what is missing.']),
          step('bring', 'Whoever looks after the animals', `brings it, with what it needs, and who to call at any hour${apart > 0 ? `; it stays apart from their own animals for ${days(apart)}` : ''}`),
          step('hear', 'Whoever it stays with', 'says how it is getting on, so the right home can be found for it'),
        ]),
      ],
      policies: [
        permission(
          { id: 'looking-after-one-at-home', title: 'Looking after an animal at home', topic: 'programs', purpose: 'It is safe where it stays, and nobody has taken on more than they can do.', notes: `The group pays for ${phrase(answers.text('pays'))}. The animal is still the group’s.`, subject: 'Somebody', action: 'look after one of the group’s animals at home' },
          [
            noMoreThan('not-too-many', count('animals-with-them', 'the number of the group’s animals that will be with them'), most, `Nobody has more than ${most} at once.`, ['one-more', 'One more than that']),
            ...(answers.choice('visit') === 'yes' ? [must('seen', ['home-was-seen', 'somebody from the group has seen their home', 'nobody from the group has seen their home'], 'Somebody from the group sees their home first.', ['never-seen', 'Nobody has been there yet'])] : []),
            must('own-animals-well', ['own-animals-have-shots', 'any animals of their own have their shots', 'an animal of their own does not have its shots'], 'Animals of their own have their shots.', ['no-shots', 'Their own cat has not had its shots']),
          ],
          { id: 'room-for-one', title: 'Room for one more, and it was all looked at' }
        ),
      ],
    }
  },
})

const LETTING_GO: Starter = asked({
  id: 'ending-an-animals-suffering',
  stage: 'running',
  title: 'Ending an animal’s suffering',
  description: 'The hardest one: when it is the kindest thing left to do, and that nobody has to decide it alone.',
  topic: 'programs',
  chapter: 'Animals',
  questions: [
    { id: 'people', kind: 'number', label: 'How many people agree to it, with the vet?', unit: 'people', min: 1, max: 5, value: 2 },
    { id: 'room', kind: 'choice', label: 'Is it ever done for want of room, or of money?', options: options({ never: 'Never', other: ['The policy does not say', 'If the group does, it had better say so openly.'] }), value: 'never' },
  ],
  fill(answers) {
    const people = answers.number('people')
    return {
      procedures: [
        procedure('when-it-will-not-get-better', 'When an animal will not get better', 'So it is done for the animal’s sake, and nobody carries it alone.', 'A vet says that an animal will not get better, or that it is a danger nobody can help', 'It is at peace, or there is something else to try', [
          step('ask', 'Whoever looks after the animals', 'asks the vet what else could be done, and what it would be like for the animal'),
          step('decide', 'Those who decide', 'talk it over', ['when-it-is-the-kindest-thing', 'Keep it comfortable, and try what there is to try.']),
          step('stay', 'Somebody the animal knows', 'stays with it'),
          step('tell', 'Whoever looks after the animals', 'tells everyone who cared for it, that day, and writes down why'),
        ]),
      ],
      policies: [
        permission(
          { id: 'when-it-is-the-kindest-thing', title: 'When it is the kindest thing', topic: 'programs', purpose: 'Nobody has to wonder afterwards whether it was right.', notes: 'Where a vet decided it alone, because it could not wait, the others are told the same day.', subject: 'An animal’s life', action: 'be ended' },
          [
            must('a-vet-says-so', ['vet-says-no-recovery', 'a vet has said that it is suffering and will not get better, or is a danger nobody can help', 'a vet has not said that'], 'A vet has said that it will not get better, or is a danger nobody can help.', ['nobody-asked-a-vet', 'It looks bad, and no vet has seen it']),
            enoughOf('agreed', count('people-who-agreed', 'the number of people who have agreed to it'), people, `${people === 1 ? 'Somebody who decides such things agrees' : `At least ${people} people who decide such things agree`} to it.`, ['not-enough-of-them', 'One of them is not sure'], { unless: all(holds('vet-says-it-cannot-wait')), also: [yesNo('vet-says-it-cannot-wait', 'a vet has said that it cannot wait', 'it can wait')], met: { 'vet-says-it-cannot-wait': false }, yes: [{ id: 'hit-by-a-car', title: 'Hit by a car, and a vet says that it cannot wait', facts: { 'people-who-agreed': 0, 'vet-says-it-cannot-wait': true } }] }),
            ...(answers.choice('room') === 'never' ? [mustNot('not-for-room', ['for-room-or-money', 'it is for want of room or money', 'it is not for want of room or money'], 'It is never done for want of room or money.', ['no-room-left', 'No room left'])] : []),
          ],
          { id: 'an-old-dog', title: 'An old dog in pain, and everyone agrees' }
        ),
      ],
    }
  },
})

export const ANIMAL_STARTERS: readonly Starter[] = [ADOPTING, FOSTERING, LETTING_GO]
