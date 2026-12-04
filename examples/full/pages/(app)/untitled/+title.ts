import type { PageContext } from 'vike/types'

// Only a URL with ?title= gives the page a title
export default (pageContext: PageContext) => pageContext.urlParsed.search.title
