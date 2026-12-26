import { type Form, isTilted, perLine, piecesOf, type Shape, tilt } from "@meditime/client";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";

const paint: Record<Shape["as"], string> = { solid: "fill-current", faint: "fill-current opacity-20", line: "fill-none stroke-current stroke-[10]", score: "fill-none stroke-card stroke-[8]" };

/** What goes in a box of the pillbox, as it looks, and its number: whole pieces, then the part of the last one. */
export function PillIcons({ count, form = "tablet", bare }: { count: number; form?: Form; /** The picture alone, in a box too small for its number. */ bare?: boolean }) {
  const format = useFormat();
  const pieces = piecesOf(count, form), number = format.tablets(count);
  const label = <span className="sr-only">{format.quantity(count, form)}</span>;
  if (!pieces) {
    return (
      <span className="flex min-w-0 max-w-full flex-col items-center text-center">
        {label}
        <strong aria-hidden className="text-2xl leading-tight sm:text-3xl">{number}</strong>
        <span aria-hidden className="max-w-full text-xs leading-tight hyphens-auto break-words text-muted-foreground sm:text-sm">{format.quantity(count, form).replace(number, "").trim()}</span>
      </span>
    );
  }
  const { length } = pieces.shapes, columns = perLine(length);
  return (
    <span className="flex size-full min-h-0 flex-col items-center justify-center">
      {label}
      <span aria-hidden className="flex min-h-0 w-full flex-1 justify-center text-[#0d6efd]">
        {/* As wide as its lines need for the height there is: four are two and two, in a small box too. */}
        <span className={cn("flex h-full max-w-full flex-wrap content-center items-center justify-center", columns === 1 ? "aspect-square" : columns === 3 ? "aspect-[3/2]" : length === 2 ? "aspect-[2/1]" : "aspect-square")}>
          {pieces.shapes.map((shapes, index) => (
            <svg key={index} viewBox="0 0 160 160" className={columns === 1 ? "w-full" : columns === 2 ? "w-1/2" : "w-1/3"}>
              <g transform={isTilted(form) ? tilt : undefined}>{shapes.map((shape, at) => <path key={at} d={shape.d} className={paint[shape.as]} />)}</g>
            </svg>
          ))}
        </span>
      </span>
      {!bare && <strong aria-hidden className={cn("leading-tight", pieces.many ? "text-xl sm:text-2xl" : "text-base sm:text-lg")}>{pieces.many ? `× ${number}` : number}</strong>}
    </span>
  );
}
