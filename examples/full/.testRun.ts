export { testRun }
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { autoRetry, editFile, editFileRevert, expect, fetchHtml, getServerUrl, page, run, test } from '@brillout/test-e2e'

// The app's session cookie, see +middleware: the page shows the user's name, never the token
const SESSION_TOKEN = 'session-token-7c1e'
// Qwik's encoding of server$() arguments: [['Qwik']]
const GREET_ARGS = '[4,[4,[0,"Qwik"]]]'

function testRun(cmd: `pnpm run ${'dev' | 'preview' | 'preview:static'}`) {
  const isDev = cmd === 'pnpm run dev'
  // Pre-rendered, and served like a static host would
  const isStatic = cmd === 'pnpm run preview:static'

  run(cmd, {
    serverIsReadyMessage: (log) => log.includes('Local:') || log.includes('ready in'),
    // The preview commands build before they serve
    additionalTimeout: isDev ? 0 : 60000,
    tolerateError: ({ logSource, logText }) =>
      // Vike's report that a hook took longer than its warning threshold, which depends on the machine's speed
      logText.includes("is slow: it's taking more than") ||
      // The status codes the tests ask for
      (logSource === 'stderr' && /HTTP response ← \/(server-fn|forbidden|nope)\S* (403|404|405|413|415)/.test(logText)) ||
      // The server$() function the tests make fail: the server logs its error, the browser its 500
      (logSource === 'stderr' && /Counting down from more than 10 takes too long|Counting failed after 1/.test(logText)) ||
      (logSource === 'Browser Error' && logText.includes('the server responded with a status of 500')),
  })

  // First: a server$() call loads every page on the server, and the HMR tests need a page only the browser loaded
  if (isDev) testHmr()
  if (!isStatic) testServerFunctionHttp(isDev)
  testResumability(isDev)
  testHtml(isDev, isStatic)
  testNavigation()
  testNavigateBeforeRouterStarts()
  testRouterStart(isDev)
  testDataIsolation(isStatic)
  testStream(isStatic)
  testRenderModes()
  testClientOnly()
  if (!isStatic) testServerFunctionsInBrowser(isDev)
  if (!isStatic) testRoutingAndErrors()
  if (!isStatic) testCsp()
}

function testServerFunctionHttp(isDev: boolean) {
  const post = (path: string, init: { body?: string; headers?: Record<string, string>; method?: string } = {}) =>
    fetch(getServerUrl() + path, {
      method: init.method ?? 'POST',
      body: init.body,
      headers: { 'content-type': 'application/qwik-json', 'sec-fetch-site': 'same-origin', ...init.headers },
    })

  // The first request the server gets: no page rendered the component declaring the function
  if (!isDev) {
    test('server$(): a POST before any page request calls the function', async () => {
      const { hash } = Object.values<{ displayName: string; hash: string }>(readClientManifest().symbols).find((s) => s.displayName.endsWith('_greet_server'))!
      const res = await post(`/server-fn?qfunc=${hash}`, { body: GREET_ARGS, headers: { 'x-qrl': hash, cookie: `session=${SESSION_TOKEN}` } })
      expect(res.status).to.equal(200)
      expect(res.headers.get('content-type')).to.equal('application/qwik-json')
      expect(res.headers.getSetCookie()).to.deep.equal(['visits=1; Path=/; HttpOnly; SameSite=Lax'])
      const body = await res.text()
      expect(body).to.include('"Hello Qwik, from the server"')
      expect(body).to.include('"Alice"')
    })
  }

  test('server$(): what isn\'t a call of a declared function is refused', async () => {
    const unknown = await post('/server-fn?qfunc=unknown', { body: GREET_ARGS, headers: { 'x-qrl': 'unknown' } })
    expect(unknown.status).to.equal(404)
    const tooLarge = await post('/server-fn?qfunc=unknown', { body: 'x'.repeat(1024 * 1024 + 1), headers: { 'x-qrl': 'unknown' } })
    expect(tooLarge.status).to.equal(413)
    const get = await post('/server-fn?qfunc=unknown', { method: 'GET', headers: { 'x-qrl': 'unknown' } })
    expect(get.status).to.equal(405)
    const form = await post('/server-fn?qfunc=unknown', { body: 'a=b', headers: { 'x-qrl': 'unknown', 'content-type': 'application/x-www-form-urlencoded' } })
    expect(form.status).to.equal(415)
    const crossSite = await post('/server-fn?qfunc=unknown', { body: GREET_ARGS, headers: { 'x-qrl': 'unknown', 'sec-fetch-site': 'cross-site' } })
    expect(crossSite.status).to.equal(403)
  })
}

