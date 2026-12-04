import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export interface UserAvatarProps {
  name: string;
  avatarUrl?: string;
  className?: string;
}

export const UserAvatar = ({ name, avatarUrl, className }: UserAvatarProps) => {
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <Avatar className={cn("h-7 w-7 shrink-0 rounded-full", className)}>
      <AvatarImage
        src={avatarUrl}
        alt={name}
        className="rounded-full object-cover"
      />
      <AvatarFallback className="rounded-full bg-muted text-[11px] font-semibold text-foreground">
        {initials}
      </AvatarFallback>
    </Avatar>
  );
};
