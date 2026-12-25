/**
 * @file AuthenticatedImage.tsx
 * @description Renders session-authenticated binary images (avatars, user signatures, document signatures) with graceful fallback.
 */
import { useEffect, useState, type ReactNode } from "react";
import axios from "axios";

const rawBaseUrl = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

const imageClient = axios.create({
  baseURL: rawBaseUrl,
  withCredentials: true,
  timeout: 15_000,
});

function resolveImageRequestUrl(baseUrl: string, src: string): string {
  if (/^https?:\/\//i.test(src)) return src;
  const normalizedSrc = src.startsWith("/") ? src : `/${src}`;
  if (baseUrl.endsWith("/api/v1") && normalizedSrc.startsWith("/api/v1/")) {
    return normalizedSrc.replace(/^\/api\/v1/, "");
  }
  return normalizedSrc;
}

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
  const requestKey = `${src ?? ""}:${String(revisionKey ?? "")}`;
  const [resolvedImage, setResolvedImage] = useState<{
    key: string;
    url: string;
  } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!src) {
      return;
    }

    // If the backend already provided a data URI or blob URL, render directly.
    if (src.startsWith("data:") || src.startsWith("blob:")) {
      queueMicrotask(() => {
        setResolvedImage({ key: requestKey, url: src });
      });
      return;
    }

    let active = true;
    let createdUrl: string | null = null;

    imageClient
      .get<Blob>(resolveImageRequestUrl(rawBaseUrl, src), {
        responseType: "blob",
      })
      .then((res) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(res.data);
        setResolvedImage({ key: requestKey, url: createdUrl });
      })
      .catch(() => {
        if (!active) return;
        setFailedKey(requestKey);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [src, revisionKey, requestKey]);

  if (
    !src ||
    failedKey === requestKey ||
    resolvedImage?.key !== requestKey
  ) {
    return <>{fallback}</>;
  }

  return <img src={resolvedImage.url} alt={alt} className={className} />;
}
