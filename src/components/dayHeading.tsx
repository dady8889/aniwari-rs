import { cn } from "@/lib/utils";
import { sectionHeadingClassName } from "./section";

/** The name of a day in the schedule, which points out the current one. */
export const DayHeading = ({
  day,
  isToday,
}: {
  day: string;
  isToday: boolean;
}) => (
  <h2 className={cn(sectionHeadingClassName, "mb-3 flex items-baseline gap-2")}>
    {day}
    {isToday && (
      <span className="text-sm font-medium text-muted-foreground">Today</span>
    )}
  </h2>
);
