import { selectedFlight } from "@/lib/flights";
import { useAssignmentsQ, useNow, useTz } from "@/hooks/use-family";
import { inFocusWindow } from "@/lib/homework-focus";
import { WallLayout } from "./wall-layout";
import { useRoutine } from "@/components/wall-routine";
import { wallOrder } from "@/lib/wall-routines";
import { Suspense } from "react";
import { AlertTriangle, PackageOpen } from "lucide-react";
import { Link } from "wouter";
import {
  ErrorBoundary,
  type ErrorFallbackProps,
} from "@/components/error-boundary";
import { ErrorState } from "@/components/bits";
import { useActivePlugins } from "@/hooks/use-plugins";
import { cn } from "@/lib/utils";
import { PLUGIN_REGISTRY } from "./registry";
import type { WallDensity } from "@/lib/wall-layout";
import type { PluginVariant } from "./types";

function WidgetFallback({ error, resetError }: ErrorFallbackProps) {
  return (
    <div
      className="panel flex h-full items-start gap-3 p-5"
      data-testid="plugin-error"
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
      <div className="text-sm">
        <div className="font-semibold">This module stopped working</div>
        <div className="text-muted-foreground">{error.message}</div>
        <button
          onClick={resetError}
          className="mt-2 font-semibold text-primary hover:underline"
          data-testid="button-plugin-retry"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

function WidgetSkeleton() {
  return <div className="panel h-full min-h-40 animate-pulse bg-muted/40" />;
}

export function PluginHost({
  variant,
  readOnly,
}: {
  variant: PluginVariant;
  readOnly: boolean;
}) {
  const { mode } = useRoutine();
  const { active, ids, isLoading, error, refetch } = useActivePlugins();
  const now = useNow(30000);
  const tz = useTz();
  const assignments = useAssignmentsQ(
    variant === "display" && ids.has("schoolwork"),
  );
  const school = active.find((p) => p.id === "schoolwork");
  const homeworkTime =
    !!school &&
    inFocusWindow(school.config, now, tz) &&
    !!assignments.data?.some((a) => !a.completed);
  const priority = (id: string) =>
    id === "flights" ? -101 : homeworkTime && id === "schoolwork" ? -100 : wallOrder(mode, id);

  if (isLoading)
    return (
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-72 lg:col-span-7">
          <WidgetSkeleton />
        </div>
        <div className="h-72 lg:col-span-5">
          <WidgetSkeleton />
        </div>
      </div>
    );
  if (error)
    return (
      <ErrorState
        message="Your modules could not be loaded."
        onRetry={() => refetch()}
      />
    );
  const renderable = active.filter((p) => PLUGIN_REGISTRY[p.id] && (variant !== "display" || p.id !== "flights" || selectedFlight(p.config.flights ?? [], now)));
  if (renderable.length === 0)
    return (
      <div
        className="panel flex flex-col items-center gap-3 px-6 py-16 text-center"
        data-testid="plugins-empty"
      >
        <PackageOpen className="h-8 w-8 text-primary" />
        <div className="font-display text-3xl">Nothing on the wall yet</div>
        <p className="max-w-sm text-sm text-muted-foreground">
          Every module is switched off. Turn on the clock, prayer times or
          anything else in Settings.
        </p>
        {!readOnly && (
          <Link
            href="/settings#modules"
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            data-testid="link-enable-modules"
          >
            Choose modules
          </Link>
        )}
      </div>
    );

  if (variant === "display")
    return (
      <WallLayout
        mode={mode}
        cards={[...renderable]
          .sort((a, b) => priority(a.id) - priority(b.id))
          .map((p) => ({
            id: p.id,
            ...PLUGIN_REGISTRY[p.id]!.wall,
            priority:
              PLUGIN_REGISTRY[p.id]!.wall?.detailPriority ??
              Math.max(1, 10 - priority(p.id)),
            render: (detail: WallDensity) => {
              const Widget = PLUGIN_REGISTRY[p.id]!.component;
              return (
                <ErrorBoundary
                  FallbackComponent={WidgetFallback}
                  resetKey={p.version}
                >
                  <Suspense fallback={<WidgetSkeleton />}>
                    <Widget
                      plugin={p}
                      variant={variant}
                      readOnly={readOnly}
                      activeIds={ids}
                      compact={detail === "compact"}
                      wallDetail={detail}
                      managedLayout
                    />
                  </Suspense>
                </ErrorBoundary>
              );
            },
          }))}
      />
    );

  return (
    <div className="grid grid-flow-row-dense gap-6 lg:grid-cols-12">
      {renderable.map((p, i) => {
        const R = PLUGIN_REGISTRY[p.id];
        const Widget = R.component;
        return (
          <div
            key={p.id}
            className={cn("rise min-w-0", R.span[variant])}
            style={{ animationDelay: `${i * 60}ms` }}
            data-testid={`plugin-${p.id}`}
          >
            <ErrorBoundary
              FallbackComponent={WidgetFallback}
              resetKey={p.version}
            >
              <Suspense fallback={<WidgetSkeleton />}>
                <Widget
                  plugin={p}
                  variant={variant}
                  readOnly={readOnly}
                  activeIds={ids}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        );
      })}
    </div>
  );
}
