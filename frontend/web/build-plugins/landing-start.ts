/// <reference lib="dom" />
import type { Plugin, Rolldown } from "vite"
import { HEADLINE, KEYS, KEYS_ON_PHONES, LEAD } from "../src/features/landing/first-screen.ts"

/*
 * The landing page's headline and keys, in the HTML itself. A phone on a slow connection needs some seconds for
 * the app's scripts, and until then it would have nothing to show. Every page is served the same
 * index.html, so what's here only acts on "/", and app/layouts/landing-start.ts takes over from it.
 */

const LAYOUT = "/src/app/layouts/landing-layout.tsx"
const PAGE = "/src/pages/public/home-page.tsx"
const FONTS = /funnel-(display|sans)-latin-wght-normal/

interface Files {
  /** The layout's own first. */
  styles: string[]
  scripts: string[]
  fonts: string[]
  pictures: { href: string; media: string }[]
}

declare global {
  interface Window {
    /** The landing page's stylesheets, when this is the landing page. */
    landingStyles?: string[]
    /** app/layouts/landing-start.ts waits for this one. */
    headlineShown?: Promise<void>
  }
}

/** Runs in the head. Asks for the page's files now, instead of once the main script has run. */
function askForFiles({ styles, scripts, fonts, pictures }: Files) {
  const [visit] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[]
  // Someone who comes back is returned to where they were, which can be further down.
  if (location.pathname !== "/" || location.hash || visit?.type === "back_forward") return
  const ask = (rel: string, href: string, more = {}) => document.head.append(Object.assign(document.createElement("link"), { rel, href, ...more }))
  const crossOrigin = ""
  for (const style of styles) ask("preload", style, { as: "style", crossOrigin })
  for (const font of fonts) ask("preload", font, { as: "font", type: "font/woff2", crossOrigin })
  for (const { href, media } of pictures) ask("preload", href, { as: "image", media, fetchPriority: "high" })
  // After what the first screen needs.
  for (const script of scripts) ask("modulepreload", script, { fetchPriority: "low", crossOrigin })
  window.landingStyles = styles
}

/** Runs in the body, so after the app's own stylesheet, which has to come first. Shows the headline as soon as it looks right. */
function showHeadline(markup: string) {
  const { landingStyles } = window
  if (!landingStyles) return
  const [look] = landingStyles.map((href) => {
    const sheet = Object.assign(document.createElement("link"), { rel: "stylesheet", href, crossOrigin: "" })
    document.head.append(sheet)
    return new Promise((done) => (sheet.onload = sheet.onerror = done))
  })
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
  /** On the screen, which is later than drawn: a phone's graphics card needs a moment too. The yellow ground alone doesn't count. */
  const painted = () =>
    new Promise<void>((done) => {
      const seen = (paints: PerformanceObserverEntryList) => paints.getEntriesByName("first-contentful-paint").length > 0 && done()
      new PerformanceObserver(seen).observe({ type: "paint", buffered: true })
    })
  const early = document.createElement("div")
  early.id = "landing-start"
  early.ariaHidden = "true"
  early.innerHTML = markup
  const show = async () => {
    await look
    await Promise.race([document.fonts.load('750 1em "Funnel Display Variable"', "Find one that fits"), wait(400)])
    // Most often the keys are here as well by now. The headline doesn't wait long for them.
    await Promise.race([early.querySelector("img")?.decode().catch(() => {}), wait(100)])
    document.documentElement.dataset.landing = ""
    early.dataset.since = String(performance.now())
    document.body.append(early)
    await painted()
  }
  // Nothing is painted in a tab that isn't being looked at, and the page doesn't wait for that.
  window.headlineShown = Promise.race([show(), wait(1500)]).then(() => {})
}

const KEYS_MARKUP = `<div class="l-keys"><picture><source srcset="${KEYS_ON_PHONES.srcSet}" media="${KEYS_ON_PHONES.media}" width="${KEYS_ON_PHONES.width}" height="${KEYS_ON_PHONES.height}"><img src="${KEYS.src}" alt="" width="${KEYS.width}" height="${KEYS.height}" fetchpriority="high"></picture></div>`
const MARKUP = `<div class="l-page" data-entrance="early"><div class="l-ground"></div><div class="l-header"></div><div class="l-main"><div class="l-slab" data-scene="still"><div class="l-hero"><h1 class="l-h1">${HEADLINE.map(
  (line, i) => `<span>${line.map((word, j) => `<span style="--i:${i * line.length + j}">${word}</span>`).join(" ")}</span>`,
).join(" ")}</h1><p class="l-lead">${LEAD}</p>${KEYS_MARKUP}</div><div class="l-fit"></div></div></div></div>`

const inline = (run: (value: never) => void, value: unknown) => `<script>(${run.toString()})(${JSON.stringify(value)})</script>`

function put(html: string, after: string, what: string) {
  if (!html.includes(after)) throw new Error(`index.html has no ${after}, so the landing page's headline can't be put in it`)
  return html.replace(after, () => after + what)
}

export function landingStart(): Plugin {
  return {
    name: "landing-start",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle = {} }) {
        const chunks = Object.values(bundle).filter((file): file is Rolldown.OutputChunk => file.type === "chunk")
        const chunkOf = (source: string) => {
          const chunk = chunks.find(({ facadeModuleId }) => facadeModuleId?.replaceAll("\\", "/").endsWith(source))
          if (!chunk) throw new Error(`${source} isn't a chunk of its own any more`)
          return chunk
        }
        /** A chunk and everything it can't run without. */
        const withImports = (chunk: Rolldown.OutputChunk, seen = new Set<Rolldown.OutputChunk>()) => {
          if (seen.has(chunk)) return seen
          seen.add(chunk)
          for (const name of chunk.imports) {
            const next = chunks.find(({ fileName }) => fileName === name)
            if (next) withImports(next, seen)
          }
          return seen
        }
        const entry = chunks.find(({ isEntry }) => isEntry)
        const always = entry ? withImports(entry) : new Set()
        const own = [...new Set([chunkOf(LAYOUT), chunkOf(PAGE)].flatMap((chunk) => [...withImports(chunk)]))].filter((chunk) => !always.has(chunk))
        const stylesOf = (chunk: Rolldown.OutputChunk) => [...(chunk.viteMetadata?.importedCss ?? [])]
        const url = (file: string) => `/${file}`
        const files: Files = {
          styles: [...new Set(own.flatMap(stylesOf))].map(url),
          scripts: own.map(({ fileName }) => url(fileName)),
          fonts: Object.keys(bundle).filter((file) => FONTS.test(file)).map(url),
          pictures: [
            { href: KEYS_ON_PHONES.srcSet, media: KEYS_ON_PHONES.media },
            { href: KEYS.src, media: `not all and ${KEYS_ON_PHONES.media}` },
          ],
        }
        return put(put(html, '<meta charset="UTF-8" />', inline(askForFiles, files)), '<div id="root"></div>', inline(showHeadline, MARKUP))
      },
    },
  }
}
