import { memo, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react"
import { Link } from "react-router"
import { PATHS } from "@/constants/app"
import type { Fit } from "@/lib/fit"
import { CASH_RANGE } from "@/lib/needs"
import { KeyEdge } from "../key-edge"
import { useNumbers, useResults } from "../needs-context"
import { Peso } from "../peso"
import { useHas3D, useSpot } from "../scene-board"
import "./move-in.css"

const MOST_ROWS = 14
/** The chart never shows less than this, so one cheap place doesn't fill the whole width. */
const SHORTEST_SCALE = 9000

const STEPS: Record<string, number> = { ArrowRight: 500, ArrowUp: 500, ArrowLeft: -500, ArrowDown: -500, PageUp: 5000, PageDown: -5000 }

/** The line across the chart. The same amount as "Cash each, to move in" at the top of the page. */
function CashLine({ scale, chart }: { /** The amount at the right edge of the chart. */ scale: number; chart: RefObject<HTMLDivElement | null> }) {
  const has3D = useHas3D()
  const line = useRef<HTMLDivElement>(null)
  const amount = useRef<HTMLSpanElement>(null)
  useSpot("cash", () => (has3D && chart.current && line.current && amount.current ? { chart: chart.current, line: line.current, amount: amount.current } : null))
  const { needs, changeNeeds } = useNumbers()
  const { cash } = needs
  const noLimit = cash >= CASH_RANGE.max

  const change = (amount: number) => {
    const next = Math.min(CASH_RANGE.max, Math.max(CASH_RANGE.min, Math.round(amount / CASH_RANGE.step) * CASH_RANGE.step))
    if (next !== cash) changeNeeds({ cash: next })
  }
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const bars = event.currentTarget.parentElement
    if (!bars || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    const { left, width } = bars.getBoundingClientRect()
    change(((event.clientX - left) / width) * scale)
  }
  const press = (event: KeyboardEvent) => {
    const to = event.key === "Home" ? CASH_RANGE.min : event.key === "End" ? CASH_RANGE.max : event.key in STEPS ? cash + STEPS[event.key] : null
    if (to === null) return
    event.preventDefault()
    change(to)
  }

  return (
    <div className="l-cash">
      <div
        ref={line}
        role="slider"
        tabIndex={0}
        aria-label="Cash each, to move in"
        aria-valuemin={CASH_RANGE.min}
        aria-valuemax={CASH_RANGE.max}
        aria-valuenow={cash}
        aria-valuetext={`${cash.toLocaleString("en-PH")} pesos${noLimit ? " or more" : ""}`}
        className="l-cash-line"
        style={{ "--x": `${Math.min(1, cash / scale) * 100}%` } as React.CSSProperties}
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={follow}
        onKeyDown={press}
      >
        <span ref={amount}>
          You have <Peso amount={cash} orMore={noLimit} />
        </span>
        {/* Where the key hangs, which moves the line too. */}
        {has3D && <i className="l-cash-key" />}
      </div>
    </div>
  )
}

const Row = memo(function Row({ fit, enough, scale }: { fit: Fit; enough: boolean; scale: number }) {
  const { listing, moveIn } = fit
  const { advanceMonths, depositMonths } = listing.terms
  const months = advanceMonths + depositMonths
  const total = (moveIn / scale) * 100
  const advance = months ? (total * advanceMonths) / months : 0
  return (
    <li data-enough={enough}>
      <Link to={PATHS.listing(listing.id)}>
        <span>{listing.name}</span>
      </Link>
      <span className="l-bar">
        <i style={{ width: `${advance}%` }} />
        {depositMonths > 0 && <i data-part="deposit" style={{ left: `${advance}%`, width: `${total - advance}%` }} />}
        <b style={{ left: `min(${total}%, 100% - 84px)` }}>
          <Peso amount={moveIn} />
          <span className="sr-only">{enough ? ", within your cash" : ", more than your cash"}</span>
        </b>
      </span>
    </li>
  )
})

/** What each open place asks for before the first night, against the cash the renter has. */
export function MoveIn() {
  const { cash } = useNumbers().needs
  const { fitting, rest, status } = useResults()
  const chart = useRef<HTMLDivElement>(null)
  const rows = [...fitting, ...rest]
    .filter(({ listing }) => listing.slots.open > 0)
    .sort((a, b) => a.moveIn - b.moveIn)
    .slice(0, MOST_ROWS)
  const scale = Math.max(SHORTEST_SCALE, Math.ceil(((rows.at(-1)?.moveIn ?? 0) * 1.12) / 1000) * 1000)
  if (status === "error") return null

  return (
    <section id="cost" className="l-section" aria-labelledby="cost-title">
      <KeyEdge />
      <h2 id="cost-title" className="l-h2">
        Can you move in today?
      </h2>
      <p className="l-intro">Advance and deposit together, split between you. Drag the line to the cash you have. Totals are estimates.</p>
      {rows.length ? (
        <>
          <p className="l-cost-key">
            <span>Advance</span>
            <span data-part="deposit">Deposit</span>
          </p>
          <div ref={chart} className="l-cost">
            <ol>
              {rows.map((fit) => (
                <Row key={fit.listing.id} fit={fit} enough={fit.moveIn <= cash || cash >= CASH_RANGE.max} scale={scale} />
              ))}
            </ol>
            <CashLine scale={scale} chart={chart} />
          </div>
        </>
      ) : (
        status === "ready" && <p className="font-semibold">None of these places are open today.</p>
      )}
    </section>
  )
}
