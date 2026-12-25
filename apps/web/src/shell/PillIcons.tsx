import type { Form } from "@meditime/client";
import { useFormat } from "@/lib/format";

const drawn = [0.25, 0.5, 0.75];

/**
 * Tablets as they look in the box: whole ones, then the part of the last one. Beyond four, one and its number.
 * What is neither a tablet nor a capsule has no picture: its quantity is written.
 */
export function PillIcons({ count, form = "tablet" }: { count: number; form?: Form }) {
  const format = useFormat();
  if (form !== "tablet" && form !== "capsule") return <strong className="text-center text-xl leading-tight break-words">{format.amount(count, form)}</strong>;
  const part = Math.round((count % 1) * 100) / 100;
  const pills = [...Array<number>(Math.floor(count)).fill(1), ...(part ? [part] : [])];
  const picture = (size: number) => `/icons/pills/${size.toFixed(2)}_pills.svg`;
  if (pills.length > 4 || (part && !drawn.includes(part))) {
    return <span className="flex flex-col items-center gap-1"><img src={picture(1)} alt="" className="size-1/2" /><strong className="text-xl">{format.tablets(count)}</strong></span>;
  }
  return (
    <span className="flex size-full flex-wrap content-center items-center justify-center">
      {pills.map((size, i) => <img key={i} src={picture(size)} alt="" className={pills.length === 1 ? "size-[85%]" : "size-1/2"} />)}
      <span className="sr-only">{format.amount(count, form)}</span>
    </span>
  );
}
