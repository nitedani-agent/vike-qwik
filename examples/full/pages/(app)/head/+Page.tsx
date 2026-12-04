import { component$ } from '@qwik.dev/core'
import { Config } from 'vike-qwik/Config'
import { Head } from 'vike-qwik/Head'
import { useConfig } from 'vike-qwik/useConfig'

export default component$(() => {
  useConfig()({ title: 'Set by useConfig()' })
  return (
    <>
      <Config description="Set by <Config>" rootAttributes={{ 'data-page': 'head' }} />
      <Head>
        <meta name="robots" content="noindex" />
      </Head>
      <h1>Head settings</h1>
    </>
  )
})
