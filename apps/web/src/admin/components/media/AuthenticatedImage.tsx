/**
 * @file AuthenticatedImage.tsx
 * @description Renders session-authenticated binary images (avatars, user signatures, document signatures) with graceful fallback.
 */
import { useEffect, useState, type ReactNode } from "react";
import axios from "axios";

const imageClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "",
  withCredentials: true,
  timeout: 15_000,
});

export interface AuthenticatedImageProps {
  /** API path (e.g. `/api/v1/account/avatar/:userId` or `/api/v1/account/signatures/:id/image`). */
  src: string | null | undefined;
  alt: string;
  className?: string;
  /** Optional cache-buster key (e.g. `uploadedAt`) to force refetch after replacing an image. */
  revisionKey?: string | number | null;
  fallback?: ReactNode;
}

/**
 * Fetches an image over the authenticated Axios client (`blob`) and manages its `URL.createObjectURL` lifecycle.
 */
export function AuthenticatedImage({
  src,
  alt,
  className,
  revisionKey,
  fallback = null,
}: AuthenticatedImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!src) {
      setObjectUrl(null);
      setFailed(false);
      return;
    }

    // If the backend already provided a data URI or blob URL, render directly.
    if (src.startsWith("data:") || src.startsWith("blob:")) {
      setObjectUrl(src);
      setFailed(false);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);

    imageClient
      .get<Blob>(src, { responseType: "blob" })
      .then((res) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(res.data);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (!active) return;
        setObjectUrl(null);
        setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [src, revisionKey]);

  if (!src || failed || !objectUrl) {
    return <>{fallback}</>;
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}
