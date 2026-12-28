import { Frown, RotateCcw } from "lucide-react";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "./ui/empty";
import { Button } from "./ui/button";
import { FloatingNav } from "./nav/floatingNav";
import { ReturnNavButton } from "./nav/returnNavButton";
import { ScrollArea, ScrollBar } from "./ui/scroll-area";

const ErrorExplain = ({ error }: { error?: Error }) => (
  <div className="flex flex-col gap-5 wrap-anywhere">
    {String(error?.message ?? "Unknown exception has occured.")}
    {error?.cause !== undefined && <p>{JSON.stringify(error.cause)}</p>}
  </div>
);

export const ErrorEmpty = ({
  error,
  errors,
  onRetry,
  isRetrying = false,
}: {
  error?: Error;
  errors?: (Error | undefined)[];
  onRetry?: () => void;
  isRetrying?: boolean;
}) => {
  return (
    <Empty>
      <FloatingNav>
        <ReturnNavButton />
      </FloatingNav>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Frown className="size-8" />
        </EmptyMedia>
        <EmptyTitle>Error</EmptyTitle>
        <EmptyDescription>
          <ScrollArea>
            {error && <ErrorExplain error={error} />}
            {errors && (
              <div className="flex flex-col gap-3 max-h-50">
                {errors
                  .filter((e) => !!e)
                  .map((e) => (
                    <ErrorExplain error={e} />
                  ))}
              </div>
            )}
            <ScrollBar orientation="vertical" />
          </ScrollArea>
        </EmptyDescription>
      </EmptyHeader>
      {onRetry && (
        <EmptyContent>
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={onRetry}
            disabled={isRetrying}
          >
            <RotateCcw />
            {isRetrying ? "Retrying..." : "Retry"}
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
};
