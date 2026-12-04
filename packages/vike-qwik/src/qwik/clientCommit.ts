import type { PageContextClient } from 'vike/types'
import type { PageContextInternal } from '../types/PageContextInternal.js'

/** The pageContext of the client navigation whose components are rendering, whose head onRenderClient() applies after */
export const clientCommit: { pageContext: (PageContextClient & PageContextInternal) | null } = { pageContext: null }
