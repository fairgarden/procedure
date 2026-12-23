import { REPLACEABLE } from '../handbook/checklist.ts'
import { committeesFor } from '../handbook/committees.ts'
import { YOUR_COMMITTEES } from '../handbook/limits.ts'
import { isMilestone } from '../handbook/milestones.ts'
import { Id, idFrom, type Ask, type Handbook } from '../handbook/model.ts'
import { optional, rearrange, row, rows, text, type Fields, type Intent } from './fields.ts'

/** The form for what an organization asks of the groups that follow it. */

/** An example, as the form has it: `starter:tools`, `procedure:lending`, `policy:borrowing`. */
const exampleIn = (handbook: Handbook, value: string): Pick<Ask, 'starter' | 'procedure' | 'policy'> => {
  const [kind, id = ''] = value.split(':')
  if (kind === 'starter' && Id.safeParse(id).success) return { starter: id }
  if (kind === 'procedure' && Object.hasOwn(handbook.procedures, id)) return { procedure: id }
  if (kind === 'policy' && Object.hasOwn(handbook.policies, id)) return { policy: id }
  return {}
}

/** The committees it suggests, in the order they were typed; with what each handles, which the form has no field for, as it was. */
const suggestedIn = (typed: readonly Fields[], before: Ask['committees'] = []): Ask['committees'] =>
  typed.flatMap((committee, index) => {
    const name = text(committee.name)
    return name ? [{ name, purpose: optional(committee.purpose), ...(committee.seat === 'executive' ? { seated: true as const } : {}), handles: (before.find((was) => was.name === name) ?? before[index])?.handles }] : []
  })

/** Changes `handbook`: the checklist of the groups that follow it. */
export const readLocal = (handbook: Handbook, fields: Fields, { verb, path }: Intent): void => {
  const before = handbook.checklist?.local ?? []
  let local: Ask[] = rows(fields.local).flatMap((ask) => {
    const was = before.find(({ id }) => id === text(ask.id))
    if (!was) return []
    const example = exampleIn(handbook, text(ask.example))
    // Where the form does not ask, as for one in place of everybody's, it is as it was.
    const milestone = ask.milestone === undefined ? was.milestone : text(ask.milestone)
    return [
      {
        id: text(ask.id),
        title: text(ask.title),
        asks: optional(ask.asks),
        place: ask.place === 'bylaws' ? 'bylaws' : 'pnp',
        ...(isMilestone(milestone) ? { milestone } : {}),
        ...example,
        // The form has no field for these: they are for the questions of that template, and of no other.
        ...(was.answers && was.starter === example.starter ? { answers: was.answers } : {}),
        ...(text(ask.id) === YOUR_COMMITTEES ? { committees: suggestedIn(rows(ask.committees), was.committees) } : {}),
      } satisfies Ask,
    ]
  })
  if (path[0] === 'local' && path.length > 1) local = rearrange(local, verb, Number(path[1]))
  const { local: title, instead } = row(fields.wanted)
  // Under a name of its own: one that everybody's list has already is only taken by whoever means to stand in for it.
  if (verb === 'add' && path[0] === 'local' && text(title)) local.push({ id: idFrom(text(title), [...local.map(({ id }) => id), ...REPLACEABLE.map(({ id }) => id)], 'item'), title: text(title), place: 'pnp' })
  const everybodys = verb === 'add' && path[0] === 'instead' ? REPLACEABLE.find(({ id }) => id === text(instead)) : undefined
  if (everybodys && !local.some(({ id }) => id === everybodys.id)) {
    const { id, title, place } = everybodys
    local.push({ id, title, place, ...(id === YOUR_COMMITTEES ? { committees: committeesFor({ ...handbook, committees: {} }).map(({ name, purpose, handles }) => ({ name, purpose, handles })) } : {}) })
  }
  const { local: _was, ...rest } = handbook.checklist ?? {}
  const checklist = { ...rest, ...(local.length > 0 ? { local } : {}) }
  if (Object.keys(checklist).length > 0) handbook.checklist = checklist
  else delete handbook.checklist
}
