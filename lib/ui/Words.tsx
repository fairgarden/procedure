import type { ReactNode } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import { ownPoliciesIn, type Handbook, type Id, type Passage } from '@fairgarden/procedure/lib/handbook/model'
import { blocksOfWords, type WordBlock } from '@fairgarden/procedure/lib/handbook/word-blocks'
import { Link } from '@fairgarden/procedure/lib/link'
import styles from './words.module.css'

/**
 * Words as they were adopted: their paragraphs, and their lists with the marks
 * they were given. Where a passage of them has a page of its own, a link to it
 * comes at its end, or beside an item that has more under it; on paper there is none, as the words have none.
 */
export function Words({
  children,
  passages,
  handbook,
  hrefOf,
  anchor,
}: {
  children: string | undefined
  passages?: readonly Passage[]
  handbook?: Pick<Handbook, 'policies'>
  /** Where a policy can be opened; none on paper. */
  hrefOf?: (kind: 'policies', id: Id) => string
  /** What each passage is gone to by, before its id. */
  anchor?: string
}) {
  if (!children) return null
  const shown = {
    idOf: (passage: Passage | undefined) => (passage && anchor ? `${anchor}-${passage.id}` : undefined),
    linkOf: (passage: Passage | undefined) => {
      const policy = passage && [...ownPoliciesIn(passage), ...(passage.readWith ?? [])].find((id) => handbook && Object.hasOwn(handbook.policies, id))
      return policy ? hrefOf?.('policies', policy) : undefined
    },
  }
  return (
    <div className={styles.words}>
      <Blocks blocks={blocksOfWords(children, passages)} {...shown} />
    </div>
  )
}

interface Shown {
  idOf: (passage: Passage | undefined) => string | undefined
  linkOf: (passage: Passage | undefined) => string | undefined
}

/** A line, and the link to the page of the passage that ends with it: the line itself, where it is that passage's title. */
function Line({ text, passage, href }: { text: string; passage?: Passage; href: string | undefined }): ReactNode {
  if (!passage || !href) return text
  if (text.trim() === passage.title) {
    return (
      <Link href={href} className={styles.titleLink}>
        {text}
      </Link>
    )
  }
  return (
    <>
      {text}{' '}
      <Link href={href} className={`${type.typeSmall} ${styles.passageLink}`}>
        {passage.title}
      </Link>
    </>
  )
}

function Blocks({ blocks, idOf, linkOf }: Shown & { blocks: WordBlock<Passage>[] }): ReactNode {
  return blocks.map((block, index) =>
    block.kind === 'text' ? (
      <p key={index} id={idOf(block.passage)}>
        <Line text={block.text} passage={block.ends} href={linkOf(block.ends)} />
      </p>
    ) : (
      <ul key={index} className={block.items.some(({ mark }) => mark) ? styles.marked : undefined}>
        {block.items.map((item, at) => (
          <li key={at} id={idOf(item.passage)}>
            {item.mark ? <span className={styles.mark}>{item.mark} </span> : null}
            <Line text={item.text} passage={item.ends} href={linkOf(item.ends)} />
            {item.inner.length > 0 ? <Blocks blocks={item.inner} idOf={idOf} linkOf={linkOf} /> : null}
          </li>
        ))}
      </ul>
    )
  )
}
