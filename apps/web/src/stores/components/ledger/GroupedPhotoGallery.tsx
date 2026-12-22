/**
 * @file GroupedPhotoGallery.tsx
 * @description Groups intake photos by kind with a full-screen zoom and pan/reset viewer.
 */
import { useMemo, useState } from "react";
import { RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import type {
  IntakePhotoItem,
  IntakePhotoKind,
} from "../../types/ledger-entry-details.types";

const PHOTO_KIND_LABELS: Record<IntakePhotoKind, string> = {
  CONTRACT: "Contract pages",
  TAX_INVOICE: "Tax invoice",
  DELIVERY_NOTE: "Delivery note",
  DONATION_LETTER: "Donation letter",
  ITEM_PHOTO: "Pictures of the items",
  OTHER: "Other documents",
};

interface GroupedPhotoGalleryProps {
  photos: IntakePhotoItem[];
}

export function GroupedPhotoGallery({ photos }: GroupedPhotoGalleryProps) {
  const [activePhoto, setActivePhoto] = useState<IntakePhotoItem | null>(null);
  const [zoom, setZoom] = useState(1);

  const grouped = useMemo(() => {
    const map = new Map<IntakePhotoKind, IntakePhotoItem[]>();
    for (const photo of photos) {
      const current = map.get(photo.kind) ?? [];
      current.push(photo);
      map.set(photo.kind, current);
    }
    return Array.from(map.entries());
  }, [photos]);

  const openViewer = (photo: IntakePhotoItem) => {
    setZoom(1);
    setActivePhoto(photo);
  };

  if (photos.length === 0) {
    return (
      <p className="rounded-md border border-border bg-background p-4 text-xs text-muted-foreground">
        No supporting photos attached to this receipt.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {grouped.map(([kind, items]) => (
        <section key={kind} className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {PHOTO_KIND_LABELS[kind]} ({items.length})
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {items.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => openViewer(photo)}
                className="group overflow-hidden rounded-md border border-border bg-muted/30 text-left transition-colors hover:border-primary"
              >
                <AuthenticatedImage
                  src={photo.url}
                  alt={photo.caption ?? PHOTO_KIND_LABELS[kind]}
                  className="h-36 w-full object-cover"
                />
                <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px]">
                  <span className="truncate text-foreground">
                    {photo.caption || PHOTO_KIND_LABELS[kind]}
                  </span>
                  {photo.pageNumber ? (
                    <span className="font-mono text-muted-foreground">
                      p.{photo.pageNumber}
                    </span>
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        </section>
      ))}

      {activePhoto ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col bg-background/95 p-4 backdrop-blur-xs"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="text-xs">
              <p className="font-semibold text-foreground">
                {PHOTO_KIND_LABELS[activePhoto.kind]}
                {activePhoto.pageNumber
                  ? ` — Page ${activePhoto.pageNumber}`
                  : ""}
              </p>
              {activePhoto.caption ? (
                <p className="text-muted-foreground">{activePhoto.caption}</p>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
                }
                className="h-8 rounded-md text-xs"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="font-mono text-xs tabular-nums text-foreground">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))
                }
                className="h-8 rounded-md text-xs"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setZoom(1)}
                className="h-8 rounded-md text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActivePhoto(null)}
                className="h-8 rounded-md text-xs"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center overflow-auto p-4">
            <div
              style={{ transform: `scale(${zoom})`, transformOrigin: "center" }}
              className="transition-transform duration-150"
            >
              <AuthenticatedImage
                src={activePhoto.url}
                alt={activePhoto.caption ?? PHOTO_KIND_LABELS[activePhoto.kind]}
                className="max-h-[75vh] max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
