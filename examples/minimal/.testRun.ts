export { testRun }
import { autoRetry, expect, getServerUrl, page, run, test } from '@brillout/test-e2e'

function testRun(cmd: `pnpm run ${'dev' | 'preview'}`) {
  run(cmd, {
    serverIsReadyMessage: (log) => log.includes('Local:') || log.includes('ready in'),
    // The preview command builds before it serves
    additionalTimeout: cmd === 'pnpm run dev' ? 0 : 60000,
    tolerateError: ({ logText }) =>
      // Vike's report that a hook took longer than its warning threshold, which depends on the machine's speed
      logText.includes("is slow: it's taking more than"),
  })

  test('an app with no vite.config resumes: the counter counts', async () => {
    await page.goto(getServerUrl() + '/')
    expect(await page.textContent('h1')).to.equal('Hello from Vike and Qwik')
    expect(await page.getAttribute('#root', 'q:container')).to.equal('paused')
    await autoRetry(async () => {
      await page.click('#counter')
      expect(await page.textContent('#counter')).to.not.equal('Counter 0')
    })
    expect(await page.getAttribute('#root', 'q:container')).to.equal('resumed')
  })
}
