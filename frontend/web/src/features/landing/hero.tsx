import type { CSSProperties } from "react"
import { FitSearch } from "./fit-search"

/** One word of the headline. They rise one after another when the page opens. */
function Word({ order, children }: { order: number; children: string }) {
  return <span style={{ "--i": order } as CSSProperties}>{children}</span>
}

/** The first screen: the headline, the keys, and the four answers that cut them. */
export function Hero() {
  return (
    <section id="top" className="l-slab" aria-labelledby="hero-title">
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
        <div className="l-keys" aria-hidden="true">
          <img src="/landing/hero-keys-still.webp" alt="" width={941} height={795} fetchPriority="high" />
        </div>
      </div>
      <FitSearch />
    </section>
  )
}
