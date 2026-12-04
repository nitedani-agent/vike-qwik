import { component$, useContext } from '@qwik.dev/core'
import { LayoutCount } from '../../../components/layoutCount'
import './about.css'

export default component$(() => {
  const layoutCount = useContext(LayoutCount)
  return (
    <>
      <h1 class="about-title">About</h1>
      <p id="shared">The layout counter, read by the page: {layoutCount.value}</p>
    </>
  )
})
