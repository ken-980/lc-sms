import { useLoaderData, useNavigation } from "react-router";
import { storekeeperDashboardLoader } from "../loaders/storekeeperDashboardLoader";
import { StorekeeperDashboardVariationA } from "./StorekeeperDashboardVariationA";
// Or swap to Variation B / C:
import { StorekeeperDashboardVariationB } from "./StorekeeperDashboardVariationB";
import { StorekeeperDashboardVariationC } from "./StorekeeperDashboardVariationC";
import { Button } from "@/components/ui/button";
import { RefreshCcw } from "lucide-react";
import { useRevalidator } from "react-router";
import { cn } from "@/lib/utils";

export const StoresDashboardMain = () => {
  const data = useLoaderData<typeof storekeeperDashboardLoader>();
  const navigation = useNavigation();
  const revalidator = useRevalidator();

  const isRefreshing = revalidator.state === "loading";
  const isLoading = navigation.state === "loading" || isRefreshing;

  const handleRefresh = () => {
    if (isRefreshing) return;
    revalidator.revalidate();
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Dashboard
          </h1>
          <p className="text-xs text-muted-foreground">
            Store operations, requisition queues, and stock movement overview
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isRefreshing}
          aria-label="Refresh dashboard data"
          className="self-start rounded-md sm:self-auto"
        >
          <RefreshCcw
            className={cn("mr-2 h-3.5 w-3.5", isRefreshing && "animate-spin")}
            aria-hidden="true"
          />
          <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
        </Button>
      </header>

      <StorekeeperDashboardVariationB
        kpis={data.kpis}
        movements={data.movements}
        fulfilmentDays={data.fulfilmentDays}
        fulfilmentAverage={data.fulfilmentAverage}
        isLoading={isLoading}
      />
    </div>
  );
};
