import { LegalDocument, type LegalSection } from "@/features/legal/legal-document"
import { useDocumentTitle } from "@/hooks/use-document-title"

const SECTIONS: LegalSection[] = [
  {
    title: "What Abong does",
    body: [
      "Abong helps renters find long-term places in Pangasinan and helps landlords list them. The rental agreement is between the renter and the landlord. Abong isn't part of it.",
    ],
  },
  {
    title: "Your account",
    body: ["Use your own details and keep them up to date. One person, one account. You're responsible for what is sent from it."],
  },
  {
    title: "Posting a listing",
    body: [
      "List only a place you own or are allowed to rent out. Rent, advance, deposit, house rules and photos should match what a renter will find at the viewing.",
      "Confirm availability often, and take a listing down once the place is taken.",
    ],
  },
  {
    title: "Payments",
    body: ["Abong doesn't collect rent, advance or deposit. Don't pay anyone before you've seen the place and signed a written agreement."],
  },
  {
    title: "Reports and removals",
    body: ["Listings, reviews and accounts that mislead people or put them at risk can be hidden or removed after a review."],
  },
]

function TermsPage() {
  useDocumentTitle("Terms of Use")
  return <LegalDocument title="Terms of Use" intro="The rules for using Abong, in plain words." sections={SECTIONS} />
}

export { TermsPage as Component }
