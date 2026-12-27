import {
  Check,
  Expand,
  List,
  Map as MapIcon,
  Minimize2,
  SearchX,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import { EmptyState, ErrorState } from "@/components/feedback/states";
import { ListingGridSkeleton } from "@/components/feedback/skeletons";
import { MapView } from "@/components/maps/map-view";
import { MIN_ZOOM, type MapMarker } from "@/components/maps/types";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SORT_OPTIONS } from "@/constants/listing";
import { ActiveFilters } from "@/features/discovery/active-filters";
import { FiltersSheet } from "@/features/discovery/filters-sheet";
import { MyPlacePicker } from "@/features/discovery/my-place";
import { useMyPlace } from "@/features/discovery/use-my-place";
import { PlaceCombobox } from "@/features/discovery/place-combobox";
import {
  placeFromFilters,
  placeToFilters,
} from "@/features/discovery/place-filters";
import { countRefinements, searchUrl } from "@/features/discovery/search-params";
import { useSearchFilters } from "@/features/discovery/use-search-filters";
import { SaveSearchButton } from "@/features/favorites/saved-searches";
import { ListingCard } from "@/features/listings/listing-card";
import { ListingMiniCard } from "@/features/listings/listing-mini-card";
import { useSearchListings } from "@/features/listings/queries";
import { walksFrom } from "@/features/listings/walks";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { useListMotion } from "@/hooks/use-list-motion";
import { useIsDesktop } from "@/hooks/use-media-query";
import { formatPesoShort, pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { places } from "@/services";
import type { SearchFilters, SortKey } from "@/types";

type MobileView = "list" | "map";

function resultsHeading(filters: SearchFilters, anchorLabel?: string) {
  if (anchorLabel) return `near ${anchorLabel}`;
  return `in ${placeFromFilters(filters)?.label ?? "Pangasinan"}`;
}

function QuickFilter({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5",
        "text-xs font-medium transition-colors duration-200",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        active
          ? "border-foreground bg-foreground text-background"
          : "border-border bg-card text-foreground hover:border-foreground/40 hover:bg-muted",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-3.5 place-items-center rounded-full border",
          active
            ? "border-background/70 bg-background text-foreground"
            : "border-muted-foreground/50",
        )}
      >
        {active && <Check className="size-2.5" strokeWidth={2.5} />}
      </span>
      {children}
    </button>
  );
}

