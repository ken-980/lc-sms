/**
 * @file RequisitionStepper.tsx
 * @description Horizontal step indicator matching the LC-SMS stepped workflow design.
 */

import React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface Step {
  id: string;
  label: string;
}

interface RequisitionStepperProps {
  steps: Step[];
  currentStepId: string;
}

export const RequisitionStepper: React.FC<RequisitionStepperProps> = ({
  steps,
  currentStepId,
}) => {
  const currentIndex = steps.findIndex((s) => s.id === currentStepId);

  return (
    <div className="bg-card border border-border rounded-md p-6 mb-6">
      <div className="relative flex items-center justify-between max-w-3xl mx-auto">
        {/* Connecting Line */}
        <div className="absolute left-0 right-0 top-4 h-0.5 bg-muted z-0" />

        {steps.map((step, index) => {
          const isCompleted = index < currentIndex;
          const isCurrent = step.id === currentStepId;

          return (
            <div
              key={step.id}
              className="relative z-10 flex flex-col items-center text-center"
            >
              <div
                className={cn(
                  "h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all",
                  isCompleted && "bg-primary text-primary-foreground",
                  isCurrent &&
                    "bg-highlight text-highlight-foreground ring-4 ring-highlight/20 font-bold",
                  !isCompleted &&
                    !isCurrent &&
                    "bg-muted text-muted-foreground border border-border",
                )}
              >
                {isCompleted ? <Check className="h-4 w-4" /> : index + 1}
              </div>
              <span
                className={cn(
                  "mt-2 text-xs font-medium max-w-22.5",
                  isCurrent
                    ? "text-foreground font-semibold"
                    : "text-muted-foreground",
                )}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
