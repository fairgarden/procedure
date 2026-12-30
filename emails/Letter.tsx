import { Button } from '@fairgarden/design/email/button'
import { List } from '@fairgarden/design/email/list'
import { Quote, QuoteText } from '@fairgarden/design/email/quote'
import { Section } from '@fairgarden/design/email/section'
import { Stack } from '@fairgarden/design/email/stack'
import { Text } from '@fairgarden/design/email/text'
import { ProcedureEmail, type ProcedureEmailProps } from './ProcedureEmail'

export interface LetterProps extends ProcedureEmailProps {
  heading: string
  paragraphs: readonly string[]
  /** What somebody wrote, as they wrote it. */
  quote?: string | null
  /** What it is about by name, under a line that says what they are, and with how many more there are. */
  names?: { title: string; all: readonly string[]; more?: string }
  link: { url: string; label: string }
  /** What becomes of an answer to it. */
  note: string
}

/** Something about the documents, in a few words, that leads to the page with the rest of it. */
export function Letter({ heading, paragraphs, quote, names, link, note, ...frame }: LetterProps) {
  return (
    <ProcedureEmail {...frame} title={heading}>
      <Section density="compact" gap={6}>
        <Text type="h2" as="h1">
          {heading}
        </Text>
        <Stack gap={4}>
          {paragraphs.map((paragraph, place) => (
            <Text key={place}>{paragraph}</Text>
          ))}
        </Stack>
        {quote ? (
          <Quote kind="block">
            <QuoteText>
              <span dir="auto">{quote}</span>
            </QuoteText>
          </Quote>
        ) : null}
        {names && names.all.length > 0 ? (
          <Stack gap={2}>
            <Text>{names.title}</Text>
            <List>
              {[
                ...names.all.map((name, place) => (
                  <span key={place} dir="auto">
                    {name}
                  </span>
                )),
                ...(names.more ? [names.more] : []),
              ]}
            </List>
          </Stack>
        ) : null}
        <Button variant="solid" size="lg" href={link.url}>
          {link.label}
        </Button>
        <Text type="small" muted>
          {note}
        </Text>
      </Section>
    </ProcedureEmail>
  )
}