function SearchPage() {
  const { filters, update, replaceAll } = useSearchFilters();
  const { data, isPending, isError, isFetching, refetch } =
    useSearchListings(filters);
  const isDesktop = useIsDesktop();
  const { place: myPlace } = useMyPlace();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<MobileView>("list");
  const [mapExpanded, setMapExpanded] = useState(false);
  const [walksDrawn, setWalksDrawn] = useState(0);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const listRef = useListMotion<HTMLUListElement>(
    data?.listings.map((listing) => listing.id).join() ?? "",
  );

  const anchor = useMemo(
    () => (filters.near ? places.anchor(filters.near) : undefined),
    [filters.near],
  );
  const town = filters.location
    ? places.municipality(filters.location)
    : undefined;
  const locationHeading = resultsHeading(filters, anchor?.label);
  useDocumentTitle(`Places to rent ${locationHeading}`);

  const listings = data?.listings ?? [];
  const total = data?.total ?? 0;
  const refinementCount = countRefinements(filters);

  const mySlug = myPlace?.slug;
  const start = useMemo(
    () => anchor ?? (mySlug ? places.anchor(mySlug) : undefined),
    [anchor, mySlug],
  );
  const walks = useMemo(
    () => walksFrom(start, data?.listings ?? []),
    [start, data],
  );
  // The renter's own campus joins the map only when something is a walk from it, so it can't pull the map away.
  const mapStart = anchor ?? (walks.length > 0 ? start : undefined);

  const markers = useMemo<MapMarker[]>(() => {
    const items: MapMarker[] = (data?.listings ?? []).map((listing) => ({
      id: listing.id,
      kind: "listing",
      position: listing.coordinates,
      label: formatPesoShort(listing.priceFrom),
      price: listing.priceFrom,
      title: `${listing.name}, from ${formatPesoShort(listing.priceFrom)}`,
      verified: listing.isVerified,
    }));

    if (mapStart) {
      items.push({
        // Named, so the dot moves when another campus is chosen.
        id: `anchor:${mapStart.label}`,
        kind: "place",
        position: mapStart.coordinates,
        title: mapStart.label,
      });
    }
    return items;
  }, [data, mapStart]);

  const selectedListing = listings.find((listing) => listing.id === activeId);
  const visibleActiveId = selectedListing ? activeId : null;
  const showMap = isDesktop || mobileView === "map";

  const focusCard = (id: string) => {
    setActiveId(id);
    if (isDesktop) {
      cardRefs.current.get(id)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  };

  const clearFilters = () => {
    replaceAll(
      refinementCount > 0
        ? {
            location: filters.location,
            barangay: filters.barangay,
            near: filters.near,
          }
        : {},
    );
  };

  return (
    <div className="min-h-[calc(100svh-var(--header-height))] bg-background">
      {/* SEARCH TOOLBAR */}
      <div className="sticky top-(--header-height) z-30 border-b border-border bg-background/95 backdrop-blur-lg">
        <div className="flex min-h-16 min-w-0 items-center gap-2 px-4 py-2 sm:gap-3 sm:px-6 lg:px-8">
          <div className="min-w-0 flex-1 md:max-w-[24rem]">
            <PlaceCombobox
              className="w-full"
              value={placeFromFilters(filters)}
              onChange={(place) =>
                update({ ...placeToFilters(place), sort: undefined })
              }
              placeholder="Search a town or school"
            />
          </div>

          <FiltersSheet filters={filters} onApply={replaceAll} />

          {/* A search around a place already measures from it. */}
          {isDesktop && !anchor && <MyPlacePicker className="w-60 shrink-0" />}

          <div className="ml-1 hidden items-center gap-2 border-l border-border pl-3 lg:flex">
            <QuickFilter
              active={Boolean(filters.availableNow)}
              onClick={() =>
                update({ availableNow: !filters.availableNow || undefined })
              }
            >
              Available now
            </QuickFilter>
            <QuickFilter
              active={Boolean(filters.verifiedOnly)}
              onClick={() =>
                update({ verifiedOnly: !filters.verifiedOnly || undefined })
              }
            >
              Verified only
            </QuickFilter>
          </div>
        </div>
      </div>

      {/* RESULTS AND MAP */}

      <div
        className={cn(
          "lg:grid lg:transition-[grid-template-columns] lg:duration-300",
          mapExpanded
            ? "lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] 2xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"
            : "lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] 2xl:grid-cols-[minmax(0,1.5fr)_minmax(0,0.8fr)]",
        )}
      >
        {/* RESULTS COLUMN */}
        <section
          className={cn(
            "min-w-0 px-4 pb-28 pt-5 sm:px-6 lg:px-7 lg:pb-10 xl:px-9",
            !isDesktop && mobileView === "map" && "hidden",
          )}
          aria-labelledby="search-results-title"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-4">
            <h1
              id="search-results-title"
              tabIndex={-1}
              aria-live="polite"
              // A set starting width, so a longer heading arriving can't push the buttons onto a second line.
              className="min-w-0 flex-1 basis-64 type-section-title outline-none"
            >
              {isPending ? (
                <>
                  Places {locationHeading}
                  {/* Room for the count, so the heading keeps its lines when it arrives. */}
                  <span className="invisible" aria-hidden="true">
                    {" "}
                    00
                  </span>
                </>
              ) : isError ? (
                "Explore places to rent"
              ) : (
                `${pluralize(total, "place")} ${locationHeading}`
              )}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <SaveSearchButton filters={filters} />
              <label htmlFor="search-sort" className="sr-only">
                Sort places
              </label>
              <Select
                value={filters.sort ?? (anchor ? "distance" : "recommended")}
                onValueChange={(value) => update({ sort: value as SortKey })}
              >
                <SelectTrigger
                  id="search-sort"
                  className="h-9 w-46 rounded-lg border-border bg-card text-xs font-medium"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  {(Object.keys(SORT_OPTIONS) as SortKey[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {/* With no place chosen, each listing is measured from the school closest to it. */}
                      {key === "distance" && !anchor && !myPlace
                        ? "Nearest to a school"
                        : SORT_OPTIONS[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {!isDesktop && !anchor && <MyPlacePicker className="mb-4" />}

          <ActiveFilters filters={filters} onChange={update} emptyFocusId="search-results-title" />

          {/* RESULT LISTINGS */}
          <div>
            <p className="sr-only" role="status">
              {isFetching && !isPending ? "Updating results…" : ""}
            </p>

            {isPending ? (
              <ListingGridSkeleton count={6} className="sm:grid-cols-2" />
            ) : isError ? (
              <ErrorState
                title="Search results didn't load"
                onRetry={() => refetch()}
              />
            ) : total === 0 ? (
              <EmptyState
                icon={SearchX}
                title="No places match your search"
                description={
                  refinementCount > 0
                    ? "Try removing a filter or widening your budget."
                    : "There are no listings here yet. Try another town in Pangasinan."
                }
                action={
                  <>
                    <Button variant="outline" onClick={clearFilters}>
                      {refinementCount > 0
                        ? "Clear filters"
                        : "Search all of Pangasinan"}
                    </Button>
                    {town &&
                      places.nearbyTowns(town.id).map((nearby) => (
                        <Button key={nearby.id} variant="ghost" asChild>
                          <Link
                            to={searchUrl({
                              ...filters,
                              location: nearby.slug,
                              barangay: undefined,
                            })}
                          >
                            Try {nearby.name}
                          </Link>
                        </Button>
                      ))}
                  </>
                }
              />
            ) : (
              <ul
                ref={listRef}
                aria-label="Rental search results"
                className={cn(
                  "relative grid grid-cols-1 gap-x-4 gap-y-6",
                  "sm:grid-cols-2",
                  mapExpanded
                    ? "lg:grid-cols-1 xl:grid-cols-2"
                    : "2xl:grid-cols-3",
                  "transition-opacity duration-200",
                  isFetching && "opacity-60",
                )}
              >
                {listings.map((listing, index) => (
                  <li
                    key={listing.id}
                    className="min-w-0 scroll-mt-28"
                    ref={(element) => {
                      if (element) cardRefs.current.set(listing.id, element);
                      else cardRefs.current.delete(listing.id);
                    }}
                  >
                    <ListingCard
                      listing={listing}
                      active={visibleActiveId === listing.id}
                      priority={index < 2}
                      onHover={isDesktop ? setActiveId : undefined}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!isPending && !isError && total > 0 && (
            <p className="mt-8 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
              Distances are straight-line estimates
              {anchor ? ` from ${anchor.label}` : ""}, for comparison only.
            </p>
          )}
        </section>

        {/* MAP COLUMN */}
        {showMap && (
          <aside
            aria-label="Rental locations map"
            className={cn(
              "min-w-0 overflow-hidden bg-muted",
              isDesktop
                ? "sticky top-[calc(var(--header-height)+4rem)] h-[calc(100svh-var(--header-height)-4rem)] self-start border-l border-border"
                : "fixed inset-x-0 bottom-0 top-[calc(var(--header-height)+4rem)] z-10",
            )}
          >
            <MapView
              label="Map of search results"
              markers={markers}
              walks={walks}
              center={anchor?.coordinates ?? town?.coordinates}
              zoom={anchor || town ? 13 : MIN_ZOOM}
              activeId={visibleActiveId}
              onMarkerClick={focusCard}
              onMarkerHover={isDesktop ? setActiveId : undefined}
              onWalksDrawn={setWalksDrawn}
              className="size-full"
            />

            {walksDrawn > 0 && (
              <p className="pointer-events-none absolute top-3 right-3 z-[600] max-w-56 rounded-md bg-card/95 px-2 py-1 text-caption text-muted-foreground lg:top-auto lg:right-auto lg:bottom-3 lg:left-3">
                Dotted lines: walks from {start?.label}, with a mark every 5
                minutes. Straight-line estimates, not routes.
              </p>
            )}

            {isDesktop && (
              <button
                type="button"
                aria-pressed={mapExpanded}
                aria-label={mapExpanded ? "Reduce map size" : "Expand map"}
                title={mapExpanded ? "Reduce map size" : "Expand map"}
                onClick={() => setMapExpanded((expanded) => !expanded)}
                className="absolute right-5 top-5 z-[600] grid size-10 place-items-center rounded-xl border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {mapExpanded ? (
                  <Minimize2 className="size-4" aria-hidden="true" />
                ) : (
                  <Expand className="size-4" aria-hidden="true" />
                )}
              </button>
            )}

            {!isDesktop && selectedListing && (
              <div className="absolute inset-x-3 bottom-20 z-[600] sm:inset-x-6">
                <ListingMiniCard
                  listing={selectedListing}
                  onClose={() => setActiveId(null)}
                />
              </div>
            )}
          </aside>
        )}
      </div>

      {/* MOBILE MAP/LIST SWITCH */}
      {!isDesktop && (
        <Button
          type="button"
          onClick={() =>
            setMobileView((current) => (current === "list" ? "map" : "list"))
          }
          aria-label={
            mobileView === "list" ? "Show rental map" : "Show rental results"
          }
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-1/2 z-30 h-12 -translate-x-1/2 gap-2.5 rounded-full bg-ink px-6 text-sm font-semibold text-white shadow-[0_12px_32px_-8px_rgba(0,0,0,0.35)] hover:bg-ink/90"
        >
          {mobileView === "list" ? (
            <>
              <MapIcon className="size-4" aria-hidden="true" /> Show map
            </>
          ) : (
            <>
              <List className="size-4" aria-hidden="true" /> Show results
            </>
          )}
        </Button>
      )}
    </div>
  );
}

export { SearchPage as Component };
