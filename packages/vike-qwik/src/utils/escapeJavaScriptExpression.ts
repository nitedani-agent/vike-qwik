/**
 * Escapes JSON output so that an inline `<script>` can embed it as an expression.
 *
 * https://github.com/vikejs/vike/issues/3463
 */
export function escapeJavaScriptExpression(js: string): string {
  return (
    js
      // `</script>` or `<!--` would end the script; in a JSON string, `\u003c` reads as `<`
      .replace(/</g, '\\u003c')
      // A raw U+2028 or U+2029 in a string is a syntax error before ES2019
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029')
  )
}
