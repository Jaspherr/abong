import { Loader2 } from "lucide-react"
import { useEffect, useId, useRef, useState, type ComponentProps } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { DECISION_NOTE_MIN } from "@/constants/status"

/** The second step of a decision that needs a note. It stays closed until then, so it never hides the details above it. */
export function NoteStep({
  label,
  hint,
  placeholder,
  confirmLabel,
  variant,
  pending,
  onConfirm,
  onCancel,
}: {
  label: string
  /** What the note is for and how long it has to be. Turns red if it's sent too short. */
  hint: string
  placeholder?: string
  confirmLabel: string
  variant?: ComponentProps<typeof Button>["variant"]
  pending: boolean
  onConfirm: (note: string) => void
  onCancel: () => void
}) {
  const id = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const [note, setNote] = useState("")
  const [tooShort, setTooShort] = useState(false)
  useEffect(() => field.current?.focus(), [])

  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor={id}>{label}</Label>
        <Textarea
          ref={field}
          id={id}
          rows={2}
          className="min-h-16"
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            setTooShort(false)
          }}
          aria-invalid={tooShort}
          aria-describedby={`${id}-hint`}
          placeholder={placeholder}
        />
        <p id={`${id}-hint`} role={tooShort ? "alert" : undefined} className={tooShort ? "text-meta text-destructive" : "text-meta text-muted-foreground"}>
          {hint}
        </p>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" className="pointer-coarse:h-11" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant={variant}
          className="pointer-coarse:h-11"
          disabled={pending}
          onClick={() => {
            if (note.trim().length >= DECISION_NOTE_MIN) return onConfirm(note.trim())
            setTooShort(true)
            field.current?.focus()
          }}
        >
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {confirmLabel}
        </Button>
      </div>
    </>
  )
}
