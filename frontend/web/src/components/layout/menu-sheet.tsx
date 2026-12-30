import { Menu, Plus } from "lucide-react"
import { useState } from "react"
import { Link, NavLink } from "react-router"
import { Logo } from "@/components/common/logo"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { PATHS } from "@/constants/app"
import { ROLE_LABELS } from "@/constants/status"
import { useAuth } from "@/features/auth/auth-context"
import { PersonAvatar } from "@/features/profile/person-avatar"
import { cn } from "@/lib/utils"
import type { SiteNavGroup, SiteNavItem } from "./use-site-nav"

export function NavCount({ item, className }: { item: SiteNavItem; className?: string }) {
  if (!item.count) return null
  return (
    <span
      className={cn(
        "grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-caption leading-none font-semibold text-primary-foreground tabular",
        className,
      )}
    >
      {item.count}
      <span className="sr-only"> {item.countLabel}</span>
    </span>
  )
}

function MobileNavLink({ item, onNavigate }: { item: SiteNavItem; onNavigate: () => void }) {
  const Icon = item.icon
  const base = "flex h-11 items-center gap-3 rounded-lg px-3 text-body font-medium transition-colors"
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) => cn(base, isActive ? "bg-muted font-semibold" : "hover:bg-muted")}
    >
      <Icon className="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="flex-1 truncate">{item.label}</span>
      <NavCount item={item} className="h-5 min-w-5 text-caption" />
    </NavLink>
  )
}

/** The menu button and its sheet: every link the header has no room for, and signing in. */
export function MenuSheet({ groups, className }: { groups: SiteNavGroup[]; /** For the button that opens it. */ className?: string }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className={className} aria-label="Open menu">
          <Menu aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-[min(20rem,88vw)] flex-col gap-0">
        <SheetHeader className="border-b border-border">
          {user ? (
            <div className="flex items-center gap-3 pr-8">
              <PersonAvatar userId={user.id} name={user.name} className="size-10" />
              <div className="min-w-0">
                <SheetTitle className="truncate text-base">{user.name}</SheetTitle>
                <SheetDescription className="truncate">{ROLE_LABELS[user.role]} account</SheetDescription>
              </div>
            </div>
          ) : (
            <>
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SheetDescription className="sr-only">Site navigation</SheetDescription>
              <Logo />
            </>
          )}
        </SheetHeader>

        <nav aria-label="Mobile" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groups.map((group) => (
            <div key={group.id} className="space-y-0.5">
              {groups.length > 1 && <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>}
              {group.items.map((item) => (
                <MobileNavLink key={item.to} item={item} onNavigate={close} />
              ))}
            </div>
          ))}
        </nav>

        {(!user || user.role === "landlord") && (
          <div className="grid gap-2 border-t border-border p-4">
            {user ? (
              <Button asChild size="lg">
                <Link to={PATHS.landlord.newProperty} onClick={close}>
                  <Plus aria-hidden="true" />
                  Add property
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild size="lg">
                  <Link to={PATHS.register} onClick={close}>
                    Create account
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link to={PATHS.login} onClick={close}>
                    Sign in
                  </Link>
                </Button>
              </>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
