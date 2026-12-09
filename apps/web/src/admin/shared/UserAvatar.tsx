/**
 * @file UserAvatar.tsx
 * @description Circular avatar component for users in lists and tables.
 */

import { useState } from "react";
import { cn } from "@/lib/utils";

export interface UserAvatarProps {
  name: string;
  src?: string;
  size?: "sm" | "md";
  className?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

/**
 * Renders a circular user avatar with fallback initials.
 */
export function UserAvatar({
  name,
  src,
  size = "sm",
  className,
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(src) && !imgFailed;

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted font-medium text-foreground select-none",
        size === "sm" ? "h-7 w-7 text-[11px]" : "h-9 w-9 text-xs",
        className,
      )}
    >
      {showImage ? (
        <img
          src={src}
          alt={name}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{getInitials(name)}</span>
      )}
    </span>
  );
}
