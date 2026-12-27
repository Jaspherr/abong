import { StickyNote } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { LISTING_NOTE_MAX, listingNotesService } from "@/services"
import { useListingNotes } from "./use-device-lists"

/** A renter's own note about a place. It's kept on this device and never sent. */
export function PrivateNote({ listingId }: { listingId: string }) {
  const id = useId()
  const note = useListingNotes()[listingId]
  const [draft, setDraft] = useState<string>()
  const opener = useRef<HTMLButtonElement>(null)
  const returning = useRef(false)

  // The button that opened the box is gone while it's open, so focus goes back once it's there again.
  useEffect(() => {
    if (draft === undefined && returning.current) {
      returning.current = false
      opener.current?.focus()
    }
  }, [draft])

  const close = () => {
    returning.current = true
    setDraft(undefined)
  }

  if (draft === undefined) {
    return (
      <div className="space-y-2">
        {note && (
          <p className="flex max-w-prose gap-2 rounded-lg bg-muted px-3 py-2 text-meta">
            <StickyNote className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 break-words whitespace-pre-line">
              <span className="sr-only">Your private note: </span>
              {note}
            </span>
          </p>
        )}
        <Button ref={opener} variant="ghost" size="sm" className="-ml-3 pointer-coarse:h-11" onClick={() => setDraft(note ?? "")}>
          {!note && <StickyNote aria-hidden="true" />}
          {note ? "Edit your note" : "Add a private note"}
        </Button>
      </div>
    )
  }

  return (
    <form
      className="max-w-prose space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        listingNotesService.save(listingId, draft)
        close()
      }}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <Label htmlFor={id}>Your private note</Label>
      <Textarea
        id={id}
        autoFocus
        rows={3}
        maxLength={LISTING_NOTE_MAX}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        aria-describedby={`${id}-hint`}
        placeholder="e.g. Near the jeep stop. Ask who shares the CR."
      />
      <p id={`${id}-hint`} className="text-meta text-muted-foreground">
        Only on this device. The landlord can't see it.
      </p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="pointer-coarse:h-11">
          Save note
        </Button>
        <Button type="button" variant="ghost" size="sm" className="pointer-coarse:h-11" onClick={close}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
