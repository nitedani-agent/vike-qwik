import type { PageContext } from 'vike/types'

// Only a URL with ?description= gives the page a description
export default (pageContext: PageContext) => pageContext.urlParsed.search.description
