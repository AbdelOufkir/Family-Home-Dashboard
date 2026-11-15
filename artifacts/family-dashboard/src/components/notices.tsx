import { Link } from "wouter";
import { Info, ShieldAlert } from "lucide-react";
import { useSettingsQ, usePrayersQ } from "@/hooks/use-family";

export function SetupNotice({ compact = false }: { compact?: boolean }) {
  const { data: settings } = useSettingsQ();
  const { data: prayers } = usePrayersQ();
  const needs = settings?.demo || (prayers && !prayers.configured);
  if (!needs) return null;
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-primary/25 bg-primary/[0.07] px-3.5 py-2.5 text-sm" data-testid="notice-sample">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <p className="text-muted-foreground">
        <span className="font-semibold text-foreground">Sample data.</span> Prayer times use an example New York location.
        {!compact && (
          <>
            {" "}Set your household location in{" "}
            <Link href="/settings" className="font-semibold text-foreground underline decoration-primary/50 underline-offset-2" data-testid="link-settings-notice">
              Settings
            </Link>{" "}
            and verify times against your local mosque.
          </>
        )}
      </p>
    </div>
  );
}

export function PrivacyNotice() {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground" data-testid="notice-privacy">
      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <p>
        This preview has no access control. Anyone with the link can view and change household data, so avoid entering anything sensitive.
      </p>
    </div>
  );
}
