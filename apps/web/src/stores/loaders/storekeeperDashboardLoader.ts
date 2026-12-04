import {
  STOREKEEPER_KPIS,
  RECENT_STOCK_MOVEMENTS,
  FULFILMENT_LAST_7_DAYS,
  FULFILMENT_DAILY_AVERAGE,
  NEEDS_ATTENTION_ITEMS,
  type KpiMetric,
  type StockMovement,
  type FulfilmentDay,
  type LowStockAttentionItem,
} from "../components/data/dashboard-kpis";

export interface StorekeeperDashboardData {
  kpis: KpiMetric[];
  movements: StockMovement[];
  fulfilmentDays: FulfilmentDay[];
  fulfilmentAverage: number;
  attentionItems: LowStockAttentionItem[];
}

export async function storekeeperDashboardLoader(): Promise<StorekeeperDashboardData> {
  // Replace with your real API request when ready:
  // const response = await apiRequest<{ data: StorekeeperDashboardData }>({
  //   url: "/storekeeper/dashboard",
  //   method: "GET",
  //   withCredentials: true,
  // });
  // return response.data;

  return {
    kpis: STOREKEEPER_KPIS,
    movements: RECENT_STOCK_MOVEMENTS,
    fulfilmentDays: FULFILMENT_LAST_7_DAYS,
    fulfilmentAverage: FULFILMENT_DAILY_AVERAGE,
    attentionItems: NEEDS_ATTENTION_ITEMS,
  };
}
