import { convertFileSrc } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import { cacheImage } from "@/lib/tauri";
import { useUserStore } from "@/hooks/useUserStore";

/**
 * Resolves the source to render a remote image from.
 *
 * Images are downloaded once into the app cache folder and served from disk
 * afterwards, so thumbnails keep working without internet. Offline mode never
 * downloads: an image that was never cached simply has no source. A failed
 * download falls back to the remote URL while online.
 */
export const useCachedImage = (url?: string) => {
  const { isLoaded, offlineMode } = useUserStore();

  const { data: cachedPath, isPending } = useQuery({
    queryKey: ["cachedImage", url],
    queryFn: async () => (await cacheImage(url ?? "", !offlineMode)) ?? null,
    enabled: !!url && isLoaded,
    // the cache folder outlives the app, so the resolved path never goes stale
    staleTime: Infinity,
    gcTime: Infinity,
  });

  if (isPending) {
    return { src: undefined };
  }

  return {
    src: cachedPath ? convertFileSrc(cachedPath) : offlineMode ? undefined : url,
  };
};
