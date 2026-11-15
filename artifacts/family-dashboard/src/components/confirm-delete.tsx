import { useState } from "react";
import { Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function ConfirmDelete({ label, onConfirm, testId, iconOnly = true }: { label: string; onConfirm: () => void; testId: string; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <button
          aria-label={`Delete ${label}`}
          className="inline-flex items-center gap-1.5 rounded-lg p-2 text-sm text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
          data-testid={testId}
        >
          <Trash2 className="h-4 w-4" />
          {!iconOnly && "Delete"}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-2xl font-normal">Delete “{label}”?</AlertDialogTitle>
          <AlertDialogDescription>This removes it for everyone in the household. It cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid={`${testId}-cancel`}>Keep it</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() => {
              onConfirm();
              setOpen(false);
            }}
            data-testid={`${testId}-confirm`}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
