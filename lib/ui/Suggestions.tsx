import type { ReactNode } from 'react'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { actOnSuggestion } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { MoveSuggestion } from '@fairgarden/procedure/lib/handbook/suggestions'
import type { Place } from '@fairgarden/procedure/lib/href'
import { IntentButton } from './EditorForm'
import { Item, Items } from './Items'
import { OneButton } from './OneButton'

/**
 * Sections of the bylaws that would be easier to keep up to date in the P&P,
 * each to move, in `draft` where one is being written or else in a new one,
 * or to keep where it is.
 */
export async function SuggestionList({ suggestions, place, draft = null }: { suggestions: readonly MoveSuggestion[]; place: Place; draft?: string | null }) {
  const items = await Promise.all(
    suggestions.map(async (suggestion) => ({ suggestion, title: await Locale.SuggestionDraftTitle.text({ title: suggestion.title }) }))
  )
  return (
    <Items>
      {items.map(({ suggestion, title }) => (
        <Item
          key={suggestion.key}
          title={<Locale.SuggestionTitle number={suggestion.number.join('.')} title={suggestion.title} />}
          meta={suggestion.amount ? <Locale.SuggestionAmount /> : undefined}
          action={
            <OneButton action={actOnSuggestion.bind(null, place, draft, suggestion.key, title)} intent="move" small beside={<IntentButton intent="aside">{<Locale.SuggestionAside />}</IntentButton>}>
              <Locale.SuggestionMove />
            </OneButton>
          }
        >
          <Locale.SuggestionRules count={suggestion.policies.length} />
        </Item>
      ))}
    </Items>
  )
}

/** Keep every one of them in the bylaws, at once; with any other button `beside` it, in its own row. */
export function KeepAll({ place, draft = null, beside }: { place: Place; draft?: string | null; beside?: ReactNode }) {
  return (
    <OneButton action={actOnSuggestion.bind(null, place, draft, '', '')} intent="all-aside" beside={beside}>
      <Locale.SuggestionsAllAside />
    </OneButton>
  )
}
