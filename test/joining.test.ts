import { describe, expect, it } from 'vitest'
import { addCommittee, readStructure } from '../lib/forms/outline.ts'
import { proceduresText } from '../lib/handbook/document.ts'
import { folderOf, handbookFromFolder } from '../lib/handbook/folder.ts'
import { Committee, emptyHandbook, type Handbook, type Id } from '../lib/handbook/model.ts'
import { textOf } from '../lib/handbook/text.ts'

/** How somebody comes to be on a committee: asked of each, and said nowhere until somebody has said it. */

const garden = (): { handbook: Handbook; id: Id } => {
  const handbook = emptyHandbook('Maple Street Garden')
  return { handbook, id: addCommittee(handbook, 'Tool Committee').id }
}

/** The page of positions and committees, saved as the form sends it. */
const saved = (handbook: Handbook, id: Id, fields: Record<string, string>): Committee => {
  readStructure(handbook, { positions: Object.values(handbook.positions), committees: [{ id, name: handbook.committees[id].name, ...fields }] } as never, { verb: 'save', path: [] })
  return handbook.committees[id]
}

describe('how somebody joins a committee', () => {
  it('is in nothing that is written of one that does not say', () => {
    const { handbook, id } = garden()
    const before = [...folderOf(handbook)]
    expect(before.map(([, text]) => text).join('\n')).not.toMatch(/joining/i)
    expect(textOf(handbook, `committees/${id}.json`)).not.toMatch(/\bjoin/i)
    // Nor once the page is saved with nothing chosen.
    expect(saved(handbook, id, { joining: '' })).not.toHaveProperty('joining', expect.anything())
    expect([...folderOf(handbook)]).toEqual(before)
  })

  it('is kept as it was chosen, in words and in what the apps go by', () => {
    const { handbook, id } = garden()
    for (const [joining, words] of [
      ['open', 'Anybody who may be on it can join by themselves.'],
      ['head', 'Whoever wants to join asks its head.'],
      ['vote', 'It votes on who joins.'],
    ] as const) {
      expect(saved(handbook, id, { joining })).toMatchObject({ joining })
      const folder = folderOf(handbook)
      expect(folder.get(`committees/${id}/page.md`)).toContain(`## Joining it\n\n${words}`)
      expect([...folder].find(([file]) => file.endsWith('.committee.rego'))?.[1]).toContain('joining := record.joining')
      expect(handbookFromFolder(folder).committees[id].joining).toBe(joining)
      expect(textOf(handbook, `committees/${id}.json`)).toContain(words)
      expect(proceduresText(handbook)).toContain(words)
    }
    // A form that does not ask leaves it be, and one that takes it back does.
    expect(saved(handbook, id, {}).joining).toBe('vote')
    expect(saved(handbook, id, { joining: 'whenever' }).joining).toBeUndefined()
  })
})
