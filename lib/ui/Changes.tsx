import type { ReactNode } from 'react'
import { TextDiff } from '@fairgarden/design/content/text-diff'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { changesBetween } from '@fairgarden/procedure/lib/handbook/changes'
import type { ChangeKind } from '@fairgarden/procedure/lib/handbook/files'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { nameOfFile, sidesOf, wholeOf } from '@fairgarden/procedure/lib/handbook/text'
import { ChangeBadge } from './ChangeBadge'
import { Note, Section } from './Page'
import { wholeTimes } from './whole-times'
import styles from './changes.module.css'

const FILES = {
  'organization.json': Locale.TheOrganization,
  'bylaws/title.json': Locale.TheBylawsTitle,
  'bylaws/articles.json': Locale.TheArticles,
  'bylaws/changes.json': Locale.TheBylawsChanges,
  'checklist.json': Locale.TheChecklist,
  'inconsistencies.json': Locale.TheInconsistencies,
  'pnp/chapters.json': Locale.TheChapters,
  'pnp/changes.json': Locale.ThePnpChanges,
}

const isOneOf = (path: string): path is keyof typeof FILES => Object.hasOwn(FILES, path)

/** The file's own name, for something that neither of the documents gives any other. */
const idOf = (path: string): string => path.slice(path.indexOf('/') + 1).replace(/\.json$/, '')

/** What a file is called, by the first of the documents that has it. */
export const changedTitle = (path: string, sides: readonly Handbook[]): ReactNode => {
  if (!isOneOf(path)) return nameOfFile(path, sides) ?? idOf(path)
  const Named = FILES[path]
  return <Named />
}

/** The same in the middle of a sentence, of a file whose title is known where it has one. */
export const changedInWords = async (path: string, title: string | undefined): Promise<string> => (isOneOf(path) ? FILES[path].text() : (title ?? idOf(path)))

/** One thing that differs, under what it is called and what came of it. */
export function Changed({ title, change, children }: { title: ReactNode; change: ChangeKind; children: ReactNode }) {
  return (
    <Section
      title={
        <>
          {title} <ChangeBadge change={change} />
        </>
      }
    >
      {children}
    </Section>
  )
}

/** The two sides of one thing that differs, in words: a redline, or all of what is on only one of them. That is under the name of its side where it is to be `named`: nothing over it says that it is new, or gone. */
export function Sides({ before, after, path, change, title, beforeLabel, afterLabel, named = false }: { before: Handbook; after: Handbook; path: string; change: ChangeKind; title: ReactNode; beforeLabel: ReactNode; afterLabel: ReactNode; named?: boolean }) {
  const whole = wholeOf(before, after, path, change)
  if (!whole) return <TextDiff {...wholeTimes(sidesOf(before, after, path))} deletedLabel={<Locale.Deleted />} insertedLabel={<Locale.Inserted />} beforeLabel={beforeLabel} afterLabel={afterLabel} />
  return (
    <>
      {named ? <Note>{whole.gone ? beforeLabel : afterLabel}</Note> : null}
      <Whole text={whole.text} title={typeof title === 'string' ? title : undefined} gone={whole.gone} />
    </>
  )
}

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
    const title = changedTitle(path, [after, before])
    return (
      <Changed key={path} title={title} change={change}>
        <Sides before={before} after={after} path={path} change={change} title={title} beforeLabel={beforeLabel} afterLabel={afterLabel} />
      </Changed>
    )
  })
}

/** All of something that is new, or that is gone: as it reads, under the word that says which, or for a group's first words, under none it needs. Its title is over it already. See `wholeOf`. */
function Whole({ text, title, gone }: { text: string; title: string | undefined; gone: boolean }) {
  const paragraphs = text.split('\n\n').filter((paragraph, index) => paragraph.trim() && !(index === 0 && paragraph.trim() === title?.trim()))
  return (
    <Plain gone={gone}>
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{wholeTimes(paragraph)}</p>
      ))}
    </Plain>
  )
}

/** Paragraphs of something that is new, or that is gone, each a `p`: in plain words, since what is over them says which. */
function Plain({ gone, children }: { gone: boolean; children: ReactNode }) {
  const Mark = gone ? 'del' : 'ins'
  return <Mark className={gone ? `${styles.plain} ${styles.gone}` : styles.plain}>{children}</Mark>
}
