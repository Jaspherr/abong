import type { PlaceSuggestion } from "@/types"
import { PlaceCombobox } from "./place-combobox"
import { useMyPlace } from "./use-my-place"

const ANCHOR_KINDS: PlaceSuggestion["kind"][] = ["university", "landmark"]

/** Chooses the one point all distances are measured from. Saved on this device. */
export function MyPlacePicker({ className }: { className?: string }) {
  const { place, setPlace } = useMyPlace()
  return (
    <PlaceCombobox
      kinds={ANCHOR_KINDS}
      value={place}
      onChange={setPlace}
      label="My campus or workplace"
      placeholder="My campus or workplace"
      className={className}
    />
  )
}
