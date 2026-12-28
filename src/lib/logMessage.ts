/** Longer values are cut, e.g. a whole response that was attached to an error. */
const MAX_VALUE_LENGTH = 2000;
const MAX_CAUSES = 5;

const cut = (text: string) =>
  text.length > MAX_VALUE_LENGTH
    ? `${text.slice(0, MAX_VALUE_LENGTH)}... (${text.length} characters)`
    : text;

/**
 * Only the message, the place and the causes of an error. The other properties
 * can hold whole requests, with the cookies and tokens in their headers.
 */
const formatError = (error: Error, depth = 0): string => {
  const { name, message, cause } = error;
  // V8 starts the stack with the name and the message
  const place = error.stack
    ?.split("\n")
    .find((line) => /^\s*at |@/.test(line) && !line.includes(message))
    ?.trim();
  const text = `${name}: ${cut(message)}${place ? ` (${place})` : ""}`;
  if (cause === undefined || depth >= MAX_CAUSES) return text;
  return `${text}, caused by ${
    cause instanceof Error ? formatError(cause, depth + 1) : formatValue(cause)
  }`;
};

const formatValue = (value: unknown): string => {
  if (typeof value === "string") return cut(value);
  if (value instanceof Error) return formatError(value);
  try {
    return cut(JSON.stringify(value) ?? String(value));
  } catch {
    // e.g. a circular structure
    return String(value);
  }
};

/** Turns the arguments of a `console` call into one line for the log file. */
export const formatLogMessage = (args: unknown[]): string =>
  args.map(formatValue).join(" ").replace(/\s*\n\s*/g, " | ");
