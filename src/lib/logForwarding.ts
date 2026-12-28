import { error, warn } from "@tauri-apps/plugin-log";
import { formatLogMessage } from "./logMessage";

/**
 * Sends the warnings and errors of the interface to the log of the app, which
 * is also written to a file. Importing this module is enough.
 */

const forward = (log: typeof error, args: unknown[]) => {
  // nothing can be done about a failure, and reporting it would not end
  log(formatLogMessage(args)).catch(() => undefined);
};

const originalError = console.error;
console.error = (...args: unknown[]) => {
  originalError(...args);
  forward(error, args);
};

const originalWarn = console.warn;
console.warn = (...args: unknown[]) => {
  originalWarn(...args);
  forward(warn, args);
};

window.addEventListener("error", (event) => {
  forward(error, ["Uncaught:", event.error ?? event.message]);
});
window.addEventListener("unhandledrejection", (event) => {
  forward(error, ["Unhandled rejection:", event.reason]);
});
