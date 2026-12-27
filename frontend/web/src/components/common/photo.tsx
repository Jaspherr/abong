import { ImageOff } from "lucide-react"
import { useState, type CSSProperties, type ImgHTMLAttributes } from "react"
import { photoSrcSet } from "@/lib/photo-sizes"
import { cn } from "@/lib/utils"

interface PhotoProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "alt"> {
  src?: string
  alt: string
  /** Eager-load above-the-fold images only. Give these `sizes` too: only lazy images can work out their own. */
  priority?: boolean
  className?: string
  imgClassName?: string
  /** For the frame around the image, such as a view transition's name. */
  frameStyle?: CSSProperties
  /** While the nearest `group` is hovered, the photo zooms slightly and shifts 4px inside its frame. */
  hoverZoom?: boolean
}

/** Image with a calm placeholder while loading and a fallback when the file is missing. */
export function Photo({ src, alt, priority, sizes = "100vw", className, imgClassName, frameStyle, hoverZoom, ...rest }: PhotoProps) {
  const [state, setState] = useState<"loading" | "loaded" | "error">(src ? "loading" : "error")
  const [shownSrc, setShownSrc] = useState(src)
  // Reused instances (e.g. the map preview card) must not keep the previous image's state.
  if (src !== shownSrc) {
    setShownSrc(src)
    setState(src ? "loading" : "error")
  }

  return (
    <div style={frameStyle} data-photo={state} className={cn("relative overflow-hidden bg-muted", className)}>
      {state !== "error" && src && (
        <img
          // Before src, so the browser never starts on the full size first.
          sizes={priority ? sizes : `auto, ${sizes}`}
          srcSet={photoSrcSet(src)}
          src={src}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          onLoad={() => setState("loaded")}
          onError={() => setState("error")}
          className={cn(
            "size-full object-cover transition-[opacity,scale,translate,filter] duration-400",
            state === "loaded" ? "opacity-100" : "opacity-0",
            // 4px taller than its frame on both sides, so the shift never shows what's behind it.
            hoverZoom && "absolute inset-x-0 -top-1 h-[calc(100%+0.5rem)] motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:scale-[1.03]",
            imgClassName,
          )}
          {...rest}
        />
      )}
      {state === "loading" && <div className="absolute inset-0 animate-pulse bg-muted" aria-hidden="true" />}
      {state === "error" && (
        <div className="absolute inset-0 grid place-items-center text-muted-foreground" role="img" aria-label={alt}>
          <ImageOff className="size-6 opacity-60" aria-hidden="true" />
        </div>
      )}
    </div>
  )
}
