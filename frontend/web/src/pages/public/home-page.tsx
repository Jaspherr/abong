import { Campus } from "@/features/landing/campus/campus"
import { Hero } from "@/features/landing/hero"
import { Inside } from "@/features/landing/inside/inside"
import { Landlords } from "@/features/landing/landlords/landlords"
import { HoldPlace } from "@/features/landing/motion/hold-place"
import { MoveIn } from "@/features/landing/move-in/move-in"
import { useAnswers, useResults } from "@/features/landing/needs-context"
import { NeedsPill } from "@/features/landing/needs-pill"
import { NeedsProvider } from "@/features/landing/needs"
import { Places } from "@/features/landing/places/places"
import { useHas3D } from "@/features/landing/scene-board"
import { useDocumentTitle } from "@/hooks/use-document-title"

function Sections() {
  const results = useResults()
  const { schools } = useAnswers()
  const has3D = useHas3D()
  return (
    <HoldPlace changesWith={[results, schools.length, has3D]}>
      <Hero />
      <Places />
      <Inside />
      <Campus />
      <MoveIn />
      <Landlords />
      <NeedsPill />
    </HoldPlace>
  )
}

function HomePage() {
  useDocumentTitle()
  return (
    <NeedsProvider>
      <Sections />
    </NeedsProvider>
  )
}

export { HomePage as Component }
