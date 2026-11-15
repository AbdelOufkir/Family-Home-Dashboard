import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import {
  useCreateAssignment,
  useUpdateAssignment,
  useDeleteAssignment,
  useCreateEvent,
  useUpdateEvent,
  useDeleteEvent,
  useCreateMember,
  useUpdateMember,
  useDeleteMember,
} from "@workspace/api-client-react";
import type { Assignment, AssignmentInputKind, FamilyEvent, Member, MemberInputRole } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useInvalidate, useTz, errMsg } from "@/hooks/use-family";
import { useToast } from "@/hooks/use-toast";
import { fromZonedInput, toZonedInput } from "@/lib/time";
import { ConfirmDelete } from "./confirm-delete";

function Field({ label, children, error }: { label: string; children: ReactNode; error?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function Shell({
  open,
  onOpenChange,
  title,
  desc,
  children,
  onSubmit,
  pending,
  deleteSlot,
  submitLabel,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  desc: string;
  children: ReactNode;
  onSubmit: (e: FormEvent) => void;
  pending: boolean;
  deleteSlot?: ReactNode;
  submitLabel: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-normal">{title}</DialogTitle>
          <DialogDescription>{desc}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          {children}
          <div className="flex items-center justify-between gap-2 pt-2">
            <div>{deleteSlot}</div>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} data-testid="button-cancel">
                Cancel
              </Button>
              <Button type="submit" disabled={pending} className="min-w-24" data-testid="button-save">
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : submitLabel}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MemberSelect({ members, value, onChange, allowNone }: { members: Member[]; value: string; onChange: (v: string) => void; allowNone?: boolean }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger data-testid="select-member">
        <SelectValue placeholder="Choose someone" />
      </SelectTrigger>
      <SelectContent>
        {allowNone && <SelectItem value="none">Whole family</SelectItem>}
        {members.map((m) => (
          <SelectItem key={m.id} value={String(m.id)}>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} />
              {m.name}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/* ---------- Event ---------- */
export function EventDialog({
  open,
  onOpenChange,
  event,
  members,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  event?: FamilyEvent | null;
  members: Member[];
  defaultDate: string;
}) {
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const del = useDeleteEvent();
  const tz = useTz();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [date, setDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [memberId, setMemberId] = useState("none");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (event) {
      setTitle(event.title);
      setAllDay(event.allDay);
      setDate(event.startAt.slice(0, 10));
      setEndDate(event.endAt.slice(0, 10));
      setStart(toZonedInput(event.startAt, tz));
      setEnd(toZonedInput(event.endAt, tz));
      setMemberId(event.memberId == null ? "none" : String(event.memberId));
      setLocation(event.location);
      setNotes(event.notes);
    } else {
      setTitle("");
      setAllDay(false);
      setDate(defaultDate);
      setEndDate(defaultDate);
      setStart(`${defaultDate}T17:00`);
      setEnd(`${defaultDate}T18:00`);
      setMemberId("none");
      setLocation("");
      setNotes("");
    }
  }, [open, event, defaultDate, tz]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError("Give the event a title.");
    let startAt: string, endAt: string;
    if (allDay) {
      if (!date) return setError("Pick a date.");
      const last = endDate && endDate >= date ? endDate : date;
      startAt = `${date}T00:00:00.000Z`;
      endAt = `${last}T23:59:59.000Z`;
    } else {
      if (!start || !end) return setError("Pick start and end times.");
      startAt = fromZonedInput(start, tz);
      endAt = fromZonedInput(end, tz);
      if (endAt < startAt) return setError("End must be after start.");
    }
    const data = { title: title.trim(), startAt, endAt, allDay, memberId: memberId === "none" ? null : Number(memberId), location: location.trim(), notes: notes.trim() };
    const opts = {
      onSuccess: () => {
        invalidate(["events"]);
        toast({ title: event ? "Event updated" : "Event added", description: data.title });
        onOpenChange(false);
      },
      onError: (err: unknown) => setError(errMsg(err)),
    };
    if (event) update.mutate({ id: event.id, data }, opts);
    else create.mutate({ data }, opts);
  };

  return (
    <Shell
      open={open}
      onOpenChange={onOpenChange}
      title={event ? "Edit event" : "New event"}
      desc="Shared with the whole household calendar."
      onSubmit={submit}
      pending={create.isPending || update.isPending}
      submitLabel={event ? "Save" : "Add event"}
      deleteSlot={
        event && (
          <ConfirmDelete
            label={event.title}
            iconOnly={false}
            testId={`button-delete-event-${event.id}`}
            onConfirm={() =>
              del.mutate(
                { id: event.id },
                {
                  onSuccess: () => {
                    invalidate(["events"]);
                    toast({ title: "Event deleted" });
                    onOpenChange(false);
                  },
                  onError: (err) => setError(errMsg(err)),
                },
              )
            }
          />
        )
      }
    >
      <Field label="Title">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Jumu'ah at the masjid" data-testid="input-event-title" />
      </Field>
      <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2.5">
        <Label htmlFor="allday">All-day</Label>
        <Switch id="allday" checked={allDay} onCheckedChange={setAllDay} data-testid="switch-allday" />
      </div>
      {allDay ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} data-testid="input-event-date" />
          </Field>
          <Field label="Until">
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} data-testid="input-event-enddate" />
          </Field>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Starts">
            <Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} data-testid="input-event-start" />
          </Field>
          <Field label="Ends">
            <Input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} data-testid="input-event-end" />
          </Field>
          <p className="text-xs text-muted-foreground sm:col-span-2" data-testid="text-tz-hint">
            Times are in the household timezone: <span className="font-semibold text-foreground">{tz}</span>
          </p>
        </div>
      )}
      <Field label="For">
        <MemberSelect members={members} value={memberId} onChange={setMemberId} allowNone />
      </Field>
      <Field label="Location">
        <Input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={200} data-testid="input-event-location" />
      </Field>
      <Field label="Notes">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} data-testid="input-event-notes" />
      </Field>
      {error && <p className="text-sm text-destructive" data-testid="text-form-error">{error}</p>}
    </Shell>
  );
}

