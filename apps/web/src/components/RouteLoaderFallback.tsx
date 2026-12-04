import { Loader2 } from "lucide-react";

export const RouteLoaderFallback = () => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">
          Loading workspace...
        </p>
      </div>
    </div>
  );
};
