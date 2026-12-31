import { useCachedImage } from "@/hooks/useCachedImage";
import { cn } from "@/lib/utils";
import { type ComponentProps, useLayoutEffect, useRef, useState } from "react";

/**
 * A remote image served from the image cache. It fades in once it is loaded,
 * unless the browser still has it in memory and can show it right away.
 */
export const CachedImage = ({
  url,
  className,
  ...props
}: Omit<ComponentProps<"img">, "src" | "ref" | "onLoad"> & {
  url?: string;
}) => {
  const { src } = useCachedImage(url);
  const ref = useRef<HTMLImageElement>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Layout effect, so an image that is ready is never painted transparent
  useLayoutEffect(() => {
    const image = ref.current;
    setIsLoaded(!!image?.complete && image.naturalWidth > 0);
  }, [src]);

  return (
    <img
      {...props}
      ref={ref}
      src={src}
      onLoad={() => setIsLoaded(true)}
      className={cn(
        "transition-[opacity,scale] duration-300 ease-out",
        className,
        !isLoaded && "opacity-0",
      )}
    />
  );
};