function testResumability(isDev: boolean) {
  test('the page resumes on its first click: no Qwik core and no Vike router load before', async () => {
    const scripts: Promise<number>[] = []
    const onResponse = (response: { request(): { resourceType(): string }; body(): Promise<Uint8Array> }) => {
      if (response.request().resourceType() === 'script') scripts.push(response.body().then((body) => body.length, () => 0))
    }
    page.on('response', onResponse)
    await page.goto(getServerUrl() + '/')
    await page.waitForLoadState('networkidle')
    const bytesBeforeClick = (await Promise.all(scripts)).reduce((a, b) => a + b, 0)
    const loadedBeforeClick = scripts.length
    expect(await page.getAttribute('#root', 'q:container')).to.equal('paused')
    // The loader, Vike's stub and its page entry: Qwik's core and Vike's router weigh over 150 kB
    if (!isDev) expect(bytesBeforeClick).to.be.below(15_000)
    await autoRetry(async () => {
      await page.click('#counter')
      expect(await page.textContent('#counter')).to.not.equal('Counter 0')
    })
    page.off('response', onResponse)
    expect(await page.getAttribute('#root', 'q:container')).to.equal('resumed')
    // The handler's code loads on the click
    expect(scripts.length).to.be.above(loadedBeforeClick)
  })
}

function testHtml(isDev: boolean, isStatic: boolean) {
  test('the head settings, +Head and the HTML injections', async () => {
    const html = await fetchHtml('/')
    expect(html).to.include('<html data-html="" lang="en">')
    expect(html).to.include('<body data-body="" data-quoted="&quot;><b>&amp;amp;">')
    expect(html).to.include('<div id="root" data-root="" data-vike-qwik-root="" q:container="paused"')
    expect(html).to.include('<title>Vike + Qwik</title><meta property="og:title" content="Vike + Qwik" data-vike-qwik />')
    expect(html).to.include('<meta name="description" content="A demo of Vike with Qwik" data-vike-qwik />')
    expect(html).to.include('<meta name="viewport" content="width=device-width,initial-scale=1">')
    expect(html).to.include('<link rel="icon" href="/favicon.svg" />')
    expect(html).to.include('<meta name="generator" content="vike-qwik">')
    for (const injection of ['headHtmlBegin', 'headHtmlEnd', 'bodyHtmlBegin', 'bodyHtmlEnd']) expect(html).to.include(`<!-- ${injection} -->`)
    expect(html.indexOf('<!-- headHtmlBegin -->')).to.be.below(html.indexOf('<title>'))
    expect(html.indexOf('<!-- headHtmlEnd -->')).to.be.below(html.indexOf('</head>'))

    const head = await fetchHtml('/head')
    // useConfig() and <Config> in components, +Head, <Head>, +image and +viewport
    expect(head).to.include('<title>Set by useConfig()</title>')
    expect(head).to.include('<meta name="description" content="Set by &lt;Config&gt;" data-vike-qwik />')
    expect(head).to.include('<meta property="og:image" content="/og.png"><meta name="twitter:card" content="summary_large_image">')
    expect(head).to.include('<meta name="viewport" content="width=1024">')
    expect(head).to.match(/<link (rel="canonical" href="https:\/\/example\.com\/head"|href="https:\/\/example\.com\/head" rel="canonical")>/)
    expect(head).to.include('<script>window.__headScript = "<\\/script>"</script>')
    // +Head gets the pageContext, and <Config> sets the root's attributes
    expect(head).to.match(/<meta (property="og:site_name" content="Vike \+ Qwik"|content="Vike \+ Qwik" property="og:site_name")>/)
    expect(head).to.include('<div data-page="head" id="root" data-root="" data-vike-qwik-root=""')
    expect(head).to.include('<meta name="robots" content="noindex">')
    expect(head.indexOf('noindex')).to.be.below(head.indexOf('</head>'))
  })

  test("an HTML-only page has no script, and a page with clientRouting: false none of Vike's", async () => {
    const html = await fetchHtml('/html-only')
    expect(html).to.include('>HTML only</h1>')
    // The page's text, though it looks like Qwik's state
    const sample = '<script type="qwik/state">[...]</script></textarea>'
    expect(html).to.include(sample)
    // Dev adds the scripts of Vite's and Qwik's hot updates, but not the page's client
    const clientScript = /<script[^>]* src="(?!\/@vite\/client"|\/@id\/@qwik-hmr-bridge")/
    if (isDev) {
      expect(html).to.not.match(clientScript)
    } else {
      expect(html.replace(sample, '')).to.not.include('<script')
    }
    // Only Qwik's scripts, for the page's handlers
    const mpa = await fetchHtml('/mpa')
    expect(mpa).to.include('>Multi-page app</h1>')
    expect(mpa).to.not.match(clientScript)
    expect(mpa).to.not.include('vike_pageContext')
  })
}

