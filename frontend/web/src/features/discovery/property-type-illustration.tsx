import { useEffect, useRef } from "react";
import { useMediaQuery } from "@/hooks/use-media-query";
import { PROPERTY_TYPE_ORDER } from "@/constants/listing";
import { LitWindows, TypeLines } from "@/features/listings/type-drawings";
import { cn } from "@/lib/utils";
import type { PropertyType } from "@/types";
import { AssemblyStage } from "./line-assembly";
import type { ShowcaseDirection } from "./use-idle-showcase";

/**
 * Line drawing of the chosen property type. Every drawing stays mounted in one grid cell,
 * so the panel can't resize between types.
 *
 * With motion allowed, each drawing is built line by line: the pieces gather from all
 * around and lock into place, and the previous drawing comes apart as the next one forms
 * (see `line-assembly.ts`). The pieces live in a layer React never renders into, so a
 * build costs no renders. `direction` (1 forward, -1 back) sets which side the new pieces
 * gather from and the old ones leave toward.
 *
 * Once a drawing is whole, one of its windows lights for each open slot in `open`.
 *
 * With reduced motion, the original drawings simply swap, and `gentle` softens changes
 * nobody asked for.
 */
export function PropertyTypeIllustration({
  type,
  gentle,
  direction = 1,
  open,
  className,
}: {
  type: PropertyType;
  gentle?: boolean;
  direction?: ShowcaseDirection;
  /** Open slots for each type, once they're known. */
  open?: Record<PropertyType, { open: number }>;
  className?: string;
}) {
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const animated = !reducedMotion;
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<AssemblyStage | null>(null);

  useEffect(() => {
    if (!animated || !rootRef.current) return;
    const stage = new AssemblyStage(rootRef.current);
    stageRef.current = stage;
    return () => {
      stage.destroy();
      stageRef.current = null;
    };
  }, [animated]);

  // Declared after the stage's effect, so on mount the stage exists by the time this runs.
  useEffect(() => {
    stageRef.current?.show(type, direction);
  }, [animated, type, direction]);

  return (
    <div
      ref={rootRef}
      data-assembly={animated ? "lines" : "static"}
      className={cn("grid text-foreground", className)}
      aria-hidden="true"
    >
      {PROPERTY_TYPE_ORDER.map((option) => {
        const active = option === type;

        return (
          <svg
            key={option}
            data-property-illustration={option}
            data-active={active}
            // With motion, the stage sets this once the drawing is whole.
            data-lit={animated ? undefined : ""}
            viewBox="0 0 520 350"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={cn(
              "group/drawing h-auto w-full overflow-visible [grid-area:1/1]",
              !animated && [
                "transition-opacity duration-300 ease-soft",
                active ? "opacity-100" : "opacity-0",
                active && gentle && "delay-200 duration-700",
              ],
            )}
          >
            {open && <LitWindows type={option} open={open[option].open} />}
            {/* One opacity for the whole drawing, so lines that cross or meet don't darken where they overlap. */}
            <g
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.6"
            >
              {/* The original drawing: shown as is without motion, and the blueprint the pieces are cut from. */}
              <g data-drawing-source="" visibility={animated ? "hidden" : undefined}>
                <TypeLines type={option} />
              </g>
              {animated && <g data-drawing-layer="" />}
            </g>
          </svg>
        );
      })}
    </div>
  );
}
