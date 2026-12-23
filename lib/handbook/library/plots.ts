import { readNumber } from '../../forms/fields.ts'
import { days, options, permission, phrase } from '../basics/write.ts'
import { idFrom, type StatementPolicy } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { MEMBERS_VOTED } from './facts.ts'
import { all, among, any, atLeast, atMost, choice, count, duration, fails, holds, yesNo } from './helpers.ts'
import { words } from './terms.ts'

/**
 * What a garden writes down about its plots and its space as the seasons go
 * round: what a plot is and when it is planted and cleared, what may be grown
 * and built on it, what everyone shares, and who opens the gate. Each writes
 * the policy a standard names as its usual one: see `standards.ts`.
 */

const statement = (id: string, title: string, topic: StatementPolicy['topic'], purpose: string, text: string, more: Partial<StatementPolicy> = {}): StatementPolicy => ({ id, title, topic, kind: 'statement', purpose, text, ...more })
const yesOrNo = options({ yes: 'Yes', no: 'No' })
const feet = (n: number) => (n === 1 ? 'one foot' : `${n} feet`)

// A plot through the season: what one is, reserving one early, planting it in time, and clearing it at the end.
const PLOT_SEASON: Starter = asked({
  id: 'a-plot-each-season',
  stage: 'growing',
  title: 'A plot each season',
  description: 'What a plot is, when someone still joining can reserve one, and when each must be planted and cleared.',
  topic: 'spaces',
  chapter: 'Plots',
  questions: [
    { id: 'size', kind: 'text', label: 'How big is a plot?', value: '8 feet by 4 feet' },
    { id: 'planted', kind: 'text', label: 'By when is each plot planted?', value: 'June 1' },
    { id: 'cleared', kind: 'text', label: 'By when is each plot cleared?', value: 'the end of the season' },
    {
      id: 'early',
      kind: 'number',
      unit: 'days',
      label: 'How far away does the next workday or meeting have to be before someone still joining may reserve a plot early?',
      min: 1,
      max: 90,
      value: 15,
      more: true,
    },
  ],
  fill(answers) {
    const size = phrase(answers.text('size'))
    const planted = phrase(answers.text('planted'))
    const cleared = phrase(answers.text('cleared'))
    const early = answers.number('early')
    return {
      procedures: [
        {
          id: 'holding-a-plot',
          title: 'Holding a plot for a season',
          purpose: 'Every plot is in use all season, and ready for the next one.',
          trigger: 'Someone is given a plot',
          outcome: 'The plot was planted and cleared in time, or goes to someone else',
          steps: [
            { id: 'reserve', actor: 'Someone still joining', action: 'reserves a plot early, where they may', policies: [{ policy: 'reserving-a-plot-early', otherwise: 'Hold the plot until they have joined.' }] },
            { id: 'plant', actor: 'The member', action: 'plants their plot in time', policies: [{ policy: 'planting-by-the-deadline', otherwise: 'Offer the plot to whoever is next in line.' }] },
            { id: 'clear', actor: 'The member', action: 'clears their plot at the end of the season', policies: [{ policy: 'cleaning-up-by-the-deadline', otherwise: 'Offer the plot to someone else next season.' }] },
          ],
        },
      ],
      policies: [
        statement(
          'the-plots',
          'The plots',
          'spaces',
          'Everyone knows what a plot is, and that the shared ground is everyone’s.',
          'A plot is {plot-size}. A member holds theirs for the season, and is offered it again the next, though they may ask for another. The shared beds and common ground are kept by everyone together, and given to nobody.',
          { terms: [words('plot-size', 'The size of a plot', size)] }
        ),
        permission(
          { id: 'reserving-a-plot-early', title: 'Reserving a plot early', topic: 'spaces', purpose: 'Nobody loses a season waiting for the next workday or meeting.', subject: 'Someone still joining', action: 'reserve a plot and start gardening' },
          [
            {
              requirement: { id: 'nearly-done', condition: all(holds('only-hours-or-meeting-left')), reason: 'All they have left to do is their volunteer hours or a meeting.' },
              facts: [yesNo('only-hours-or-meeting-left', 'all they have left to do is volunteer hours or a meeting', 'they have more than that left to do')],
              met: { 'only-hours-or-meeting-left': true },
              no: [{ id: 'just-asked', title: 'Asked about a plot yesterday', facts: { 'only-hours-or-meeting-left': false } }],
            },
            {
              requirement: { id: 'far-off', condition: all(atLeast('days-to-next-chance', early)), reason: `The next workday or meeting is ${days(early)} away or more.` },
              facts: [duration('days-to-next-chance', 'the time until the next workday or meeting', 'days')],
              met: { 'days-to-next-chance': early },
              no: [{ id: 'soon', title: 'A workday this weekend', facts: { 'days-to-next-chance': early - 1 } }],
            },
            {
              requirement: { id: 'agreed', condition: all(holds('executive-agreed')), reason: 'The executive agrees.' },
              facts: [yesNo('executive-agreed', 'the executive agreed', 'the executive has not agreed')],
              met: { 'executive-agreed': true },
              no: [{ id: 'unasked', title: 'Nobody on the executive asked', facts: { 'executive-agreed': false } }],
            },
          ],
          { id: 'spring', title: 'Three weeks to the next workday, in April' }
        ),
        permission(
          { id: 'planting-by-the-deadline', title: 'Planting by the deadline', topic: 'spaces', purpose: 'No plot sits empty while someone waits for one.', subject: 'A member', action: 'keep their plot this season' },
          [
            {
              requirement: { id: 'planted', condition: all(holds('planted')), reason: `It is planted, or its planting started, by ${planted}, or within two weeks of joining for someone who joins later.` },
              facts: [yesNo('planted', 'it was planted, or its planting started, in time', 'nothing was planted in time')],
              met: { planted: true },
              no: [{ id: 'bare', title: 'Still bare in July', facts: { planted: false } }],
            },
          ],
          { id: 'seedlings', title: 'Seedlings in by the end of May' }
        ),
        permission(
          { id: 'cleaning-up-by-the-deadline', title: 'Cleaning up by the deadline', topic: 'spaces', purpose: 'Every plot is ready for the next season, whoever has it.', subject: 'A member', action: 'keep their plot next season' },
          [
            {
              requirement: { id: 'cleared', condition: all(holds('cleaned-up')), reason: `It was cleared by ${cleared}.` },
              facts: [yesNo('cleaned-up', 'they cleared it in time', 'they left it as it was')],
              met: { 'cleaned-up': true },
              no: [{ id: 'left', title: 'Dead vines left standing', facts: { 'cleaned-up': false } }],
            },
          ],
          { id: 'cleared', title: 'Stakes pulled and beds mulched' }
        ),
      ],
    }
  },
})