function testNavigation() {
  test('client navigation: the layout keeps its state and context, the head and the CSS follow the page', async () => {
    await page.goto(getServerUrl() + '/')
    await page.evaluate(() => ((window as any).__marker = 42))
    // The description a global +Head would render: client navigation leaves it
    await page.evaluate(() => document.head.insertAdjacentHTML('beforeend', '<meta name="description" content="Set by +Head">'))
    await clickWhenLoaded('#layout-counter')
    await autoRetry(async () => expect(await page.textContent('#layout-counter')).to.equal('Layout counter 1'))
    expect(await page.textContent('#shared')).to.equal('The layout counter, read by the page: 1')
    expect(await getColor('h1')).to.equal('rgb(10, 20, 30)')

    await page.click('a[href="/about"]')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)
    expect(await page.textContent('#layout-counter')).to.equal('Layout counter 1')
    expect(await page.textContent('#shared')).to.equal('The layout counter, read by the page: 1')
    expect(await getColor('h1')).to.equal('rgb(87, 67, 45)')
    await autoRetry(async () => expect(await page.title()).to.equal('About'))
    expect(await page.getAttribute('html', 'lang')).to.equal('fr')
    expect(await page.getAttribute('meta[name="description"]', 'content')).to.equal('About vike-qwik')

    await page.click('#layout-counter')
    await autoRetry(async () => expect(await page.textContent('#shared')).to.equal('The layout counter, read by the page: 2'))

    await page.goBack()
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Welcome'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)
    expect(await page.textContent('#layout-counter')).to.equal('Layout counter 2')
    expect(await getColor('h1')).to.equal('rgb(10, 20, 30)')
    await autoRetry(async () => expect(await page.title()).to.equal('Vike + Qwik'))
    expect(await page.getAttribute('html', 'lang')).to.equal('en')
    expect(await page.getAttribute('meta[name="description"]', 'content')).to.equal('A demo of Vike with Qwik')

    await page.goForward()
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    await page.goBack()
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Welcome'))

    // navigate() awaited in a handler
    await page.click('#navigate')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)
    expect(await page.textContent('#layout-counter')).to.equal('Layout counter 2')

    // A page whose +title and +description return undefined has neither, as when it's loaded
    await page.click('a[href="/untitled"]')
    await autoRetry(async () => expect(await page.title()).to.equal(''))
    expect(await page.locator('meta[name="description"][data-vike-qwik]').count()).to.equal(0)

    // A page setting `description: null` removes it
    await page.click('a[href="/no-description"]')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('No description'))
    await autoRetry(async () => expect(await page.title()).to.equal('No description'))
    expect(await page.locator('meta[name="description"][data-vike-qwik]').count()).to.equal(0)
    expect(await page.locator('meta[property="og:description"]').count()).to.equal(0)
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)

    await page.goBack()
    await page.goBack()
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    expect(await page.getAttribute('meta[name="description"][data-vike-qwik]', 'content')).to.equal('About vike-qwik')
    expect(await page.getAttribute('meta[name="description"]:not([data-vike-qwik])', 'content')).to.equal('Set by +Head')

    // / never gets the CSS of /about, whose components the browser and the server$() calls loaded by now
    const home = await fetchHtml('/')
    expect(home).to.match(/Layout\S*\.css/)
    expect(home).to.not.match(/about\S*\.css/)
  })
}

