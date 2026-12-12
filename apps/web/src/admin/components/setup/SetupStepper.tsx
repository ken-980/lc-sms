/**
 * @file SetupStepper.tsx
 * @description Horizontal step indicator for first-login setup in a bordered card.
 */
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UiSetupStepId } from "../../types/setup.types";

export interface SetupStepItem {
  id: UiSetupStepId;
  label: string;
}

export interface SetupStepperProps {
  steps: SetupStepItem[];
  activeStepId: UiSetupStepId;
  completedIds: ReadonlySet<UiSetupStepId>;
}

/**
 * Renders only the active setup steps in server order using rounded-md cards and check indicators.
 */
export function SetupStepper({
  steps,
  activeStepId,
  completedIds,
}: SetupStepperProps) {
  return (
    <div className="rounded-md border border-border bg-card p-4 text-card-foreground shadow-xs sm:p-6">
      <ol
        aria-label="First-login setup progress"
        className="relative flex items-center justify-between gap-2"
      >
        {steps.map((step, index) => {
          const isCurrent = step.id === activeStepId;
          const isDone = completedIds.has(step.id) && !isCurrent;

          return (
            <li
              key={step.id}
              className="relative flex flex-1 flex-col items-center text-center"
            >
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-4 right-1/2 -left-1/2 h-0.5 -translate-y-1/2",
                    isDone || isCurrent ? "bg-primary" : "bg-border",
                  )}
                />
              ) : null}

              <span
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "relative z-10 inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs font-semibold transition-colors",
                  isCurrent &&
                    "border-primary bg-primary text-primary-foreground ring-2 ring-primary/30",
                  isDone && "border-primary bg-accent text-accent-foreground",
                  !isCurrent &&
                    !isDone &&
                    "border-border bg-muted text-muted-foreground",
                )}
              >
                {isDone ? (
                  <Check aria-hidden="true" className="h-4 w-4" />
                ) : (
                  index + 1
                )}
              </span>

              <span
                className={cn(
                  "mt-2 text-xs font-medium",
                  isCurrent
                    ? "font-semibold text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
