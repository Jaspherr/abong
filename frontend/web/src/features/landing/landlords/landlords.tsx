import { useCallback, useRef, useState, type FocusEvent } from "react"
import { Link } from "react-router"
import { PATHS } from "@/constants/app"
import { useAuth } from "@/features/auth/auth-context"
import { RENT_RANGE } from "@/lib/needs"
import { useNumbers } from "../needs-context"
import { Peso } from "../peso"
import { useHas3D, useSpot } from "../scene-board"
import { Stepper } from "../stepper"
import { howItShows } from "./how-it-shows"
import { useOpening } from "./use-opening"
import { YourListing } from "./your-listing"
import "./landlords.css"

const RENT = { min: 1500, max: 8000, step: 100 }
const MOST_BEDS = 8

const share = (rent: number) => Math.min(1, Math.max(0, (rent - RENT.min) / (RENT.max - RENT.min)))

/** Where "List your place" leads: an account first, then the form. */
function useListPath() {
  const { user } = useAuth()
  if (!user) return `${PATHS.register}?role=landlord`
  return user.role === "landlord" ? PATHS.landlord.newProperty : "/for-landlords"
}

/** Lets a landlord try a rent and see what a renter with these answers would see. */
export function Landlords() {
  const { needs } = useNumbers()
  const theirs = needs.rent
  const [rent, setRent] = useState(2500)
  const [beds, setBeds] = useState(3)
  const section = useRef<HTMLElement>(null)
  const finish = useOpening(section)
  const changeBeds = useCallback(
    (next: number) => {
      setBeds(next)
      finish()
    },
    [finish],
  )
  const listPath = useListPath()
  const onTheLine = theirs <= RENT.max

  const has3D = useHas3D()
  const air = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const middle = useRef<HTMLDivElement>(null)
  const rentControl = useRef<HTMLDivElement>(null)
  const bedsControl = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  useSpot("landlords", () => {
    if (!section.current || !air.current || !canvas.current || !middle.current || !rentControl.current || !bedsControl.current || !card.current) return null
    return {
      section: section.current,
      air: air.current,
      canvas: canvas.current,
      middle: middle.current,
      rentControl: rentControl.current,
      bedsControl: bedsControl.current,
      card: card.current,
      rent,
      beds,
      onBeds: changeBeds,
    }
  })

  // Tabbing in is using it. Following a link to the section only lands on its heading, and that still opens with the scroll.
  const onFocus = ({ target }: FocusEvent) => {
    if (target.matches("input, button, a") && target.matches(":focus-visible")) finish()
  }

  return (
    <section ref={section} id="own" className="l-own" aria-labelledby="own-title" onFocus={onFocus}>
      <div className="l-door">
        <div className="l-own-head">
          <h2 id="own-title" className="l-h2 l-own-title">
            <span>
              <span>Landlords, see</span>
            </span>{" "}
            <span>
              <span>what renters see</span>
            </span>
          </h2>
          <p className="l-own-intro">
            Change your rent or the number of open beds. This is how your room looks to someone with <Peso amount={theirs} orMore={theirs >= RENT_RANGE.max} />{" "}
            a month.
          </p>
        </div>
        <div className="l-own-controls">
          <div ref={rentControl} className="l-own-rent">
            <label htmlFor="own-rent">Your rent, per person</label>
            <output htmlFor="own-rent" className="l-own-value">
              <Peso amount={rent} />
            </output>
            <div className="l-own-slider" style={{ "--v": share(rent), "--b": share(theirs) } as React.CSSProperties}>
              <span className="l-own-track" aria-hidden="true">
                <i />
                <i />
              </span>
              <input
                id="own-rent"
                type="range"
                className="l-range"
                {...RENT}
                value={rent}
                aria-valuetext={`${rent.toLocaleString("en-PH")} pesos`}
                onChange={(event) => {
                  setRent(event.target.valueAsNumber)
                  finish()
                }}
              />
              {onTheLine && (
                <span className="l-own-theirs">
                  Their rent, <Peso amount={theirs} />
                </span>
              )}
            </div>
          </div>
          <div ref={bedsControl} className="l-own-beds">
            <span id="own-beds">Open beds</span>
            <Stepper
              value={beds}
              min={0}
              max={MOST_BEDS}
              onChange={changeBeds}
              labelledBy="own-beds"
              fewer="One fewer open bed"
              more="One more open bed"
            >
              <output className="l-own-value">{beds}</output>
            </Stepper>
            {has3D && (
              <p className="l-own-hint">
                Each key on the ring is one open bed.<span> Pull one off to fill it.</span>
              </p>
            )}
          </div>
          <div className="l-own-go">
            <Link to={listPath} className="l-button">
              List your place
            </Link>
          </div>
        </div>
        {has3D && <div ref={middle} className="l-own-middle" aria-hidden="true" />}
        <YourListing space={card} rent={rent} beds={beds} look={howItShows({ rent, beds, theirs })} />
      </div>
      {has3D && (
        <div ref={air} className="l-air print:hidden" aria-hidden="true">
          <canvas ref={canvas} />
        </div>
      )}
    </section>
  )
}
