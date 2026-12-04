import * as React from "react";
import { Bell, CheckCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  unread?: boolean;
  href?: string;
}

export interface NotificationBellProps {
  notifications?: NotificationItem[];
  onNotificationClick?: (item: NotificationItem) => void;
  onMarkAllRead?: () => void;
}

const DEFAULT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "1",
    title: "New Requisition Submitted",
    description: "Survey & Mapping requested 15 units of A4 Bond Paper.",
    time: "5 mins ago",
    unread: true,
  },
  {
    id: "2",
    title: "Low Stock Alert",
    description: "HP 85A Toner Cartridge is down to 3 units.",
    time: "1 hour ago",
    unread: true,
  },
  {
    id: "3",
    title: "Stock Issue Verified",
    description: "Requisition #REQ-2041 was marked as issued.",
    time: "Yesterday",
    unread: false,
  },
];

export const NotificationBell = ({
  notifications: externalNotifications,
  onNotificationClick,
  onMarkAllRead,
}: NotificationBellProps) => {
  const [internalItems, setInternalItems] = React.useState<NotificationItem[]>(
    DEFAULT_NOTIFICATIONS
  );

  const items = externalNotifications ?? internalItems;
  const unreadCount = items.filter((item) => item.unread).length;

  const handleMarkAllRead = () => {
    if (onMarkAllRead) {
      onMarkAllRead();
      return;
    }
    setInternalItems((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  const handleItemClick = (item: NotificationItem) => {
    if (!externalNotifications) {
      setInternalItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, unread: false } : n))
      );
    }
    onNotificationClick?.(item);
  };

  return (
    <Popover>
      <PopoverTrigger
        aria-label="Notifications"
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "relative"
        )}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 p-0">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              Notifications
            </h3>
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                {unreadCount} new
              </span>
            )}
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>

        {/* Notification List */}
        <div className="max-h-80 divide-y divide-border overflow-y-auto">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              No notifications yet.
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleItemClick(item)}
                className={cn(
                  "flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-muted/60",
                  item.unread && "bg-accent/30"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {item.title}
                  </span>
                  {item.unread && (
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                  )}
                </div>
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {item.description}
                </p>
                <span className="text-[11px] text-muted-foreground/80">
                  {item.time}
                </span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
