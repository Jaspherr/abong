import { FileWarning } from "lucide-react"

export interface LegalSection {
  title: string
  body: string[]
}

/** Shared layout for the Terms and Privacy pages. Both are placeholders until a lawyer has written the real ones. */
export function LegalDocument({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  return (
    <div className="container-page max-w-3xl py-12 sm:py-16">
      <h1 className="type-page-title">{title}</h1>
      <p className="mt-5 flex items-start gap-3 rounded-xl border border-border bg-muted p-4 text-meta">
        <FileWarning className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span>
          <strong className="font-semibold">Draft demo text.</strong> Kasya is a demonstration with fictional listings and people. This page
          is a placeholder, not a legal agreement, and needs a lawyer's review before any real launch.
        </span>
      </p>
      <p className="mt-6 text-lead text-muted-foreground">{intro}</p>
      <div className="mt-10 space-y-9">
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className="type-subsection">{section.title}</h2>
            <div className="mt-2.5 space-y-3 text-body text-foreground/85">
              {section.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
