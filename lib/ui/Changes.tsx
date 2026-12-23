import type { ReactNode } from 'react'
import { TextDiff } from '@fairgarden/design/content/text-diff'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { changesBetween } from '@fairgarden/procedure/lib/handbook/changes'
import type { ChangeKind } from '@fairgarden/procedure/lib/handbook/files'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { sidesOf, wholeOf } from '@fairgarden/procedure/lib/handbook/text'
import { Note, Section } from './Page'
import styles from './changes.module.css'

const FILES: Record<string, ReactNode> = {
  'organization.json': <Locale.TheOrganization />,
  'bylaws/title.json': <Locale.TheBylawsTitle />,
  'bylaws/articles.json': <Locale.TheArticles />,
  'bylaws/changes.json': <Locale.TheBylawsChanges />,
  'checklist.json': <Locale.TheChecklist />,
  'inconsistencies.json': <Locale.TheInconsistencies />,
  'pnp/chapters.json': <Locale.TheChapters />,
  'pnp/changes.json': <Locale.ThePnpChanges />,
}

/** What came of it: new, changed or removed. */
export const CHANGES: Record<ChangeKind, ReactNode> = {
  added: <Locale.ChangeAdded />,
  changed: <Locale.ChangeChanged />,
  removed: <Locale.ChangeRemoved />,
}

const titleOf = (path: string, sides: readonly Handbook[]): string => {
  const id = path.slice(path.indexOf('/') + 1).replace(/\.json$/, '')
  for (const { policies, procedures, committees, positions, affiliations, affiliates, origins } of sides) {
    const title = path.startsWith('affiliations/') ? affiliations[id]?.name : path.startsWith('affiliates/') ? affiliates[id]?.name : path.startsWith('policies/') ? policies[id]?.title : path.startsWith('procedures/') ? procedures[id]?.title : path.startsWith('positions/') ? positions[id]?.title : path.startsWith('origins/') ? origins[id]?.name : committees[id]?.name
    if (title) return title
  }
  return id
}

/** What a file is called, by the first of the documents that has it. */
export const changedTitle = (path: string, sides: readonly Handbook[]): ReactNode => FILES[path] ?? titleOf(path, sides)

/** Everything that differs between two sets of documents, in words: a draft beside what is in force, or one version beside the one before. */
export function Changes({
  before,
  after,
  beforeLabel,
  afterLabel,
  nothing,
}: {
  before: Handbook
  after: Handbook
  /** What each side is called: "Version 3". */
  beforeLabel: ReactNode
  afterLabel: ReactNode
  /** Said when there is no difference. */
  nothing: ReactNode
}) {
  const changes = changesBetween(before, after)
  if (changes.length === 0) return <Note>{nothing}</Note>
  return changes.map(({ path, change }) => {
    const whole = wholeOf(before, after, path, change)
    const title = changedTitle(path, [after, before])
    return (
      <Section
        key={path}
        title={
          <>
            {title} <Badge variant="static">{CHANGES[change]}</Badge>
          </>
        }
      >
        {whole ? (
          <Whole text={whole.text} title={typeof title === 'string' ? title : undefined} gone={whole.gone} />
        ) : (
          <TextDiff {...sidesOf(before, after, path)} deletedLabel={<Locale.Deleted />} insertedLabel={<Locale.Inserted />} beforeLabel={beforeLabel} afterLabel={afterLabel} />
        )}
      </Section>
    )
  })
}

/** All of something that is new, or that is gone: as it reads, under the word that says which, or for a group's first words, under none it needs. Its title is over it already. See `wholeOf`. */
function Whole({ text, title, gone }: { text: string; title: string | undefined; gone: boolean }) {
  const paragraphs = text.split('\n\n').filter((paragraph, index) => paragraph.trim() && !(index === 0 && paragraph.trim() === title?.trim()))
  const Mark = gone ? 'del' : 'ins'
  return (
    <Mark className={gone ? `${styles.plain} ${styles.gone}` : styles.plain}>
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </Mark>
  )
}
