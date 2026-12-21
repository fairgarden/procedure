'use client'

import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, IntentButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { TextField } from '@fairgarden/procedure/lib/ui/fields'

/**
 * One more thing a rule takes, or one more case, in a line each: how most
 * rules grow, once something happens that nobody had thought of. The whole
 * editor is for anything else.
 */
export function AlsoForm({ kind, action, seen }: { kind: 'permission' | 'choice'; action: EditorAction; seen: string }) {
  const [so, told, when, then] = [useText(LocaleDrafts.AlsoSoExample), useText(LocaleDrafts.AlsoToldExample), useText(LocaleDrafts.AlsoWhenExample), useText(LocaleDrafts.AlsoThenExample)]
  return (
    <EditorForm action={action} seen={seen} enter="also">
      {kind === 'permission' ? (
        <>
          <TextField name="so" label={<LocaleDrafts.AlsoSo />} example={so} />
          <TextField name="told" label={<LocaleDrafts.AlsoTold />} example={told} optional />
        </>
      ) : (
        <>
          <TextField name="so" label={<LocaleDrafts.AlsoWhen />} example={when} />
          <TextField name="told" label={<LocaleDrafts.AlsoThen />} example={then} />
        </>
      )}
      <div>
        <IntentButton intent="also" size="md">
          <LocaleDrafts.AlsoAdd />
        </IntentButton>
      </div>
    </EditorForm>
  )
}