function testNavigateBeforeRouterStarts() {
  test("navigate() in the first handler that runs starts Vike's router", async () => {
    await page.goto(getServerUrl() + '/')
    await page.evaluate(() => ((window as any).__marker = 42))
    await clickWhenLoaded('#navigate')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)
    expect(await getColor('h1')).to.equal('rgb(87, 67, 45)')
  })
}

function testRouterStart(isDev: boolean) {
  test("Vike's router starting: a link's handler runs once, history navigation renders its page, prefetch() loads its components", async () => {
    const analytics: string[] = []
    const onConsole = (message: { text(): string }) => {
      if (message.text().startsWith('[analytics]')) analytics.push(message.text())
    }
    page.on('console', onConsole)
    await page.goto(getServerUrl() + '/')
    await page.evaluate(() => ((window as any).__marker = 42))
    await clickWhenLoaded('#about-link span')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    await autoRetry(async () => expect(analytics).to.deep.equal(['[analytics] Clicked the link to /about']))
    page.off('console', onConsole)
    expect(analytics).to.have.length(1)
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)

    // As with Vike's link handler, a link with an absolute URL loads a document, though on the same origin
    await page.goto(getServerUrl() + '/')
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => {
      ;(window as any).__marker = 42
      document.body.append(Object.assign(document.createElement('a'), { id: 'absolute-link', href: `${location.origin}/about`, textContent: 'About' }))
    })
    await page.click('#absolute-link')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(undefined)

    // Back to a history entry the app made before the router started
    await page.goto(getServerUrl() + '/')
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => {
      ;(window as any).__marker = 42
      history.replaceState(null, '', '/about')
      history.pushState(null, '', '/')
    })
    await page.goBack()
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)

    // The +Page of /about loads before prefetch() resolves
    const aboutPage = isDev ? '/pages/(app)/about/+Page.tsx' : `/build/${getBundle('pages/(app)/about/+Page.tsx')}`
    const requested: string[] = []
    const onRequest = (request: { url(): string }) => requested.push(new URL(request.url()).pathname)
    await page.goto(getServerUrl() + '/')
    page.on('request', onRequest)
    await clickWhenLoaded('#prefetch')
    await autoRetry(async () => expect(await page.textContent('#prefetch')).to.equal('Prefetched /about'))
    page.off('request', onRequest)
    expect(requested).to.include(aboutPage)
  })
}

function testDataIsolation(isStatic: boolean) {
  test("+data and passToClient: the browser gets the user's name, never their session token", async () => {
    if (!isStatic) {
      const res = await fetch(getServerUrl() + '/data', { headers: { cookie: `session=${SESSION_TOKEN}` } })
      const html = await res.text()
      expect(html).to.include('Logged in as Alice')
      expect(html).to.include('Return of the Jedi')
      expect(html).to.not.include(SESSION_TOKEN)
    }
    await page.context().addCookies([{ name: 'session', value: SESSION_TOKEN, url: getServerUrl() }])
    await page.goto(getServerUrl() + '/')
    await page.click('a[href="/data"]')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Data'))
    expect(await page.textContent('li:last-child')).to.equal('Return of the Jedi')
    expect(await page.textContent('#user')).to.equal(isStatic ? 'Logged out' : 'Logged in as Alice')
    // The page's own +passToClient
    expect(await page.textContent('#source')).to.equal('From the example data')
    expect(await page.evaluate(() => document.documentElement.outerHTML)).to.not.include(SESSION_TOKEN)
  })
}

function testStream(isStatic: boolean) {
  test('+stream: what comes before a pending resource arrives before it resolves', async () => {
    if (!isStatic) {
      // The server holds /stream?held's resource until /stream?release, see stream/latch
      const release = async () => Number(await (await fetch(getServerUrl() + '/stream?release')).text())
      let isReleased = false
      try {
        // Should the HTML not stream, its response waits for the resource: the deadline fails the test
        const res = await fetch(getServerUrl() + '/stream?held', { signal: AbortSignal.timeout(10_000) })
        const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
        let html = ''
        const readUntil = async (end: (html: string) => boolean) => {
          while (!end(html)) {
            const { done, value } = await reader.read()
            if (done) return
            html += value
          }
        }
        await readUntil((html) => html.includes('id="before"'))
        expect(html).to.include('<title>Stream</title>')
        expect(html).to.not.include('id="resolved"')
        isReleased = true
        expect(await release()).to.equal(1)
        await readUntil(() => false)
        expect(html).to.include('id="resolved"')
        expect(html).to.include('<script>document.title = "Stream resolved"</script>')
        expect(html.trimEnd().endsWith('</html>')).to.equal(true)
      } finally {
        if (!isReleased) await release()
      }
    }
    await page.goto(getServerUrl() + '/stream')
    expect(await page.textContent('#resolved')).to.equal('Resolved')
    expect(await page.title()).to.equal('Stream resolved')
  })
}

