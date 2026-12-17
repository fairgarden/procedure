import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Listed } from '@fairgarden/procedure/lib/checklist-page'
import { isOpen } from '@fairgarden/procedure/lib/handbook/checklist'
import { Folded } from './Folds'
import { Item, Items } from './Items'
import styles from './checklist.module.css'
import { Progress } from './Progress'

/** More than this left to do, and the rest are folded away: a long list is what stops people starting on it. */
const IN_VIEW = 8

/**
 * The checklist: what a parent asks first, then what the bylaws settle beside
 * the procedures. `full` has all of it, and what each asks; without, what is
 * left to do leads, and what is done is folded away under it.
 */
export async function Checklist({ listed, full = false }: { listed: readonly Listed[]; full?: boolean }) {
  const parents = [...new Map(listed.flatMap(({ item: { from } }) => (from ? [[from.id, from.name] as const] : [])))]
  const parts = [
    ...(await Promise.all(
      parents.map(async ([id, name]) => ({ id, label: await Locale.ChecklistAsked.text({ name }), things: listed.filter(({ item }) => item.from?.id === id) }))
    )),
    { id: 'bylaws', label: await Locale.ChecklistBylaws.text(), things: listed.filter(({ item }) => !item.from && item.place === 'bylaws') },
    { id: 'pnp', label: await Locale.ChecklistProcedures.text(), things: listed.filter(({ item }) => !item.from && item.place === 'pnp') },
  ]
  const items = (things: readonly Listed[]) => (
    <Items>
      {things.map(({ item, standing, href, draft }) => (
        <Item key={item.id} href={href} title={item.title} standing={standing} meta={draft ? <Locale.CheckInDraft title={draft} /> : undefined}>
          {full ? item.asks : undefined}
        </Item>
      ))}
    </Items>
  )
  return (
    <div className={full ? styles.full : styles.columns}>
      {parts.map(({ id, label, things }) => {
        const left = things.filter(({ standing }) => isOpen(standing))
        const done = things.filter(({ standing }) => !isOpen(standing))
        // One more is no longer than the line that would fold it away.
        const most = left.length <= IN_VIEW + 1 ? left.length : IN_VIEW
        return (
          <div key={id} className={styles.part}>
            {/* What a group does without is not left to do. */}
            <Progress
              label={label}
              settled={things.filter(({ standing }) => standing === 'settled').length}
              total={things.filter(({ standing }) => standing !== 'unneeded').length}
            />
            {full ? (
              items(things)
            ) : (
              <>
                {left.length > 0 ? items(left.slice(0, most)) : null}
                {left.length > most ? <Folded title={<Locale.ChecklistMore count={left.length - most} />}>{items(left.slice(most))}</Folded> : null}
                {done.length > 0 ? <Folded title={<Locale.ChecklistDone count={done.length} />}>{items(done)}</Folded> : null}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
