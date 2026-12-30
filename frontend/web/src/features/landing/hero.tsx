import type { CSSProperties } from "react"
import { FitSearch } from "./fit-search"
import { useAnswers } from "./needs-context"
import { useHeroKeys } from "./use-hero-keys"

/** One word of the headline. They rise one after another when the page opens. */
function Word({ order, children }: { order: number; children: string }) {
  return <span style={{ "--i": order } as CSSProperties}>{children}</span>
}

/** The first screen: the headline, the keys, and the four answers that cut them. */
export function Hero() {
  const [scene, { hero, place, picture, shadowCanvas, keysCanvas }] = useHeroKeys(useAnswers().cuts)
  return (
    <section ref={hero} id="top" className="l-slab" aria-labelledby="hero-title" data-scene={scene}>
      <canvas ref={shadowCanvas} className="l-scene l-scene-shadow" aria-hidden="true" />
      <canvas ref={keysCanvas} className="l-scene" aria-hidden="true" />
      <div className="l-hero">
        <h1 id="hero-title" className="l-h1">
          <span>
            <Word order={0}>Find</Word> <Word order={1}>one</Word>
          </span>{" "}
          <span>
            <Word order={2}>that</Word> <Word order={3}>fits</Word>
          </span>
        </h1>
        <p className="l-lead">Your numbers cut your key. Places it fits grow. The rest step back, and each one says why.</p>
        <div ref={place} className="l-keys" aria-hidden="true">
          <picture>
            {/* Smaller keys in a taller window show less depth, so phones have their own picture. */}
            <source media="(max-width: 860px)" srcSet="/landing/hero-keys-still-phone.webp" width={800} height={650} />
            <img ref={picture} src="/landing/hero-keys-still.webp" alt="" width={1000} height={813} fetchPriority="high" />
          </picture>
        </div>
      </div>
      <FitSearch />
    </section>
  )
}
