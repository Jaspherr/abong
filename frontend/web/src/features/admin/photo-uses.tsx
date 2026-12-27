import { Link } from "react-router"
import { PATHS } from "@/constants/app"
import { LISTING_STATUS } from "@/constants/status"
import type { PhotoUse } from "@/lib/photo-uses"

const SHOWN = 3

/** Which of a listing's photos turn up in other listings, so a borrowed photo can be questioned. */
export function PhotoUses({ uses, sample }: { uses: PhotoUse[]; sample: boolean }) {
  return (
    <section aria-label="Photos used elsewhere" className="space-y-2 rounded-lg border border-border p-3 text-sm">
      {uses.length === 0 ? (
        <p>No other listing uses these photos.</p>
      ) : (
        <ul className="space-y-2">
          {uses.map(({ photo, listings }) => (
            <li key={photo}>
              <span className="font-medium">Photo {photo}</span> is also used by{" "}
              {listings.slice(0, SHOWN).map((other, index) => (
                <span key={other.id}>
                  {index > 0 && "; "}
                  <Link
                    to={`${PATHS.admin.listings}?review=${other.id}`}
                    className="font-medium text-primary underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-current"
                  >
                    {other.name}
                  </Link>{" "}
                  <span className="text-muted-foreground">
                    ({other.sameLandlord ? "the same landlord" : "a different landlord"}, {LISTING_STATUS[other.status].label.toLowerCase()})
                  </span>
                </span>
              ))}
              {listings.length > SHOWN && ` and ${listings.length - SHOWN} more`}.
            </li>
          ))}
        </ul>
      )}
      <p className="text-meta text-muted-foreground">
        {sample && uses.length > 0 ? "Sample photos repeat across this demo, so matches on them are expected. " : ""}
        Only exact copies are found, not cropped or edited ones.
      </p>
    </section>
  )
}
