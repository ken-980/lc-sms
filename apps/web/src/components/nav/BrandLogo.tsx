import { cn } from "@/lib/utils";

interface BrandLogoProps {
  size?: "sm" | "md";
  className?: string;
}

export const BrandLogo = ({ size = "md", className }: BrandLogoProps) => {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <img
        src="/logo/lc-logo-emblem.png"
        alt="Lands Commission Crest"
        className={cn("w-auto object-contain", size === "sm" ? "h-8" : "h-11")}
      />
      <div className="leading-tight">
        <span
          className={cn(
            "block font-bold tracking-tight text-foreground",
            size === "sm" ? "text-sm" : "text-base",
          )}
        >
          Lands
        </span>
        <span
          className={cn(
            "block font-bold tracking-tight text-foreground",
            size === "sm" ? "text-sm" : "text-base",
          )}
        >
          Commission
        </span>
      </div>
    </div>
  );
};
