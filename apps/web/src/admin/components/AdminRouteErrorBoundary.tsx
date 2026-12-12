/**
 * @file AdminRouteErrorBoundary.tsx
 * @description React Router `errorElement` for the Admin portal handling route errors, HTTP responses, and unexpected exceptions.
 */
import { AlertTriangle, ArrowLeft, RotateCcw } from "lucide-react";
import {
  isRouteErrorResponse,
  Link,
  useNavigate,
  useRouteError,
} from "react-router";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";

function formatRouteError(error: unknown): {
  title: string;
  message: string;
  statusCode?: number;
  requestId?: string;
} {
  if (isRouteErrorResponse(error)) {
    return {
      title: `${error.status} ${error.statusText || "Request Error"}`,
      message:
        typeof error.data === "string" && error.data.trim()
          ? error.data
          : "The requested admin route could not be loaded.",
      statusCode: error.status,
    };
  }

  if (error instanceof ApiError) {
    return {
      title: error.status ? `Error ${error.status}` : "Connection Error",
      message: error.message,
      statusCode: error.status || undefined,
      requestId: error.requestId,
    };
  }

  if (error instanceof Error) {
    return {
      title: "Unexpected Application Error",
      message:
        error.message || "Something went wrong while rendering this page.",
    };
  }

  return {
    title: "Unexpected Error",
    message: "An unknown error occurred while loading the admin screen.",
  };
}

/**
 * Renders a clean, accessible error boundary inside or around Admin routes.
 */
export function AdminRouteErrorBoundary() {
  const error = useRouteError();
  const navigate = useNavigate();
  const info = formatRouteError(error);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div
        role="alert"
        aria-live="assertive"
        className="w-full max-w-lg space-y-4 rounded-md border border-border bg-card p-6 text-card-foreground shadow-xs"
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-destructive/15 text-destructive">
            <AlertTriangle aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-semibold text-foreground">
              {info.title}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">{info.message}</p>
            {info.requestId ? (
              <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                Request ID: {info.requestId}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate(-1)}
            className="rounded-md text-xs"
          >
            <ArrowLeft aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Go back
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate(0)}
            className="rounded-md text-xs"
          >
            <RotateCcw aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Reload
          </Button>

          <Link
            to="/admin/dashboard"
            className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:opacity-90"
          >
            Admin Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
