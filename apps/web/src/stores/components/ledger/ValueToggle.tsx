/**
 * @file ValueToggle.tsx
 * @description Toggle control for showing or hiding Unit Cost and Value columns on the ledger sheet.
 */
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ValueToggleProps {
  showValues: boolean;
  onToggle: (next: boolean) => void;
}

/**
 * Toggles visibility of Unit Cost and Value columns on `LedgerSheet`.
 */
export function ValueToggle({ showValues, onToggle }: ValueToggleProps) {
  return (
    <Button
      type="button"
      variant={showValues ? "secondary" : "outline"}
      size="sm"
      aria-pressed={showValues}
      onClick={() => onToggle(!showValues)}
      className="rounded-md text-xs"
    >
      {showValues ? (
        <Eye aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
      ) : (
        <EyeOff aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
      )}
      {showValues ? "Values Shown (GHS)" : "Show Values"}
    </Button>
  );
}
