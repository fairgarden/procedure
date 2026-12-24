'use client'

import { useState, type ComponentProps, type ReactNode } from 'react'
import { Tree, TreeItem } from '@fairgarden/design/navigation/tree'
import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { Link } from '@fairgarden/procedure/lib/link'
import { useScripted } from '@fairgarden/procedure/lib/ui/scripted'

/** A row of the tree: one that holds others is a folder, and one that goes somewhere is a link. */
export interface Node {
  id: string
  label: ReactNode
  href?: string
  /** At the end of its row: that it is new, or changed. */
  end?: ReactNode
  holds?: Node[]
}

/**
 * The link in a row. The tree moves among its rows with the arrow keys, and
 * takes its links out of the Tab key's way for that; until its JavaScript is
 * there, and where there is none, Tab is the only way to them.
 */
function RowLink({ tabIndex, ...props }: ComponentProps<typeof Link>) {
  const moves = useScripted()
  return <Link {...props} tabIndex={moves ? tabIndex : undefined} />
}

const folders = (nodes: readonly Node[]): string[] => nodes.flatMap(({ id, holds }) => (holds ? [id, ...folders(holds)] : []))

const items = (nodes: readonly Node[]): ReactNode =>
  nodes.map(({ id, label, href, end, holds }) => (
    <TreeItem key={id} id={id} label={label} end={end} render={href ? <RowLink href={href} /> : undefined}>
      {holds && holds.length > 0 ? items(holds) : null}
    </TreeItem>
  ))

/**
 * Everything written so far, as the documents have it. All of it starts out
 * open: what is in a closed folder is not on the page at all, for somebody
 * without JavaScript, for the browser's own search, and on paper.
 */
export function ContentsTree({ nodes }: { nodes: readonly Node[] }) {
  // Those somebody closed, so that one that comes to be is open like the others.
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const all = folders(nodes)
  return (
    <Tree
      label={useText(LocaleDrafts.SoFar)}
      expanded={all.filter((id) => !closed.has(id))}
      onExpandedChange={(open) => setClosed(new Set(all.filter((id) => !open.includes(id))))}
    >
      {items(nodes)}
    </Tree>
  )
}