/* ---------- Assignment ---------- */
const KINDS: AssignmentInputKind[] = ["homework", "quiz", "test", "project"];

export function AssignmentDialog({
  open,
  onOpenChange,
  assignment,
  members,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  assignment?: Assignment | null;
  members: Member[];
  defaultDate: string;
}) {
  const create = useCreateAssignment();
  const update = useUpdateAssignment();
  const del = useDeleteAssignment();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const kids = members.filter((m) => m.role === "child");
  const pool = kids.length ? kids : members;
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [memberId, setMemberId] = useState("");
  const [dueDate, setDueDate] = useState(defaultDate);
  const [kind, setKind] = useState<AssignmentInputKind>("homework");
  const [completed, setCompleted] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setTitle(assignment?.title ?? "");
    setSubject(assignment?.subject ?? "");
    setMemberId(assignment ? String(assignment.memberId) : pool[0] ? String(pool[0].id) : "");
    setDueDate(assignment?.dueDate ?? defaultDate);
    setKind(assignment?.kind ?? "homework");
    setCompleted(assignment?.completed ?? false);
    setNotes(assignment?.notes ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, assignment, defaultDate]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim()) return setError("Title and subject are required.");
    if (!memberId) return setError("Add a family member first, then assign this to them.");
    if (!dueDate) return setError("Pick a due date.");
    const data = { title: title.trim(), subject: subject.trim(), memberId: Number(memberId), dueDate, kind, completed, notes: notes.trim() };
    const opts = {
      onSuccess: () => {
        invalidate(["assignments"]);
        toast({ title: assignment ? "Assignment updated" : "Assignment added", description: data.title });
        onOpenChange(false);
      },
      onError: (err: unknown) => setError(errMsg(err)),
    };
    if (assignment) update.mutate({ id: assignment.id, data }, opts);
    else create.mutate({ data }, opts);
  };

  return (
    <Shell
      open={open}
      onOpenChange={onOpenChange}
      title={assignment ? "Edit schoolwork" : "New schoolwork"}
      desc="Homework, quizzes, tests and projects."
      onSubmit={submit}
      pending={create.isPending || update.isPending}
      submitLabel={assignment ? "Save" : "Add"}
      deleteSlot={
        assignment && (
          <ConfirmDelete
            label={assignment.title}
            iconOnly={false}
            testId={`button-delete-assignment-${assignment.id}`}
            onConfirm={() =>
              del.mutate(
                { id: assignment.id },
                {
                  onSuccess: () => {
                    invalidate(["assignments"]);
                    toast({ title: "Assignment deleted" });
                    onOpenChange(false);
                  },
                  onError: (err) => setError(errMsg(err)),
                },
              )
            }
          />
        )
      }
    >
      <Field label="Title">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Fractions worksheet, p. 42" data-testid="input-assignment-title" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Subject">
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={80} placeholder="Math" data-testid="input-assignment-subject" />
        </Field>
        <Field label="Kind">
          <Select value={kind} onValueChange={(v) => setKind(v as AssignmentInputKind)}>
            <SelectTrigger data-testid="select-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KINDS.map((k) => (
                <SelectItem key={k} value={k} className="capitalize">
                  {k}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Who">
          <MemberSelect members={members} value={memberId} onChange={setMemberId} />
        </Field>
        <Field label="Due">
          <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} data-testid="input-assignment-due" />
        </Field>
      </div>
      <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2.5">
        <Label htmlFor="done">Completed</Label>
        <Switch id="done" checked={completed} onCheckedChange={setCompleted} data-testid="switch-completed" />
      </div>
      <Field label="Notes">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} data-testid="input-assignment-notes" />
      </Field>
      {error && <p className="text-sm text-destructive" data-testid="text-form-error">{error}</p>}
    </Shell>
  );
}

