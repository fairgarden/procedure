'use client'

import { useContext } from 'react'
import { AnnotatedText } from '@fairgarden/design/content/annotated-text'
import { LeavingContext } from './moving'

/**
 * On a page that people comment on, and on what stands in for it: keeps the
 * column beside it, where there is room for one, that what they say opens in.
 * Whatever there is to comment on yet, so that the page is as wide from the
 * start as it goes on being. An App Layout goes by there being an Annotated
 * Text, and has no other way to be told, as of design 0.1.0-alpha.10
 * (fairgarden/design#44): this is one with nothing in it.
 */
export const PanelColumn = () => <AnnotatedText panelArea={!useContext(LeavingContext)} />
