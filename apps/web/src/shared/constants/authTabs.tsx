// constants/authTabs.ts
import type { RouteTabItem } from "@/components/Tabs/RouteTabSwitcher";

export const STAFF_AUTH_TABS: RouteTabItem[] = [
  { label: "Department", to: "/department", end: true },
  { label: "Procurement", to: "/procurement" },
  { label: "Storekeeper", to: "/storekeeper" },
];
