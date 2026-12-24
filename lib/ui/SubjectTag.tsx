import { Tag, type TagProps } from '@fairgarden/design/feedback/tag'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { subjectOf, type Subject } from '@fairgarden/procedure/lib/handbook/about'
import type { Topic } from '@fairgarden/procedure/lib/handbook/model'

const SUBJECT: Readonly<Record<Subject, React.ReactNode>> = {
  running: <Locale.SubjectRunning />,
  money: <Locale.SubjectMoney />,
  people: <Locale.SubjectPeople />,
  programs: <Locale.SubjectPrograms />,
  places: <Locale.SubjectPlaces />,
  records: <Locale.SubjectRecords />,
}

/** The icon for a subject, where the design system has one that says it: none stands in for money, or for a place to look after. */
const ICONS: Partial<Record<Subject, TagProps['icon']>> = { people: 'person', programs: 'event', records: 'folder' }

/** What a rule is about, in a word or two: one of the six subjects that the examples are listed under. */
export function SubjectTag({ topic }: { topic: Topic }) {
  const subject = subjectOf(topic)
  return <Tag icon={ICONS[subject]}>{SUBJECT[subject]}</Tag>
}
