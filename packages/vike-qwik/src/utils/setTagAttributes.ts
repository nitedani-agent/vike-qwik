export { setTagAttributes }

import { getTagAttributesString } from './getTagAttributesString.js'

// Sets in the HTML's first tag each attribute that `after` sets differently from `before`, and removes the ones it lacks
function setTagAttributes(html: string, before: Record<string, string>, after: Record<string, string>): string {
  const [tag, tagName, attributes] = /^<(\w+)((?:[^>"']|"[^"]*"|'[^']*')*)>/.exec(html)!
  const changedNames = new Set<string>()
  const changed: Record<string, string> = {}
  for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[name] === after[name]) continue
    changedNames.add(name)
    if (name in after) changed[name] = after[name]!
  }
  // Qwik escapes the quotes of an attribute's value: matching each attribute whole, a name inside a value never matches
  const kept = attributes!.replace(/ ([^\s=/>]+)(?:="[^"]*")?/g, (attribute, name: string) => (changedNames.has(name) ? '' : attribute))
  return `<${tagName}${getTagAttributesString(changed)}${kept}>${html.slice(tag.length)}`
}