function testRenderModes() {
  test('ssr: false renders in the browser, on a first load and on client navigation in both directions', async () => {
    const html = await fetchHtml('/csr')
    expect(html).to.include('<div id="root" data-root="" data-vike-qwik-root=""></div>')
    expect(html).to.include('<title>Client-side rendered</title>')
    await page.goto(getServerUrl() + '/csr')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Rendered in the browser at /csr'))
    await clickWhenLoaded('#counter')
    await autoRetry(async () => expect(await page.textContent('#counter')).to.equal('Counter 1'))
    await page.click('#layout-counter')
    await autoRetry(async () => expect(await page.textContent('#shared')).to.equal('The layout counter, read by the page: 1'))
    await page.evaluate(() => ((window as any).__marker = 42))
    await page.click('a[href="/about"]')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    expect(await page.textContent('#shared')).to.equal('The layout counter, read by the page: 1')
    await page.click('a[href="/csr"]')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Rendered in the browser at /csr'))
    expect(await page.textContent('#shared')).to.equal('The layout counter, read by the page: 1')
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)
    // useConfig() in +onAfterRenderClient
    await autoRetry(async () => expect(await page.title()).to.equal('Rendered in the browser at /csr'))

    // useConfig() in +onBeforeRenderClient, on the first render too
    await page.goto(getServerUrl() + '/csr')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Rendered in the browser at /csr'))
    expect(await page.getAttribute('html', 'lang')).to.equal(await page.evaluate(() => navigator.language))

    // With Server Routing
    await page.goto(getServerUrl() + '/mpa-csr')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Rendered in the browser at /mpa-csr'))
    await clickWhenLoaded('#counter')
    await autoRetry(async () => expect(await page.textContent('#counter')).to.equal('Counter 1'))
  })

  test('clientHooks: false and clientRouting: false: links load documents', async () => {
    await page.goto(getServerUrl() + '/')
    await page.evaluate(() => ((window as any).__marker = 42))
    await page.click('a[href="/html-only"]')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('HTML only'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(undefined)

    await page.goto(getServerUrl() + '/mpa')
    await page.evaluate(() => ((window as any).__marker = 42))
    await autoRetry(async () => {
      await page.click('#counter')
      expect(await page.textContent('#counter')).to.not.equal('Counter 0')
    })
    // The page renders again, reading usePageContext()
    expect(await page.textContent('#clicks')).to.match(/^[1-9]\d* clicks? on \/mpa$/)
    // A component first rendered in the browser reads the page's context too
    await page.click('#show-details')
    await autoRetry(async () => expect(await page.textContent('#details')).to.equal('Each link loads a new document, e.g. /mpa'))
    await page.click('a[href="/about"]')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(undefined)
  })

  test("clientRouting: false and clientHooks: true: Vike's client runs the page's client hooks, and Qwik stays paused", async () => {
    const logs: string[] = []
    const onConsole = (message: { text(): string }) => logs.push(message.text())
    page.on('console', onConsole)
    await page.goto(getServerUrl() + '/mpa-hooks')
    await autoRetry(async () => expect(logs).to.include('[analytics] Page shown: /mpa-hooks'))
    page.off('console', onConsole)
    expect(await page.getAttribute('#root', 'q:container')).to.equal('paused')
  })
}

function testClientOnly() {
  test("<ClientOnly>: the server renders the fallback without loading the children's module, the browser renders the children", async () => {
    const html = await fetchHtml('/client-only')
    expect(html).to.include('Loading the browser-only widget…')
    expect(html).to.not.include('browser-only">')
    await page.goto(getServerUrl() + '/client-only')
    const origin = new URL(getServerUrl()).origin
    await autoRetry(async () => expect(await page.textContent('#browser-only')).to.equal(`Rendered at ${origin}, count 0, doubled 0`))
    expect(await page.locator('#fallback').count()).to.equal(0)
    // The CSS only the children's module imports
    expect(await getColor('#browser-only')).to.equal('rgb(135, 23, 67)')
    // The children read a signal of the page's, and a value the page computes from it
    await page.click('#client-only-counter')
    await autoRetry(async () => expect(await page.textContent('#browser-only')).to.equal(`Rendered at ${origin}, count 1, doubled 2`))
  })
}

