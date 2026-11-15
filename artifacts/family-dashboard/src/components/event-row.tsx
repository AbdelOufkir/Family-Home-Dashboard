import { MapPin } from "lucide-react";
import type { FamilyEvent, Member } from "@workspace/api-client-react";
import { fmtTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { MemberChip } from "./bits";

export function EventRow({
  event,
  member,
  tz,
  onClick,
  large,
}: {
  event: FamilyEvent;
  member?: Member;
  tz: string;
  onClick?: () => void;
  large?: boolean;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      className={cn(
        "group flex w-full items-stretch gap-4 rounded-xl text-left transition-all",
        onClick && "hover:bg-muted/60 active:scale-[0.995]",
        large ? "px-3 py-3" : "px-2 py-2.5",
      )}
      data-testid={`row-event-${event.id}`}
    >
      <div className={cn("w-20 shrink-0 font-mono tnum text-muted-foreground", large ? "text-xl" : "text-sm")}>
        {event.allDay ? (
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">All day</span>
        ) : (
          <>
            <div className="text-foreground">{fmtTime(event.startAt, tz)}</div>
            <div className="text-xs">{fmtTime(event.endAt, tz)}</div>
          </>
        )}
      </div>
      <span className="w-1 shrink-0 rounded-full" style={{ background: member?.color ?? "hsl(var(--chart-2))" }} />
      <div className="min-w-0 flex-1">
        <div className={cn("font-semibold leading-snug", large ? "text-2xl" : "text-base")}>{event.title}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <MemberChip member={member} />
          {event.location && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="h-3 w-3" />
              {event.location}
            </span>
          )}
          {event.source && event.source !== "manual" && (
            <span className="rounded-full border border-border px-1.5 text-[0.65rem] uppercase tracking-wider text-muted-foreground">{event.source}</span>
          )}
        </div>
      </div>
    </Comp>
  );
}