// Growing and building: only your own plot, what may be planted and built, growing organically, and changes to the whole garden.
const GROWING: Starter = asked({
  id: 'growing-on-a-plot',
  stage: 'growing',
  title: 'Growing and building',
  description: 'Tending only your own plot, what may be planted, how tall a structure may be, growing organically, and who approves a change to the whole garden.',
  topic: 'spaces',
  chapter: 'Plots',
  questions: [
    { id: 'approves', kind: 'text', who: true, label: 'Who approves a structure, or a change to the garden’s design?', value: 'the members' },
    { id: 'organic', kind: 'choice', label: 'Is the garden organic: no herbicides, chemical fertilizers or pesticides?', options: yesOrNo, value: 'yes' },
    { id: 'structure', kind: 'number', unit: 'feet', label: 'How tall may a trellis or other structure on a plot be?', min: 1, max: 20, value: 5, more: true },
    { id: 'plant', kind: 'number', unit: 'feet', label: 'How tall may a plant in a plot grow?', note: 'With 0, there is no limit for every plant.', min: 0, max: 20, value: 5, more: true },
    {
      id: 'limits',
      kind: 'rows',
      label: 'Is there a limit for some plants of their own?',
      note: 'Say what, and where, as “Sunflowers in individual plots”. The limit above is then for everything else.',
      columns: [
        { id: 'plant', label: 'Plant, and where' },
        { id: 'feet', label: 'Tallest, in feet' },
      ],
      value: [],
      most: 10,
      more: true,
    },
    { id: 'invasive', kind: 'choice', label: 'Where are invasive plants, as mint, shrubs or trees, kept out?', options: options({ everywhere: 'Everywhere', raised: 'Raised beds only' }), value: 'everywhere', more: true },
    { id: 'annuals', kind: 'choice', label: 'May only annual flowers and vegetables be planted?', options: yesOrNo, value: 'no', more: true },
  ],
  fill(answers) {
    const approves = phrase(answers.text('approves'))
    const organic = answers.choice('organic') === 'yes'
    const structure = answers.number('structure')
    const plant = answers.number('plant')
    // Each plant with a limit of its own: by what it is and where, and how tall.
    const taken = ['something-else']
    const limits = answers.rows('limits').flatMap((row) => {
      const label = row.plant?.trim()
      // As somebody types it: "6", "6 ft" or "6 feet".
      const tallest = readNumber(row.feet ?? '') ?? 0
      if (!label || tallest <= 0 || tallest > 100) return []
      // Short enough that the rules named for it, "height-" and "too-tall-" before it, are never cut short into one another.
      const id = idFrom(label.slice(0, 40), taken, 'plant')
      taken.push(id)
      return [{ id, label: phrase(label).replace(/^./, (first) => first.toLowerCase()), tallest }]
    })
    const raisedOnly = answers.choice('invasive') === 'raised'
    const annuals = answers.choice('annuals') === 'yes'
    const kind = choice('plant-kind', 'what it is, and where', { ...Object.fromEntries(limits.map(({ id, label }) => [id, label])), 'something-else': 'anything else' })
    const height = duration('plant-height', 'its height once it is grown', 'feet')
    const approval = yesNo('structure-approved', `${approves} approved it`, 'nobody approved it')
    return {
      procedures: [
        {
          id: 'tending-a-plot',
          title: 'Tending a plot',
          purpose: 'Every plot is grown as the members agreed, and the garden changes only as they say.',
          trigger: 'A member works on their plot, or wants to change the garden',
          outcome: 'What is grown and built keeps to the rules',
          steps: [
            { id: 'own', actor: 'The member', action: 'tends their own plot, or another with its holder’s leave', policies: [{ policy: 'tending-only-your-own', otherwise: 'Ask the plot’s holder first.' }] },
            { id: 'plant', actor: 'The member', action: 'plants only what may be planted', policies: [{ policy: 'what-may-be-planted', otherwise: 'Take it out, or ask first.' }] },
            ...(organic ? [{ id: 'organic', actor: 'The member', action: 'grows without chemicals', policies: [{ policy: 'growing-organically', otherwise: 'Stop at once, and clear away what is left.' }] }] : []),
            { id: 'build', actor: 'The member', action: 'asks before building anything on their plot', policies: [{ policy: 'building-on-a-plot', otherwise: 'Take it down, or ask first.' }] },
            { id: 'design', actor: 'Whoever proposes it', action: 'brings a change to the whole garden for approval', policies: [{ policy: 'changing-the-design', otherwise: 'Wait until it is approved.' }] },
          ],
        },
      ],
      policies: [
        permission(
          { id: 'tending-only-your-own', title: 'Tending only your own', topic: 'spaces', purpose: 'What someone grows is theirs to tend and to harvest.', subject: 'A member', action: 'harvest or tend a plot' },
          [
            {
              requirement: { id: 'own', condition: any(holds('own-resource'), holds('owner-permission')), reason: 'Only their own plot, or another whose holder gave them leave.' },
              facts: [yesNo('own-resource', 'it is their own', 'it is someone else’s'), yesNo('owner-permission', 'its holder gave them leave', 'its holder did not')],
              met: { 'own-resource': true, 'owner-permission': false },
              no: [{ id: 'neighbors', title: 'Picking a neighbor’s tomatoes', facts: { 'own-resource': false } }],
              yes: [{ id: 'asked', title: 'Watering a neighbor’s plot while they are away, asked to', facts: { 'own-resource': false, 'owner-permission': true } }],
            },
          ],
          { id: 'weeding', title: 'Weeding their own plot' }
        ),
        permission(
          { id: 'what-may-be-planted', title: 'What may be planted', topic: 'spaces', purpose: 'One plot does not crowd or shade the next, and the shared beds stay as everyone agreed.', subject: 'Something planted', verb: 'is', action: 'allowed' },
          [
            raisedOnly
              ? {
                  requirement: { id: 'not-invasive', condition: all(fails('invasive')), unless: all(fails('in-raised-bed')), reason: 'Nothing invasive, as mint, shrubs or trees, in a raised bed.' },
                  facts: [yesNo('invasive', 'it is invasive, as mint, a shrub or a tree', 'it stays where it is planted'), yesNo('in-raised-bed', 'it is in a raised bed', 'it is somewhere else')],
                  met: { invasive: false, 'in-raised-bed': true },
                  no: [{ id: 'mint', title: 'Mint in a raised bed', facts: { invasive: true } }],
                  yes: [{ id: 'potted-mint', title: 'Mint in a pot by the shed', facts: { invasive: true, 'in-raised-bed': false } }],
                }
              : {
                  requirement: { id: 'not-invasive', condition: all(fails('invasive')), reason: 'Nothing invasive, as mint, shrubs or trees.' },
                  facts: [yesNo('invasive', 'it is invasive, as mint, a shrub or a tree', 'it stays where it is planted')],
                  met: { invasive: false },
                  no: [{ id: 'mint', title: 'Mint in a raised bed', facts: { invasive: true } }],
                },
            // The limit for every plant, and where some have one of their own, for everything else.
            ...(plant > 0
              ? [
                  {
                    requirement: {
                      id: 'height',
                      condition: all(atMost('plant-height', plant)),
                      ...(limits.length > 0 ? { unless: all(among('plant-kind', ...limits.map(({ id }) => id))) } : {}),
                      reason: limits.length > 0 ? `Nothing else in a plot grows taller than ${feet(plant)}.` : `Nothing in a plot grows taller than ${feet(plant)}.`,
                    },
                    facts: limits.length > 0 ? [height, kind] : [height],
                    met: { 'plant-height': plant, ...(limits.length > 0 ? { 'plant-kind': 'something-else' } : {}) },
                    no: [{ id: 'tall', title: 'Corn taller than the fence', facts: { 'plant-height': plant + 1 } }],
                  },
                ]
              : []),
            ...limits.map(({ id, label, tallest }) => ({
              requirement: { id: `height-${id}`, condition: all(atMost('plant-height', tallest)), unless: all({ fact: 'plant-kind', among: [id], not: true }), reason: `No ${label} taller than ${feet(tallest)}.` },
              facts: [height, kind],
              met: { 'plant-kind': 'something-else', 'plant-height': plant > 0 ? plant : tallest },
              no: [{ id: `too-tall-${id}`, title: `${label.replace(/^./, (first) => first.toUpperCase())}, a foot taller than they may be`, facts: { 'plant-kind': id, 'plant-height': tallest + 1 } }],
            })),
            ...(annuals
              ? [
                  {
                    requirement: { id: 'annuals', condition: all(holds('annual')), reason: 'Only annual flowers and vegetables.' },
                    facts: [yesNo('annual', 'it is an annual flower or vegetable', 'it is a perennial, a shrub or a tree')],
                    met: { annual: true },
                    no: [{ id: 'rosebush', title: 'A rosebush in a plot', facts: { annual: false } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'shared-beds', condition: all(fails('changes-shared-beds')), reason: `Nobody adds to or takes from a shared bed without the approval of ${approves}.` },
              facts: [yesNo('changes-shared-beds', 'it adds to or takes from a shared bed, unapproved', 'it is in their own plot, or approved')],
              met: { 'changes-shared-beds': false },
              no: [{ id: 'shared', title: 'Bulbs in the shared bed, unasked', facts: { 'changes-shared-beds': true } }],
            },
          ],
          { id: 'beans', title: 'Bush beans in their own plot' }
        ),
        ...(organic
          ? [
              permission(
                { id: 'growing-organically', title: 'Growing organically', topic: 'spaces', purpose: 'Everyone eats what grows here, and the soil is shared.', subject: 'A member', verb: 'is', action: 'gardening as they should' },
                [
                  {
                    requirement: { id: 'organic', condition: all(fails('chemicals-used')), reason: 'Organically: no herbicides, chemical fertilizers or pesticides.' },
                    facts: [yesNo('chemicals-used', 'they use herbicides, chemical fertilizers or pesticides', 'they use none')],
                    met: { 'chemicals-used': false },
                    no: [{ id: 'spray', title: 'Weedkiller on the path', facts: { 'chemicals-used': true } }],
                  },
                ],
                { id: 'compost', title: 'Compost and nothing else' }
              ),
            ]
          : []),
        permission(
          { id: 'building-on-a-plot', title: 'Building on a plot', topic: 'spaces', purpose: 'What is built is safe, and shades nobody else’s plot.', subject: 'A structure on a plot', action: 'be built' },
          [
            {
              requirement: { id: 'approved', condition: all(holds('structure-approved')), reason: `Only with the approval of ${approves}.` },
              facts: [approval],
              met: { 'structure-approved': true },
              no: [{ id: 'unasked', title: 'A trellis put up unasked', facts: { 'structure-approved': false } }],
            },
            {
              requirement: { id: 'height', condition: all(atMost('structure-height', structure)), reason: `No taller than ${feet(structure)}.` },
              facts: [duration('structure-height', 'its height', 'feet')],
              met: { 'structure-height': structure },
              no: [{ id: 'tall', title: 'A trellis taller than the fence', facts: { 'structure-height': structure + 1 } }],
            },
          ],
          { id: 'trellis', title: 'A low trellis for the peas, approved' }
        ),
        permission(
          { id: 'changing-the-design', title: 'Changing the design', topic: 'spaces', purpose: 'The garden is everyone’s, so changing it is too.', subject: 'A design plan, or a structure for the whole garden', action: 'go ahead' },
          [
            {
              requirement: { id: 'approved', condition: all(holds('design-approved')), reason: `Only with the approval of ${approves}.` },
              facts: [yesNo('design-approved', `${approves} approved it`, 'nobody approved it')],
              met: { 'design-approved': true },
              no: [{ id: 'unasked', title: 'A new path laid unasked', facts: { 'design-approved': false } }],
            },
          ],
          { id: 'benches', title: 'New benches by the gate, approved' }
        ),
      ],
    }
  },
})

/** A list's rows as choices, each named once, and the label in the words. */
const choicesFrom = (rows: readonly Readonly<Record<string, string>>[], column: string, fallback: string) => {
  const taken: string[] = []
  return rows.flatMap((row) => {
    const label = row[column]?.trim()
    if (!label) return []
    const id = idFrom(label, taken, fallback)
    taken.push(id)
    return [{ id, label: phrase(label) }]
  })
}

// What everyone shares: supplies, room to store things, the compost, produce, and the water and trash.
const SHARED: Starter = asked({
  id: 'what-the-garden-shares',
  stage: 'running',
  title: 'What the garden shares',
  description: 'Which supplies anyone may use, leaving your own things, the compost, giving away produce, and the water and trash.',
  topic: 'spaces',
  chapter: 'The space',
  questions: [
    {
      id: 'shared',
      kind: 'rows',
      label: 'What may any member use without asking?',
      columns: [{ id: 'supply', label: 'Supply' }],
      value: [{ supply: 'Tools' }, { supply: 'Soil' }],
      most: 8,
    },
    { id: 'items', kind: 'number', label: 'How many items of produce from a shared bed may a member give away without a vote?', min: 0, max: 50, value: 5 },
    { id: 'compostable', kind: 'text', label: 'What goes to the compost, not the trash?', value: 'sticks, weeds and leaves', more: true },
  ],
  fill(answers) {
    const shared = choicesFrom(answers.rows('shared'), 'supply', 'supply')
    const items = answers.number('items')
    const compostable = phrase(answers.text('compostable'))
    const supplies = shared.length > 0
    return {
      procedures: [
        {
          id: 'using-what-the-garden-shares',
          title: 'Using what the garden shares',
          purpose: 'What everyone shares is there for everyone, every time.',
          trigger: 'A member wants something of the garden’s',
          outcome: 'They used it as the members agreed, or asked first',
          steps: [
            { id: 'supplies', actor: 'The member', action: 'uses the shared supplies', policies: [{ policy: 'using-shared-supplies', otherwise: 'Ask for written permission first.' }] },
            { id: 'storage', actor: 'The member', action: 'leaves their own things only where they may', policies: [{ policy: 'storing-personal-items', otherwise: 'Take it home.' }] },
            { id: 'compost', actor: 'The member', action: 'uses the compost', policies: [{ policy: 'using-the-compost', otherwise: 'Learn how first.' }] },
            { id: 'produce', actor: 'Whoever harvests a shared bed', action: 'gives produce away', policies: [{ policy: 'giving-away-produce', otherwise: 'Keep it for the garden, or bring it to the members.' }] },
          ],
        },
      ],
      policies: [
        permission(
          { id: 'using-shared-supplies', title: 'Using shared supplies', topic: 'spaces', purpose: 'What the garden buys goes where the members mean it to.', subject: 'A supply of the garden’s', action: 'be used by a member' },
          [
            supplies
              ? {
                  requirement: {
                    id: 'shared',
                    condition: any(among('supply', ...shared.map(({ id }) => id)), holds('written-permission')),
                    reason: `Anyone may use ${shared.length === 1 ? shared[0].label : `${shared.slice(0, -1).map(({ label }) => label).join(', ')} and ${shared.at(-1)!.label}`}; anything else needs written permission first.`,
                  },
                  facts: [choice('supply', 'what they use', { ...Object.fromEntries(shared.map(({ id, label }) => [id, label])), 'anything-else': 'anything else' }), yesNo('written-permission', 'they have written permission', 'they did not ask')],
                  met: { supply: shared[0].id, 'written-permission': false },
                  no: [{ id: 'unasked', title: 'Something else, taken unasked', facts: { supply: 'anything-else' } }],
                  yes: [{ id: 'asked', title: 'Something else, with written permission', facts: { supply: 'anything-else', 'written-permission': true } }],
                }
              : {
                  requirement: { id: 'asked', condition: all(holds('written-permission')), reason: 'Every supply needs written permission first.' },
                  facts: [yesNo('written-permission', 'they have written permission', 'they did not ask')],
                  met: { 'written-permission': true },
                  no: [{ id: 'unasked', title: 'Taken unasked', facts: { 'written-permission': false } }],
                },
          ],
          { id: 'everyday', title: 'An everyday job' }
        ),
        permission(
          { id: 'storing-personal-items', title: 'Storing personal items', topic: 'spaces', purpose: 'The shed and the beds do not fill up with what nobody else can use.', subject: 'A member', action: 'leave something of their own in the garden' },
          [
            {
              requirement: { id: 'asked', condition: all(holds('storage-allowed')), reason: 'Only with permission first.' },
              facts: [yesNo('storage-allowed', 'they were given permission', 'they did not ask')],
              met: { 'storage-allowed': true },
              no: [{ id: 'chair', title: 'A folding chair left in the shed', facts: { 'storage-allowed': false } }],
            },
          ],
          { id: 'boots', title: 'Boots by the shed, with leave' }
        ),
        permission(
          { id: 'using-the-compost', title: 'Using the compost', topic: 'spaces', purpose: 'The compost works, and does not draw pests.', subject: 'A member', action: 'use the compost' },
          [
            {
              requirement: { id: 'trained', condition: all(holds('compost-trained')), reason: 'Only once shown how, keeping to the posted guidelines.' },
              facts: [yesNo('compost-trained', 'they were shown how to compost here', 'nobody has shown them')],
              met: { 'compost-trained': true },
              no: [{ id: 'new', title: 'A new member with a bag of scraps', facts: { 'compost-trained': false } }],
            },
          ],
          { id: 'trained', title: 'Turning the pile, after training' }
        ),
        permission(
          { id: 'giving-away-produce', title: 'Giving away produce', topic: 'spaces', purpose: 'What the shared beds grow is the garden’s, and given as the members agree.', subject: 'Produce from a shared bed', action: 'be given away' },
          [
            items > 0
              ? {
                  requirement: { id: 'small', condition: any(atMost('produce-items', items), holds('members-voted')), reason: `No more than ${items === 1 ? 'one item' : `${items} items`}, unless the members vote for a giveaway.` },
                  facts: [count('produce-items', 'the number of items given away'), MEMBERS_VOTED],
                  met: { 'produce-items': items, 'members-voted': false },
                  no: [{ id: 'crate', title: 'A whole crate, with no vote', facts: { 'produce-items': items + 1 } }],
                  yes: [{ id: 'giveaway', title: 'A giveaway the members voted for', facts: { 'produce-items': items + 1, 'members-voted': true } }],
                }
              : {
                  requirement: { id: 'voted', condition: all(holds('members-voted')), reason: 'Only as a giveaway the members voted for.' },
                  facts: [MEMBERS_VOTED],
                  met: { 'members-voted': true },
                  no: [{ id: 'unvoted', title: 'Tomatoes handed out, with no vote', facts: { 'members-voted': false } }],
                },
            {
              requirement: { id: 'not-reserved', condition: all(fails('reserved')), reason: 'Nothing set aside for an event or a program.' },
              facts: [yesNo('reserved', 'it was set aside for an event or a program', 'nothing set it aside')],
              met: { reserved: false },
              no: [{ id: 'reserved', title: 'Herbs grown for the cooking class', facts: { reserved: true } }],
            },
            {
              requirement: { id: 'grown-here', condition: all(holds('grown-here')), reason: 'Only what grew here: no groceries or packaged food.' },
              facts: [yesNo('grown-here', 'it grew in the garden', 'it came from elsewhere')],
              met: { 'grown-here': true },
              no: [{ id: 'groceries', title: 'Bread from the corner store', facts: { 'grown-here': false } }],
            },
          ],
          { id: 'neighbor', title: 'A few ripe tomatoes for a neighbor' }
        ),
        statement(
          'water-and-litter',
          'Water and litter',
          'spaces',
          'No water is wasted or left standing, and the garden draws no pests.',
          'The hose is wound and the water turned off when nobody is using it, and checked before anyone leaves; watering cans are stored upside down, so no water stands for mosquitoes. Litter goes in closed bags, against pests. What goes to the compost, not the trash: {compostable}.',
          { terms: [words('compostable', 'What goes to the compost', compostable)] }
        ),
      ],
    }
  },
})

// The space through the year: its seasons, the winter, keeping the gate open, whoever opens, and guests.
const SEASONS: Starter = asked({
  id: 'seasons-and-opening',
  stage: 'running',
  title: 'The seasons and opening up',
  description: 'When the seasons run, gardening in the winter, keeping the gate open, what whoever opens does, and guests.',
  topic: 'spaces',
  chapter: 'The space',
  questions: [
    { id: 'summer', kind: 'text', label: 'When is the gardening season?', value: 'April through November' },
    { id: 'winter', kind: 'text', label: 'When is the winter season?', value: 'December through March' },
    { id: 'winter-fee', kind: 'text', label: 'What does gardening in the winter cost?', value: 'the winter renewal fee' },
    { id: 'sign-in', kind: 'text', label: 'Where does whoever opens sign in?', value: 'the log at the gate', more: true },
    { id: 'minutes', kind: 'number', unit: 'minutes', label: 'After how long working in daylight does a member keep the gate open?', min: 0, max: 240, value: 30, more: true },
  ],
  fill(answers) {
    const minutes = answers.number('minutes')
    return {
      procedures: [
        {
          id: 'opening-the-garden',
          title: 'Opening the garden',
          purpose: 'Whoever comes finds the garden open and looked after.',
          trigger: 'A member opens the garden',
          outcome: 'The garden was open, looked after, and locked again',
          steps: [
            { id: 'sign-in', actor: 'Whoever opens', action: 'signs in, and opens the gate', policies: [] },
            { id: 'gate', actor: 'Whoever is working', action: 'keeps the gate open while they work in daylight', policies: [{ policy: 'keeping-the-gate-open', otherwise: 'Open the gate.' }] },
            { id: 'guests', actor: 'Whoever opens', action: 'welcomes guests who come with a member', policies: [{ policy: 'bringing-a-guest', otherwise: 'Ask them to come back with a member, or in the open hours.' }] },
            { id: 'sign-out', actor: 'Whoever opens', action: 'signs out, and locks up', policies: [] },
          ],
        },
      ],
      policies: [
        statement('the-seasons', 'The seasons', 'spaces', 'Everyone knows when the garden is growing, and when it rests.', 'The gardening season runs {summer}. A winter season runs {winter}, for early planting.', {
          terms: [words('summer', 'The gardening season', phrase(answers.text('summer'))), words('winter', 'The winter season', phrase(answers.text('winter')))],
        }),
        statement(
          'out-of-season',
          'Out of season',
          'spaces',
          'The winter is for those who kept up their part all season.',
          'Gardening in the winter season costs {winter-fee}, and is open to members who met every requirement of the season before.',
          { terms: [words('winter-fee', 'What gardening in the winter costs', phrase(answers.text('winter-fee')))] }
        ),
        permission(
          { id: 'keeping-the-gate-open', title: 'Keeping the gate open', topic: 'spaces', purpose: 'Neighbors see the garden is open, and whoever works alone after dark is safe.', subject: 'A member working in the garden', action: 'keep the gate closed' },
          [
            {
              requirement: { id: 'short-or-dark', condition: any(atMost('minutes-working', minutes), fails('daylight')), reason: `Working longer than ${minutes === 1 ? 'a minute' : `${minutes} minutes`} in daylight, a member keeps the gate open; after dark, they may close it.` },
              facts: [duration('minutes-working', 'the time they are working', 'minutes'), yesNo('daylight', 'it is daylight', 'it is dark')],
              met: { 'minutes-working': minutes, daylight: true },
              no: [{ id: 'afternoon', title: 'An afternoon’s weeding, the gate shut', facts: { 'minutes-working': minutes + 60 } }],
              yes: [{ id: 'dark', title: 'Working after sunset, the gate shut', facts: { 'minutes-working': minutes + 60, daylight: false } }],
            },
          ],
          { id: 'quick', title: 'Watering on the way past' }
        ),
        statement(
          'whoever-opens',
          'Whoever opens',
          'spaces',
          'Whoever opens the garden knows what is theirs to look after.',
          'Whoever opens the garden looks after its property and everyone in it, and takes care stepping into any conflict. They sign in at {sign-in}, greet visitors, and sign out when they leave. In bad weather, or when something comes up, they tell the members they cannot open.',
          { terms: [words('sign-in', 'Where whoever opens signs in', phrase(answers.text('sign-in')))] }
        ),
        permission(
          { id: 'bringing-a-guest', title: 'Bringing a guest', topic: 'spaces', purpose: 'Everyone in the garden has a member who answers for them.', subject: 'A guest', action: 'come into the garden' },
          [
            {
              requirement: { id: 'with-a-member', condition: all(holds('accompanied-by-member')), reason: 'Only with a member, who answers for them; guests keep every rule.' },
              facts: [yesNo('accompanied-by-member', 'a member is with them', 'nobody is with them')],
              met: { 'accompanied-by-member': true },
              no: [{ id: 'alone', title: 'A friend who came early, alone', facts: { 'accompanied-by-member': false } }],
            },
          ],
          { id: 'friend', title: 'A member’s friend, shown round' }
        ),
      ],
    }
  },
})

export const PLOT_GROWING_STARTERS: readonly Starter[] = [PLOT_SEASON, GROWING]
export const PLOT_RUNNING_STARTERS: readonly Starter[] = [SHARED, SEASONS]
