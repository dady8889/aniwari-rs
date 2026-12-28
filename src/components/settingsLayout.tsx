import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { RotateCcw } from "lucide-react";
import { ReactNode, useId } from "react";

/** A headline followed by a card holding the related `SettingsRow`s. */
export const SettingsSection = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-xl font-bold">
        {title}
      </h2>
      <div className="divide-y rounded-lg border bg-card text-card-foreground shadow-xs">
        {children}
      </div>
    </section>
  );
};

/**
 * One setting: its name and description next to its control. The control moves
 * below the text when the enclosing `@container` is too narrow for both, unless
 * it is `compact` (e.g. a switch) and always fits beside it.
 */
export const SettingsRow = ({
  title,
  description,
  htmlFor,
  compact = false,
  children,
}: {
  title: string;
  description: ReactNode;
  /** Id of the control, so that the title labels it. */
  htmlFor?: string;
  compact?: boolean;
  children: ReactNode;
}) => (
  <div
    className={cn(
      "flex gap-x-8 gap-y-3 p-4",
      compact
        ? "items-center justify-between"
        : "flex-col @lg:flex-row @lg:items-center @lg:justify-between",
    )}
  >
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={htmlFor} className="text-base font-semibold">
        {title}
      </Label>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
    <div
      className={cn(
        "flex shrink-0 items-center gap-1",
        !compact && "@lg:w-64 @lg:justify-end",
      )}
    >
      {children}
    </div>
  </div>
);

export const ResetSettingButton = ({
  setting,
  onClick,
}: {
  /** Name of the setting, for the accessible label. */
  setting: string;
  onClick: () => void;
}) => (
  <Button
    className="shrink-0 cursor-pointer"
    variant="outline"
    size="icon"
    title="Reset to default"
    aria-label={`Reset ${setting} to default`}
    onClick={onClick}
  >
    <RotateCcw />
  </Button>
);
