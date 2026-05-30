import { Frown } from "lucide-react";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from "./ui/empty";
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
}: {
  error?: Error;
  errors?: (Error | undefined)[];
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
    </Empty>
  );
};
