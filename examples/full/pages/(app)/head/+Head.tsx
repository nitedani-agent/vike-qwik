import type { PageContext } from 'vike/types'

export default function Head(pageContext: PageContext) {
  return (
    <>
      <link rel="canonical" href={`https://example.com${pageContext.urlPathname}`} />
      <meta property="og:site_name" content={String(pageContext.config.title)} />
      <script>{'window.__headScript = "</script>"'}</script>
    </>
  )
}
