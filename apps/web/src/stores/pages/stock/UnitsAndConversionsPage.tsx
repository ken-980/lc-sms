/**
 * @file UnitsAndConversionsPage.tsx
 * @description Units of Measure directory and per-item unit conversion inspector/editor.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Save, Search, Trash2 } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import {
  fetchItemConversions,
  fetchUnitsOfMeasure,
  saveItemConversions,
  searchStoreItems,
} from "../../api/stores.stock.api";
import { useStoresPermissions } from "../../hooks/useStoresPermissions";
import { AddUnitModal } from "../../components/unit/AddUnitModal";
import type { StoreItem, UnitOfMeasure } from "../../types/stock.types";

interface ConversionDraftRow {
  fromUnitId: string;
  toBaseFactor: number;
}

function getUnitCode(unit: UnitOfMeasure): string {
  return unit.code ?? unit.symbol;
}

function getItemBaseUnit(item: StoreItem) {
  const raw = item as unknown as Record<string, unknown>;
  const baseUnitObj =
    raw.baseUnit && typeof raw.baseUnit === "object"
      ? (raw.baseUnit as Record<string, unknown>)
      : undefined;
  const id =
    (typeof raw.baseUnitId === "string" && raw.baseUnitId) ||
    (typeof raw.unitOfMeasureId === "string" && raw.unitOfMeasureId) ||
    (typeof baseUnitObj?.id === "string" && baseUnitObj.id) ||
    "";
  const code =
    (typeof raw.baseUnitSymbol === "string" && raw.baseUnitSymbol) ||
    (typeof baseUnitObj?.code === "string" && baseUnitObj.code) ||
    (typeof baseUnitObj?.symbol === "string" && baseUnitObj.symbol) ||
    "UNIT";
  const name =
    (typeof baseUnitObj?.name === "string" && baseUnitObj.name) || code;
  return { id, code, name };
}

export function UnitsAndConversionsPage() {
  const { hasPermission } = useStoresPermissions();
  const canManageUnits = hasPermission("item:manage-units");
  const canUpdateConversions = hasPermission("item:update");

  const [units, setUnits] = useState<UnitOfMeasure[]>([]);
  const [unitFilter, setUnitFilter] = useState("");
  const [loadingUnits, setLoadingUnits] = useState(true);
  const [addUnitOpen, setAddUnitOpen] = useState(false);

  const [itemQuery, setItemQuery] = useState("");
  const [itemOptions, setItemOptions] = useState<StoreItem[]>([]);
  const [selectedItemId, setSelectedItemId] = useState("");
  const [loadingItems, setLoadingItems] = useState(false);

  const [conversionRows, setConversionRows] = useState<ConversionDraftRow[]>(
    [],
  );
  const [loadingConversions, setLoadingConversions] = useState(false);
  const [savingConversions, setSavingConversions] = useState(false);

  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUnits = useCallback(async () => {
    setLoadingUnits(true);
    setError(null);
    try {
      const list = await fetchUnitsOfMeasure();
      setUnits(list);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Failed to load units.");
    } finally {
      setLoadingUnits(false);
    }
  }, []);

  const loadItems = useCallback(async (q?: string) => {
    setLoadingItems(true);
    try {
      const items = await searchStoreItems(q);
      setItemOptions(items);
      setSelectedItemId((prev) => prev || items[0]?.id || "");
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.message : "Failed to search items.",
      );
    } finally {
      setLoadingItems(false);
    }
  }, []);

  useEffect(() => {
    void loadUnits();
    void loadItems();
  }, [loadUnits, loadItems]);

  const selectedItem = useMemo(
    () => itemOptions.find((i) => i.id === selectedItemId) ?? null,
    [itemOptions, selectedItemId],
  );
  const baseUnit = useMemo(
    () => (selectedItem ? getItemBaseUnit(selectedItem) : null),
    [selectedItem],
  );

  useEffect(() => {
    if (!selectedItemId) {
      setConversionRows([]);
      return;
    }
    setLoadingConversions(true);
    setError(null);
    void fetchItemConversions(selectedItemId)
      .then((list) => {
        setConversionRows(
          list.map((c) => ({
            fromUnitId: c.fromUnitId,
            toBaseFactor: Number(c.toBaseFactor) || 1,
          })),
        );
      })
      .catch((err: unknown) => {
        setConversionRows([]);
        setError(
          err instanceof ApiError ? err.message : "Failed to load conversions.",
        );
      })
      .finally(() => setLoadingConversions(false));
  }, [selectedItemId]);

  const unitById = useMemo(() => {
    const map = new Map<string, UnitOfMeasure>();
    for (const u of units) map.set(u.id, u);
    return map;
  }, [units]);

  const filteredUnits = useMemo(() => {
    const q = unitFilter.trim().toLowerCase();
    if (!q) return units;
    return units.filter(
      (u) =>
        getUnitCode(u).toLowerCase().includes(q) || u.name.toLowerCase().includes(q),
    );
  }, [units, unitFilter]);

  const activeUnits = useMemo(
    () => units.filter((u) => u.isActive !== false),
    [units],
  );

  const handleAddConversionRow = () => {
    const usedIds = new Set([
      baseUnit?.id ?? "",
      ...conversionRows.map((r) => r.fromUnitId),
    ]);
    const nextUnit = activeUnits.find((u) => !usedIds.has(u.id));
    if (!nextUnit) return;
    setConversionRows((prev) => [
      ...prev,
      { fromUnitId: nextUnit.id, toBaseFactor: 1 },
    ]);
  };

  const handleSaveConversions = async () => {
    if (!selectedItemId || !canUpdateConversions) return;
    const invalid = conversionRows.some(
      (r) => !r.fromUnitId || !(r.toBaseFactor > 0),
    );
    if (invalid) {
      setError(
        "Each conversion must choose a unit and a factor greater than 0.",
      );
      return;
    }

    setSavingConversions(true);
    setError(null);
    setBanner(null);
    try {
      const saved = await saveItemConversions(selectedItemId, conversionRows);
      setConversionRows(
        saved.map((c) => ({
          fromUnitId: c.fromUnitId,
          toBaseFactor: Number(c.toBaseFactor) || 1,
        })),
      );
      setBanner("Item unit conversions saved.");
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.message : "Failed to save conversions.",
      );
    } finally {
      setSavingConversions(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">
            Units &amp; Item Conversions
          </h1>
          <p className="text-xs text-muted-foreground">
            Manage store units of measure and per-article conversion factors to
            base units.
          </p>
        </div>
        {canManageUnits ? (
          <Button
            type="button"
            size="sm"
            onClick={() => setAddUnitOpen(true)}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Add Unit
          </Button>
        ) : null}
      </div>

      {banner ? (
        <div
          role="status"
          className="rounded-md border border-success/40 bg-success/15 p-3 text-xs text-success"
        >
          {banner}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      {/* Section 1: Units of Measure Directory */}
      <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-foreground">
            Units of Measure Directory
          </h2>
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Filter by code or name..."
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="h-9 pl-9 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/60 font-semibold">
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">Name</th>
                <th className="px-3 py-2.5">Allows Decimals</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loadingUnits ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center text-muted-foreground"
                  >
                    Loading units...
                  </td>
                </tr>
              ) : filteredUnits.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center text-muted-foreground"
                  >
                    No units of measure found.
                  </td>
                </tr>
              ) : (
                filteredUnits.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2.5 font-mono font-semibold">
                      {getUnitCode(u)}
                    </td>
                    <td className="px-3 py-2.5">{u.name}</td>
                    <td className="px-3 py-2.5">
                      <StatusPill
                        label={u.allowsDecimals ? "Yes" : "No"}
                        tone={u.allowsDecimals ? "success" : "warning"}
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusPill
                        label={u.isActive !== false ? "Active" : "Inactive"}
                        tone={u.isActive !== false ? "success" : "destructive"}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Item Unit Conversions Inspector & Editor */}
      <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground">
              Item Unit Conversions
            </h2>
            {baseUnit ? (
              <p className="text-xs text-muted-foreground">
                Base unit:{" "}
                <span className="font-mono font-semibold text-foreground">
                  {baseUnit.code}
                </span>{" "}
                ({baseUnit.name})
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadItems(itemQuery.trim() || undefined);
              }}
              className="flex gap-1.5"
            >
              <Input
                placeholder="Search item..."
                value={itemQuery}
                onChange={(e) => setItemQuery(e.target.value)}
                className="h-9 w-48 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={loadingItems}
              >
                Find
              </Button>
            </form>

            <select
              aria-label="Select store item"
              value={selectedItemId}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs"
            >
              {itemOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/60 font-semibold">
                <th className="px-3 py-2.5">From Unit</th>
                <th className="px-3 py-2.5">Factor to Base</th>
                <th className="px-3 py-2.5">Equivalence</th>
                {canUpdateConversions ? (
                  <th className="px-3 py-2.5 text-right">Remove</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loadingConversions ? (
                <tr>
                  <td
                    colSpan={canUpdateConversions ? 4 : 3}
                    className="px-4 py-6 text-center text-muted-foreground"
                  >
                    Loading conversions...
                  </td>
                </tr>
              ) : conversionRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={canUpdateConversions ? 4 : 3}
                    className="px-4 py-6 text-center text-muted-foreground"
                  >
                    Only the base unit is configured for this item.
                  </td>
                </tr>
              ) : (
                conversionRows.map((row, idx) => {
                  const unit = unitById.get(row.fromUnitId);
                  const usedElsewhere = new Set([
                    baseUnit?.id ?? "",
                    ...conversionRows
                      .filter((_, i) => i !== idx)
                      .map((r) => r.fromUnitId),
                  ]);
                  const selectableUnits = activeUnits.filter(
                    (u) => !usedElsewhere.has(u.id),
                  );

                  return (
                    <tr key={`${row.fromUnitId}-${idx}`}>
                      <td className="px-3 py-2.5">
                        {canUpdateConversions ? (
                          <select
                            value={row.fromUnitId}
                            onChange={(e) =>
                              setConversionRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, fromUnitId: e.target.value }
                                    : r,
                                ),
                              )
                            }
                            className="h-8 rounded-md border border-input bg-background px-2 font-mono text-xs"
                          >
                            {selectableUnits.map((u) => (
                              <option key={u.id} value={u.id}>
                                {getUnitCode(u)} ({u.name})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-mono font-semibold">
                            {unit ? getUnitCode(unit) : row.fromUnitId}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {canUpdateConversions ? (
                          <Input
                            type="number"
                            min="0.0001"
                            step="any"
                            value={row.toBaseFactor}
                            onChange={(e) =>
                              setConversionRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        toBaseFactor:
                                          Number(e.target.value) || 0,
                                      }
                                    : r,
                                ),
                              )
                            }
                            className="h-8 w-28 font-mono text-xs"
                          />
                        ) : (
                          <span className="font-mono">{row.toBaseFactor}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-muted-foreground">
                        1 {unit ? getUnitCode(unit) : "UNIT"} ({unit?.name ?? "Unit"}) ={" "}
                        {row.toBaseFactor} {baseUnit?.code ?? "BASE"} (
                        {baseUnit?.name ?? "Base"})
                      </td>
                      {canUpdateConversions ? (
                        <td className="px-3 py-2.5 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setConversionRows((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {canUpdateConversions ? (
          <div className="flex flex-wrap justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleAddConversionRow}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add conversion row
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={savingConversions || !selectedItemId}
              onClick={() => void handleSaveConversions()}
            >
              <Save className="mr-1.5 h-3.5 w-3.5" />
              {savingConversions ? "Saving..." : "Save conversions"}
            </Button>
          </div>
        ) : null}
      </section>

      <AddUnitModal
        open={addUnitOpen}
        onClose={() => setAddUnitOpen(false)}
        onCreated={(created) => {
          setUnits((prev) => [created, ...prev]);
          setBanner(`Unit ${getUnitCode(created)} created.`);
        }}
      />
    </div>
  );
}
