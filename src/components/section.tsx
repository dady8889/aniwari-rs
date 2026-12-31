import { ReactNode, useId } from "react";

export const sectionHeadingClassName = "text-xl font-bold";

/** The card that holds the rows of a list. */
export const panelClassName =
  "rounded-lg border bg-card text-card-foreground shadow-xs";

/** One row of a list with controls, e.g. a torrent or a file. */
export const listRowClassName =
  "flex min-h-12 w-full items-center gap-2 px-4 hover:bg-secondary-foreground/15";

/** One row of a list that is only there to be read. */
export const infoRowClassName = "px-4 py-2 text-sm";

/** A headline followed by a card holding the related rows. */
export const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className={sectionHeadingClassName}>
        {title}
      </h2>
      <div className={`divide-y ${panelClassName}`}>{children}</div>
    </section>
  );
};
