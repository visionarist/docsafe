"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface StepperStep {
  label: string;
}

interface StepperProps {
  steps: StepperStep[];
  currentStep: number;
  className?: string;
}

export function Stepper({ steps, currentStep, className }: StepperProps) {
  const currentLabel = steps[currentStep - 1]?.label;

  return (
    <div className={cn("w-full", className)}>
      {/* Current step label */}
      <p className="text-sm text-gray-500 mb-3">{currentLabel}</p>

      {/* Progress bars */}
      <div className="flex gap-3">
        {steps.map((_, index) => {
          const stepNumber = index + 1;
          const isCompleted = stepNumber <= currentStep;

          return (
            <div
              key={index}
              className={cn(
                "h-2 flex-1 rounded-full transition-colors",
                isCompleted ? "bg-primary-600" : "bg-gray-200"
              )}
            />
          );
        })}
      </div>
    </div>
  );
}