import { LegalDocument, type LegalSection } from "@/features/legal/legal-document"
import { useDocumentTitle } from "@/hooks/use-document-title"

const SECTIONS: LegalSection[] = [
  {
    title: "In this demo",
    body: [
      "There is no server. What you type, save or send stays in this browser's storage, and clearing the site's data removes it. Please don't enter real personal details or real ID documents.",
      "Maps load from OpenStreetMap, which receives your IP address like any website you visit.",
    ],
  },
  {
    title: "What a real version would collect",
    body: [
      "Your name, contact details and account type. Messages, viewing requests and reviews. For landlords, the ID and property documents used for verification.",
    ],
  },
  {
    title: "Who would see it",
    body: [
      "Renters see a landlord's name and listings. A landlord sees the name and messages of renters who contact them. A listing's street address is shared only after a viewing is confirmed.",
      "Verification documents are seen only by the review team.",
    ],
  },
  {
    title: "Your choices",
    body: ["You could ask for a copy of your data, correct it, or have your account deleted, as the Data Privacy Act of 2012 provides."],
  },
]

function PrivacyPage() {
  useDocumentTitle("Privacy Policy")
  return <LegalDocument title="Privacy Policy" intro="What happens to your information, in plain words." sections={SECTIONS} />
}

export { PrivacyPage as Component }