/* ---------- Member ---------- */
const SWATCHES = ["#C9963A", "#2F8F83", "#3E5BA9", "#C2553F", "#8A5BA6", "#5E8C3A", "#B5487A", "#4A90B8"];

export function MemberDialog({ open, onOpenChange, member }: { open: boolean; onOpenChange: (o: boolean) => void; member?: Member | null }) {
  const create = useCreateMember();
  const update = useUpdateMember();
  const del = useDeleteMember();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [color, setColor] = useState(SWATCHES[0]);
  const [role, setRole] = useState<MemberInputRole>("child");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setName(member?.name ?? "");
    setColor(member?.color ?? SWATCHES[Math.floor(Math.random() * SWATCHES.length)]);
    setRole(member?.role ?? "child");
  }, [open, member]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Name is required.");
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return setError("Pick a color.");
    const data = { name: name.trim(), color: color.toUpperCase(), role };
    const opts = {
      onSuccess: () => {
        invalidate(["members"]);
        toast({ title: member ? "Member updated" : "Member added", description: data.name });
        onOpenChange(false);
      },
      onError: (err: unknown) => setError(errMsg(err)),
    };
    if (member) update.mutate({ id: member.id, data }, opts);
    else create.mutate({ data }, opts);
  };

  return (
    <Shell
      open={open}
      onOpenChange={onOpenChange}
      title={member ? `Edit ${member.name}` : "Add family member"}
      desc="Colors tag events and schoolwork across the dashboard."
      onSubmit={submit}
      pending={create.isPending || update.isPending}
      submitLabel={member ? "Save" : "Add"}
      deleteSlot={
        member && (
          <ConfirmDelete
            label={member.name}
            iconOnly={false}
            testId={`button-delete-member-${member.id}`}
            onConfirm={() =>
              del.mutate(
                { id: member.id },
                {
                  onSuccess: () => {
                    invalidate(["members", "assignments", "events"]);
                    toast({ title: "Member removed" });
                    onOpenChange(false);
                  },
                  onError: (err) => setError(errMsg(err)),
                },
              )
            }
          />
        )
      }
    >
      <Field label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Maryam" data-testid="input-member-name" />
      </Field>
      <Field label="Role">
        <div className="grid grid-cols-2 gap-2">
          {(["parent", "child"] as MemberInputRole[]).map((r) => (
            <button
              type="button"
              key={r}
              onClick={() => setRole(r)}
              className={`rounded-xl border px-3 py-2.5 text-sm font-semibold capitalize transition ${role === r ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:bg-muted"}`}
              data-testid={`button-role-${r}`}
            >
              {r}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Color">
        <div className="flex flex-wrap items-center gap-2">
          {SWATCHES.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setColor(c)}
              aria-label={c}
              className={`h-9 w-9 rounded-full transition-transform hover:scale-110 ${color.toUpperCase() === c ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""}`}
              style={{ background: c }}
              data-testid={`button-color-${c.slice(1)}`}
            />
          ))}
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 cursor-pointer rounded-lg border border-border bg-transparent" data-testid="input-member-color" />
        </div>
      </Field>
      {error && <p className="text-sm text-destructive" data-testid="text-form-error">{error}</p>}
    </Shell>
  );
}
