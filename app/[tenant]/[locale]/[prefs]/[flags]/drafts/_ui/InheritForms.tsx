'use client'

import { useState } from 'react'
import { FileList, FileListItem, FileUpload } from '@fairgarden/design/forms/file-upload'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { RadioField, TextField } from '@fairgarden/procedure/lib/ui/fields'

/** Another organization's documents, as the file it gives, and what it is to this one. */
export function BringIn({ action }: { action: EditorAction }) {
  const [file, setFile] = useState<File>()
  return (
    <EditorForm action={action}>
      <FileUpload
        name="file"
        accept="application/json,.json"
        label={<LocaleDrafts.InheritFileLabel />}
        description={<LocaleDrafts.InheritFileNote />}
        browseLabel={<LocaleDrafts.InheritFileBrowse />}
        dropLabel={<LocaleDrafts.InheritFileDrop />}
        onFiles={([picked]) => setFile(picked)}
      />
      {file ? (
        <FileList>
          <FileListItem name={file.name} size={file.size} />
        </FileList>
      ) : null}
      <RadioField
        name="kind"
        label={<LocaleDrafts.InheritKind />}
        items={[
          { value: 'previous', label: <LocaleDrafts.InheritPrevious /> },
          { value: 'parent', label: <LocaleDrafts.InheritParent /> },
        ]}
      />
      <SaveButton plain icon="upload">
        <LocaleDrafts.InheritAdd />
      </SaveButton>
    </EditorForm>
  )
}

/** Bylaws on paper, as their words. */
export function Paste({ action }: { action: EditorAction }) {
  return (
    <EditorForm action={action}>
      <TextField name="text" label={<LocaleDrafts.PasteText />} lines={10} />
      <SaveButton>
        <LocaleDrafts.PasteAdd />
      </SaveButton>
    </EditorForm>
  )
}
