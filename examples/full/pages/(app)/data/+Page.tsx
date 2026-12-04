import { component$ } from '@qwik.dev/core'
import { useData } from 'vike-qwik/useData'
import { usePageContext } from 'vike-qwik/usePageContext'
import type { Data } from './+data'

export default component$(() => {
  const { movies, isLoggedIn } = useData<Data>()
  const pageContext = usePageContext()
  return (
    <>
      <h1>Data</h1>
      <ul>
        {movies.map((movie) => (
          <li key={movie}>{movie}</li>
        ))}
      </ul>
      <p id="source">From {pageContext._moviesSource}</p>
      <p id="user">{isLoggedIn ? `Logged in as ${pageContext.user?.name}` : 'Logged out'}</p>
    </>
  )
})
