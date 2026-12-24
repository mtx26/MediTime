import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

/** Accounts opened from an e-mailed link have no name yet. */
export const nameOf = (person: { name: string | null; email: string }) => person.name || person.email.split("@")[0];

export function PersonAvatar({ person, className }: { person: { name: string | null; email: string; image?: string | null }; className?: string }) {
  const initials = nameOf(person).split(/[\s._-]+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("");
  return (
    <Avatar className={cn("size-8", className)}>
      <AvatarImage src={person.image ?? undefined} alt="" />
      <AvatarFallback className="bg-secondary text-xs font-bold text-secondary-foreground">{initials}</AvatarFallback>
    </Avatar>
  );
}
