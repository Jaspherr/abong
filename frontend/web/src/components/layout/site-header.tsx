import { Heart } from "lucide-react"
import { Link, NavLink } from "react-router"
import { Logo } from "@/components/common/logo"
import { Button } from "@/components/ui/button"
import { PATHS } from "@/constants/app"
import { useAuth } from "@/features/auth/auth-context"
import { useFavoriteIds } from "@/features/favorites/use-favorites"
import { cn } from "@/lib/utils"
import { MenuSheet, NavCount } from "./menu-sheet"
import { useSiteNav, type SiteNavGroup, type SiteNavItem } from "./use-site-nav"
import { UserMenu } from "./user-menu"

function DesktopNavLink({ item }: { item: SiteNavItem }) {
  const base = "flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors"
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(base, isActive ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")
      }
    >
      {item.label}
      <NavCount item={item} />
    </NavLink>
  )
}

function DesktopNavGroup({ group, ariaLabel }: { group: SiteNavGroup; ariaLabel: string }) {
  return (
    <nav aria-label={ariaLabel} className="hidden items-center lg:flex">
      <ul className="flex items-center gap-0.5">
        {group.items
          .filter((item) => !item.compact)
          .map((item) => (
            <li key={item.to}>
              <DesktopNavLink item={item} />
            </li>
          ))}
      </ul>
    </nav>
  )
}

function SavedLink({ className }: { className?: string }) {
  const count = useFavoriteIds().size
  return (
    <Button variant="ghost" size="icon" asChild className={cn("relative", className)}>
      <Link to={PATHS.favorites} aria-label={`Saved places${count ? `, ${count} saved` : ""}`}>
        <Heart aria-hidden="true" />
        {count > 0 && (
          <span className="absolute top-1 right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-primary px-1 text-caption leading-none font-semibold text-primary-foreground tabular">
            {count}
          </span>
        )}
      </Link>
    </Button>
  )
}

export function SiteHeader({
  variant = "solid",
  accountLinks = true,
}: {
  variant?: "solid" | "plain"
  /** Off where the page has its own navigation for these links (the admin rail). The menu sheet always lists them. */
  accountLinks?: boolean
}) {
  const { user } = useAuth()
  const groups = useSiteNav()
  const browse = groups.find((group) => group.id === "browse")
  const account = groups.find((group) => group.id === "account")

  return (
    <header
      className={cn(
        "sticky top-0 z-40 h-(--header-height) border-b transition-colors print:hidden",
        variant === "solid" ? "border-border bg-card" : "border-transparent bg-background",
      )}
    >
      <div className="container-page flex h-full items-center gap-6">
        {/* Landlords' and admins' home is their workspace; "Find a place" still takes them to the marketplace. */}
        <Logo to={user?.role === "landlord" ? PATHS.landlord.dashboard : user?.role === "admin" ? PATHS.admin.overview : undefined} />

        {browse && <DesktopNavGroup group={browse} ariaLabel="Main" />}

        <div className="ml-auto flex items-center gap-1.5">
          {!user && <SavedLink />}
          {account && accountLinks && <DesktopNavGroup group={account} ariaLabel={account.label} />}
          {user?.role === "renter" && <SavedLink className="lg:hidden" />}

          {user ? (
            <UserMenu />
          ) : (
            <div className="hidden items-center gap-1.5 sm:flex">
              <Button variant="ghost" asChild>
                <Link to={PATHS.login}>Sign in</Link>
              </Button>
              <Button asChild>
                <Link to={PATHS.register}>Create account</Link>
              </Button>
            </div>
          )}

          <MenuSheet groups={groups} className="lg:hidden" />
        </div>
      </div>
    </header>
  )
}
