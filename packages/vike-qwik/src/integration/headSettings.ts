export { applyHeadSettings, configsClientSide, configsCumulative }

/** The settings the browser applies on client navigation; the others only go into the HTML */
const configsClientSide = ['title', 'lang', 'description'] as const
const configsCumulative = ['Head', 'bodyAttributes', 'htmlAttributes', 'rootAttributes'] as const

type Value = string | null | undefined

// `undefined` keeps the current value; `null` or '' removes it, as the server leaves the tag out
function applyHeadSettings(title: Value, lang: Value, description: Value): void {
  if (title !== undefined) {
    document.title = title || ''
    setMetaTag('property', 'og:title', title)
  }
  if (lang !== undefined) document.documentElement.lang = lang || 'en'
  if (description !== undefined) {
    setMetaTag('name', 'description', description)
    setMetaTag('property', 'og:description', description)
  }
}

// Only the tags the settings render: the same tags of +Head stay
function setMetaTag(attrName: 'name' | 'property', attrValue: string, content: string | null): void {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"][data-vike-qwik]`)
  if (!content) {
    tag?.remove()
    return
  }
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attrName, attrValue)
    tag.setAttribute('data-vike-qwik', '')
    document.head.appendChild(tag)
  }
  tag.content = content
}
