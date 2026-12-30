import { ArrowDown } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { placeFromFilters } from "@/features/discovery/place-filters"
import { CASH_RANGE, PEOPLE_RANGE, RENT_RANGE } from "@/lib/needs"
import { places } from "@/services"
import { goTo } from "./motion/go-to"
import { RollingNumber } from "./motion/rolling-number"
import { useAnswers, useNumbers, useResults } from "./needs-context"
import { Peso } from "./peso"
import { Stepper } from "./stepper"

const NUMBER = new Intl.NumberFormat("en-PH")

/** An amount on a slider. The end of the range means "no limit", so it reads "15,000 pesos or more". */
function MoneySlider({ id, label, value, range, onChange }: { id: string; label: string; value: number; range: { min: number; max: number; step: number }; onChange: (value: number) => void }) {
  const noLimit = value >= range.max
  return (
    <div>
      <label htmlFor={id} className="l-fit-label">
        {label}
      </label>
      <output htmlFor={id} className="l-fit-value">
        <Peso amount={value} orMore={noLimit} />
      </output>
      <input
        id={id}
        type="range"
        className="l-range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        aria-valuetext={`${NUMBER.format(value)} pesos${noLimit ? " or more" : ""}`}
        style={{ "--v": `${((value - range.min) / (range.max - range.min)) * 100}%` } as React.CSSProperties}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </div>
  )
}

/** Radix needs a value for every option, and an empty one means "nothing chosen yet". */
const ANY = "any"

function SchoolSelect() {
  const { place, setPlace, schools } = useAnswers()
  // A workplace or landmark saved on another page isn't a school, but it's still where distances are measured from.
  const saved = place && !schools.some((school) => school.slug === place.slug) ? place : null
  return (
    <div>
      <span className="l-fit-label" id="close-to">
        Close to
      </span>
      <Select value={place?.slug ?? ANY} onValueChange={(slug) => setPlace(slug === ANY ? null : placeFromFilters({ near: slug }))}>
        <SelectTrigger aria-labelledby="close-to close-to-value">
          <span id="close-to-value" className="truncate">
            <SelectValue>{place?.label ?? "Any school"}</SelectValue>
          </span>
        </SelectTrigger>
        <SelectContent position="popper" align="end" sideOffset={6} collisionPadding={12} className="l-options">
          <SelectItem value={ANY}>Any school</SelectItem>
          {saved && <SelectItem value={saved.slug}>{saved.label}</SelectItem>}
          {schools.map((school) => (
            <SelectItem key={school.id} value={school.slug} textValue={school.shortName}>
              <span className="block">
                {school.shortName}
                <small>{places.municipalityName(school.municipalityId)}</small>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function ViewPlaces() {
  const { status, fitting } = useResults()
  const count = fitting.length
  return (
    <button type="button" className="l-go" onClick={() => goTo("find")}>
      <span className="l-go-text">
        {status !== "ready" ? (
          <b>View places</b>
        ) : count ? (
          <>
            <b>
              View <RollingNumber value={count} />
            </b>{" "}
            matching {count === 1 ? "place" : "places"}
          </>
        ) : (
          <>
            <b>See what</b> comes closest
          </>
        )}
      </span>
      <ArrowDown aria-hidden="true" strokeWidth={2.4} />
    </button>
  )
}

/** The four answers. Set straight on the yellow, and every one of them changes the places at once. */
export function FitSearch() {
  const { needs, changeNeeds } = useNumbers()
  return (
    <div id="fit" className="l-fit" role="group" aria-label="What you're looking for">
      <MoneySlider id="rent" label="Rent each, a month" value={needs.rent} range={RENT_RANGE} onChange={(rent) => changeNeeds({ rent })} />
      <MoneySlider id="cash" label="Cash each, to move in" value={needs.cash} range={CASH_RANGE} onChange={(cash) => changeNeeds({ cash })} />
      <div>
        <span className="l-fit-label" id="people">
          How many of you
        </span>
        <Stepper
          value={needs.people}
          min={PEOPLE_RANGE.min}
          max={PEOPLE_RANGE.max}
          onChange={(people) => changeNeeds({ people })}
          labelledBy="people"
          fewer="One fewer person"
          more="One more person"
        >
          <output className="l-fit-value">{needs.people}</output>
        </Stepper>
      </div>
      <SchoolSelect />
      <ViewPlaces />
    </div>
  )
}