function testServerFunctionsInBrowser(isDev: boolean) {
  test('server$(): a call reads and sets cookies, and streams an async generator', async () => {
    await page.goto(getServerUrl() + '/server-fn')
    await clickWhenLoaded('#greet')
    await autoRetry(async () => expect(await page.textContent('#greeting')).to.match(/^Hello Qwik, from the server \(visit \d+, Alice\)$/))
    const visits = Number(/visit (\d+)/.exec((await page.textContent('#greeting'))!)![1])
    await page.click('#greet')
    await autoRetry(async () => expect(await page.textContent('#greeting')).to.include(`(visit ${visits + 1}, Alice)`))
    // HttpOnly
    expect(await page.evaluate(() => document.cookie)).to.not.include('visits')
    await page.click('#count')
    await autoRetry(async () => expect(await page.textContent('#counted')).to.equal('1 2 3'))
    // An async generator sets a cookie before its first value, and fails the call if it fails before it
    await page.click('#countdown-3')
    await autoRetry(async () => expect(await page.textContent('#counted-down')).to.equal('3 2 1 0 '))
    expect(await page.evaluate(() => document.cookie)).to.include('countdown=3')
    await page.click('#countdown-11')
    await autoRetry(async () => expect(await page.textContent('#counted-down')).to.equal('Error: [vike-qwik] The server$() function failed'))
    // Failing after its first value, it ends its stream with the error: the browser doesn't call it again
    await page.click('#count-then-fail')
    await autoRetry(async () => expect(await page.textContent('#counted-down')).to.equal('1 Error: [vike-qwik] The server$() function failed'))
    // A function whose module only a click handler imports
    await page.click('#lazy')
    await autoRetry(async () => expect(await page.textContent('#lazy-result')).to.equal('Hello Qwik, from a lazily imported function'))
  })

  test('server$(): a direct call while the page renders on the server, after an await too', async () => {
    const res = await fetch(getServerUrl() + '/server-fn', { headers: { cookie: `session=${SESSION_TOKEN}; visits=4` } })
    // Without Qwik's comments between text nodes
    expect((await res.text()).replace(/<!--[^>]*-->/g, '')).to.include('Welcome, Alice, 4 visits')
    // A form posted to the page
    const posted = await fetch(getServerUrl() + '/server-fn', { method: 'POST', body: new URLSearchParams({ name: 'Qwik' }) })
    expect((await posted.text()).replace(/<!--[^>]*-->/g, '')).to.include('Posted by Qwik')
  })

  if (!isDev) {
    test("server$(): the browser's bundles have neither the function's code nor what it reads", () => {
      const files = listFiles(new URL('./dist/client', import.meta.url).pathname)
      expect(files.length).to.be.above(10)
      for (const file of files) expect(readFileSync(file, 'utf-8')).to.not.include('server-only-secret-3f9a')
    })
  }
}

function testRoutingAndErrors() {
  test('+guard: throw redirect() and throw render(), and the error page', async () => {
    const redirected = await fetch(getServerUrl() + '/guarded', { redirect: 'manual' })
    expect(redirected.status).to.equal(302)
    expect(redirected.headers.get('location')).to.equal('/')
    expect((await fetch(getServerUrl() + '/guarded', { headers: { cookie: 'allowed=1' } })).status).to.equal(200)
    const forbidden = await fetch(getServerUrl() + '/forbidden')
    expect(forbidden.status).to.equal(403)
    expect(await forbidden.text()).to.match(/<p[^>]* id="abort-reason"[^>]*>Only admins can see this page<\/p>/)
    const notFound = await fetch(getServerUrl() + '/nope')
    expect(notFound.status).to.equal(404)
    expect(await notFound.text()).to.include('>Page not found</h1>')
  })
}

