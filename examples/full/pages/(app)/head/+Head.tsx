import type { PageContext } from 'vike/types'

export default function Head(pageContext: PageContext) {
  return (
    <>
      <link rel="canonical" href={`https://example.com${pageContext.urlPathname}`} />
      <script>{'window.__headScript = "</script>"'}</script>
    </>
  )
}
