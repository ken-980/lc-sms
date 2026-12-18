/**
 * @file ItemsPage.tsx
 * @description Stock Control Item Master: list, create/edit items, categories, UoMs, and unit conversions editor.
 */
import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Scale, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createItemCategory,
  createStoreItem,
  createUnitOfMeasure,
  fetchItemCategories,
  fetchItemConversions,
  fetchUnitsOfMeasure,
  saveItemConversions,
  searchStoreItems,
  updateStoreItem,
} from "../../api/stores.stock.api";
import type {
  ItemCategory,
  ItemConversion,
  StoreItem,
  UnitOfMeasure,
} from "../../types/stock.types";

/**
 * Renders `/storekeeper/items` for Stock Control Officers.
 */
export function ItemsPage() {
  const [items, setItems] = useState<StoreItem[]>([]);
  const [categories, setCategories] = useState<ItemCategory[]>([]);
  const [units, setUnits] = useState<UnitOfMeasure[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create/Edit item modal
  const [editingItem, setEditingItem] = useState<StoreItem | null>(null);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [formCode, setFormCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formBaseUnitId, setFormBaseUnitId] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  // Conversions drawer/modal
  const [convItem, setConvItem] = useState<StoreItem | null>(null);
  const [conversions, setConversions] = useState<ItemConversion[]>([]);
  const [savingConv, setSavingConv] = useState(false);

  // Quick category / unit add
  const [newCatName, setNewCatName] = useState("");
  const [newUnitName, setNewUnitName] = useState("");
  const [newUnitSymbol, setNewUnitSymbol] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [itemsRes, catsRes, unitsRes] = await Promise.all([
        searchStoreItems(q.trim() || undefined),
        fetchItemCategories(),
        fetchUnitsOfMeasure(),
      ]);
      setItems(itemsRes);
      setCategories(catsRes);
      setUnits(unitsRes);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load items.");
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateModal = () => {
    setEditingItem(null);
    setFormCode("");
    setFormName("");
    setFormCategoryId(categories[0]?.id ?? "");
    setFormBaseUnitId(units[0]?.id ?? "");
    setItemModalOpen(true);
  };

  const openEditModal = (item: StoreItem) => {
    setEditingItem(item);
    setFormCode(item.code);
    setFormName(item.name);
    setFormCategoryId(item.categoryId);
    setFormBaseUnitId(item.baseUnitId);
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingItem(true);
    setError(null);
    try {
      if (editingItem) {
        await updateStoreItem(editingItem.id, {
          code: formCode.trim(),
          name: formName.trim(),
          categoryId: formCategoryId,
          baseUnitId: formBaseUnitId,
        });
      } else {
        await createStoreItem({
          code: formCode.trim(),
          name: formName.trim(),
          categoryId: formCategoryId,
          baseUnitId: formBaseUnitId,
        });
      }
      setItemModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save item.");
    } finally {
      setSavingItem(false);
    }
  };

  const openConversionsEditor = async (item: StoreItem) => {
    setConvItem(item);
    const list = await fetchItemConversions(item.id);
    setConversions(list);
  };

  const handleSaveConversions = async () => {
    if (!convItem) return;
    setSavingConv(true);
    try {
      await saveItemConversions(
        convItem.id,
        conversions
          .filter((c) => c.fromUnitId && c.toBaseFactor > 0)
          .map((c) => ({
            fromUnitId: c.fromUnitId,
            toBaseFactor: Number(c.toBaseFactor),
          })),
      );
      setConvItem(null);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not save conversions.",
      );
    } finally {
      setSavingConv(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await createItemCategory({ name: newCatName.trim() });
    setNewCatName("");
    await loadAll();
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitName.trim() || !newUnitSymbol.trim()) return;
    await createUnitOfMeasure({
      name: newUnitName.trim(),
      symbol: newUnitSymbol.trim().toUpperCase(),
    });
    setNewUnitName("");
    setNewUnitSymbol("");
    await loadAll();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Items &amp; Conversions
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Manage store items, categories, units of measure, and unit
            conversion factors.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadAll()}
            className="h-9 rounded-md text-xs"
          >
            <RefreshCw aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={openCreateModal}
            className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
          >
            <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            New Item
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      {/* Search */}
      <div className="flex items-center gap-2 rounded-md border border-border bg-card p-3">
        <div className="relative flex-1 max-w-sm">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
          />
          <Input
            placeholder="Search items by code or name..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 rounded-md pl-9 text-xs"
          />
        </div>
      </div>

      {/* Items Table */}
      <div className="overflow-x-auto rounded-md border border-border bg-card shadow-xs">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
              <th scope="col" className="px-3 py-2.5">
                Code
              </th>
              <th scope="col" className="px-3 py-2.5">
                Item Name
              </th>
              <th scope="col" className="px-3 py-2.5">
                Category
              </th>
              <th scope="col" className="px-3 py-2.5">
                Base Unit
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  Loading items...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  No items found.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-muted/40">
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold">
                    {item.code}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-foreground">
                    {item.name}
                  </td>
                  <td className="px-3 py-2.5">{item.categoryName ?? "—"}</td>
                  <td className="px-3 py-2.5 font-mono">
                    {item.baseUnitSymbol ?? "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right space-x-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void openConversionsEditor(item)}
                      className="h-7 rounded-md text-xs"
                    >
                      <Scale aria-hidden="true" className="mr-1 h-3 w-3" />
                      Conversions
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditModal(item)}
                      className="h-7 rounded-md text-xs"
                    >
                      Edit
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Quick Category & Unit Creation */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <form
          onSubmit={(e) => void handleAddCategory(e)}
          className="space-y-2 rounded-md border border-border bg-card p-4"
        >
          <h2 className="text-xs font-semibold text-foreground">
            Add Category
          </h2>
          <div className="flex gap-2">
            <Input
              placeholder="e.g. Stationery"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="h-8 rounded-md text-xs"
            />
            <Button type="submit" size="sm" className="h-8 rounded-md text-xs">
              Add
            </Button>
          </div>
        </form>

        <form
          onSubmit={(e) => void handleAddUnit(e)}
          className="space-y-2 rounded-md border border-border bg-card p-4"
        >
          <h2 className="text-xs font-semibold text-foreground">
            Add Unit of Measure
          </h2>
          <div className="flex gap-2">
            <Input
              placeholder="Name (e.g. Box)"
              value={newUnitName}
              onChange={(e) => setNewUnitName(e.target.value)}
              className="h-8 rounded-md text-xs"
            />
            <Input
              placeholder="Symbol (e.g. BOX)"
              value={newUnitSymbol}
              onChange={(e) => setNewUnitSymbol(e.target.value)}
              className="h-8 w-28 rounded-md font-mono text-xs"
            />
            <Button type="submit" size="sm" className="h-8 rounded-md text-xs">
              Add
            </Button>
          </div>
        </form>
      </div>

      {/* Create / Edit Item Modal */}
      {itemModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(e) => void handleSaveItem(e)}
            className="w-full max-w-md space-y-4 rounded-md border border-border bg-card p-5 shadow-sm"
          >
            <h2 className="text-sm font-semibold">
              {editingItem ? "Edit Item" : "Create Item"}
            </h2>
            <div className="space-y-2 text-xs">
              <Input
                required
                placeholder="Item Code (e.g. ITM-001)"
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                className="h-9 rounded-md font-mono text-xs"
              />
              <Input
                required
                placeholder="Item Name"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="h-9 rounded-md text-xs"
              />
              <select
                required
                value={formCategoryId}
                onChange={(e) => setFormCategoryId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                required
                value={formBaseUnitId}
                onChange={(e) => setFormBaseUnitId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                <option value="">Select base unit</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.symbol})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setItemModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={savingItem}>
                {savingItem ? "Saving..." : "Save"}
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Conversions Editor Modal */}
      {convItem ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg space-y-4 rounded-md border border-border bg-card p-5 shadow-sm">
            <div>
              <h2 className="text-sm font-semibold">
                Unit Conversions — {convItem.name}
              </h2>
              <p className="text-xs text-muted-foreground">
                Base unit:{" "}
                <strong className="font-mono">{convItem.baseUnitSymbol}</strong>
                . Example: &ldquo;1 box = 5{" "}
                {convItem.baseUnitSymbol?.toLowerCase() ?? "units"}&rdquo;.
              </p>
            </div>

            <div className="space-y-2">
              {conversions.map((conv, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs">
                  <span className="shrink-0 font-medium">1</span>
                  <select
                    value={conv.fromUnitId}
                    onChange={(e) => {
                      const next = [...conversions];
                      next[idx] = { ...next[idx], fromUnitId: e.target.value };
                      setConversions(next);
                    }}
                    className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="">Select unit</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.symbol})
                      </option>
                    ))}
                  </select>
                  <span className="shrink-0">=</span>
                  <Input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    value={conv.toBaseFactor}
                    onChange={(e) => {
                      const next = [...conversions];
                      next[idx] = {
                        ...next[idx],
                        toBaseFactor: Number(e.target.value),
                      };
                      setConversions(next);
                    }}
                    className="h-8 w-24 rounded-md font-mono text-xs"
                  />
                  <span className="shrink-0 font-mono">
                    {convItem.baseUnitSymbol}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setConversions(conversions.filter((_, i) => i !== idx))
                    }
                    className="h-8 px-2 text-destructive"
                  >
                    Remove
                  </Button>
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setConversions([
                    ...conversions,
                    { fromUnitId: "", toBaseFactor: 1 },
                  ])
                }
                className="h-8 rounded-md text-xs"
              >
                <Plus aria-hidden="true" className="mr-1 h-3 w-3" />
                Add conversion
              </Button>
            </div>

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConvItem(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingConv}
                onClick={() => void handleSaveConversions()}
              >
                {savingConv ? "Saving..." : "Save conversions"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