function testCsp() {
  test("csp.nonce: every script has the response's nonce, and the page runs under the policy", async () => {
    const res = await fetch(getServerUrl() + '/csp')
    const policy = res.headers.get('content-security-policy')!
    const nonce = /'nonce-([^']+)'/.exec(policy)![1]!
    const html = await res.text()
    const scripts = html.match(/<script\b[^>]*>/g)!
    expect(scripts.length).to.be.above(2)
    // Qwik's state and vnode data aren't scripts the browser runs
    for (const script of scripts.filter((s) => !/type="qwik\//.test(s))) expect(script).to.include(`nonce="${nonce}"`)
    await page.goto(getServerUrl() + '/csp')
    await autoRetry(async () => {
      await page.click('#counter')
      expect(await page.textContent('#counter')).to.not.equal('Counter 0')
    })
  })
}

function testHmr() {
  test('HMR: an edited component updates without a reload', async () => {
    await page.goto(getServerUrl() + '/')
    await page.evaluate(() => ((window as any).__marker = 42))
    editFile('./pages/(app)/index/+Page.tsx', (s) => s.replace('<h1>Welcome</h1>', '<h1>Welcome, edited</h1>'))
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Welcome, edited'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)
    expect(await fetchHtml('/')).to.include('>Welcome, edited</h1>')
    editFileRevert()
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Welcome'))
  })
  test('HMR: an edited page reached by client navigation updates without a reload', async () => {
    await page.goto(getServerUrl() + '/')
    await page.evaluate(() => ((window as any).__marker = 42))
    await clickWhenLoaded('a[href="/about"]')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
    editFile('./pages/(app)/about/+Page.tsx', (s) => s.replace('>About</h1>', '>About, edited</h1>'))
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About, edited'))
    await page.goBack()
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Welcome'))
    await page.goForward()
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About, edited'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)
    editFileRevert()
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('About'))
  })
  test("HMR: an edited module only <ClientOnly>'s children import updates without a reload", async () => {
    await page.goto(getServerUrl() + '/client-only')
    await autoRetry(async () => expect(await page.textContent('#browser-only')).to.include('Rendered at'))
    await page.evaluate(() => ((window as any).__marker = 42))
    editFile('./pages/(app)/client-only/BrowserOnly.tsx', (s) => s.replace('Rendered at', 'Edited at'))
    await autoRetry(async () => expect(await page.textContent('#browser-only')).to.include('Edited at'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)
    editFileRevert()
    await autoRetry(async () => expect(await page.textContent('#browser-only')).to.include('Rendered at'))
  })
  test('HMR: a page reached by client navigation after a server$() call updates without a reload', async () => {
    await page.goto(getServerUrl() + '/')
    await page.evaluate(() => ((window as any).__marker = 42))
    await clickWhenLoaded('a[href="/untitled"]')
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Untitled'))
    // Looking the function up transforms every page for the browser and the server, this one included
    const res = await fetch(getServerUrl() + '/server-fn?qfunc=unknown', {
      method: 'POST',
      body: GREET_ARGS,
      headers: { 'content-type': 'application/qwik-json', 'sec-fetch-site': 'same-origin', 'x-qrl': 'unknown' },
    })
    expect(res.status).to.equal(404)
    editFile('./pages/(app)/untitled/+Page.tsx', (s) => s.replace('<h1>Untitled</h1>', '<h1>Untitled, edited</h1>'))
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Untitled, edited'))
    expect(await page.evaluate(() => (window as any).__marker)).to.equal(42)
    editFileRevert()
    await autoRetry(async () => expect(await page.textContent('h1')).to.equal('Untitled'))
  })
}

// Qwik's loader is a module script: a click before it ran is lost
async function clickWhenLoaded(selector: string) {
  await page.waitForLoadState('networkidle')
  await page.click(selector)
}

function getColor(selector: string) {
  return page.$eval(selector, (el) => getComputedStyle(el).color)
}

// The file of a source module in the client build
function getBundle(origin: string): string {
  return Object.entries<{ origins?: string[] }>(readClientManifest().bundles).find(([, bundle]) => bundle.origins?.includes(origin))![0]
}

function readClientManifest() {
  return JSON.parse(readFileSync(new URL('./dist/client/q-manifest.json', import.meta.url), 'utf-8'))
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = `${dir}/${name}`
    return statSync(path).isDirectory() ? listFiles(path) : [path]
  })
}
