import { expect, test } from 'vitest'
import { setTagAttributes } from './setTagAttributes.js'

test("changes whole attributes only, never a name inside another attribute's value", () => {
  const html = '<div aria-label="Choose a class to enroll" class="landing-page" id="root" q:container="paused"><p class="note">Hi</p></div>'
  const before = { 'aria-label': 'Choose a class to enroll', class: 'landing-page', id: 'root' }
  const after = { 'aria-label': 'Choose a class to enroll', id: 'main', 'data-added': 'added' }
  expect(setTagAttributes(html, before, after)).toBe(
    '<div id="main" data-added="added" aria-label="Choose a class to enroll" q:container="paused"><p class="note">Hi</p></div>',
  )
})
