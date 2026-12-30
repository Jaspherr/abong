import { Fragment, type CSSProperties } from "react"
import { HEADLINE, KEYS, KEYS_ON_PHONES, LEAD } from "./first-screen"
import { FitSearch } from "./fit-search"
import { useNumbers } from "./needs-context"
import { useHeroKeys } from "./use-hero-keys"

/** One word of the headline. They rise one after another when the page opens. */
function Word({ order, children }: { order: number; children: string }) {
  return <span style={{ "--i": order } as CSSProperties}>{children}</span>
}

/** The first screen: the headline, the keys, and the four answers that cut them. */
export function Hero() {
  const [scene, { hero, place, picture, shadowCanvas, keysCanvas }] = useHeroKeys(useNumbers().cuts)
  return (
    <section ref={hero} id="top" className="l-slab" aria-labelledby="hero-title" data-scene={scene}>
      <canvas ref={shadowCanvas} className="l-scene l-scene-shadow" aria-hidden="true" />
      <canvas ref={keysCanvas} className="l-scene" aria-hidden="true" />
      <div className="l-hero">
        <h1 id="hero-title" className="l-h1">
          {HEADLINE.map((line, i) => (
            <Fragment key={i}>
              <span>
                {line.map((word, j) => (
                  <Fragment key={word}>
                    <Word order={i * line.length + j}>{word}</Word>{" "}
                  </Fragment>
                ))}
              </span>{" "}
            </Fragment>
          ))}
        </h1>
        <p className="l-lead">{LEAD}</p>
        <div ref={place} className="l-keys" aria-hidden="true">
          <picture>
            <source {...KEYS_ON_PHONES} />
            <img ref={picture} {...KEYS} alt="" fetchPriority="high" />
          </picture>
        </div>
      </div>
      <FitSearch />
    </section>
  )
}
