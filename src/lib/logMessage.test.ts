import { describe, expect, test } from "bun:test";
import { formatLogMessage } from "./logMessage";

describe("formatLogMessage", () => {
  test("joins values into one line", () => {
    expect(
      formatLogMessage(["Could not load\n  it:", 5, { kind: "generic" }, null]),
    ).toBe('Could not load | it: 5 {"kind":"generic"} null');
    expect(formatLogMessage([undefined])).toBe("undefined");
  });

  test("follows the causes of an error", () => {
    const error = new Error("Failed to cancel.", {
      cause: { message: "Session not initialized.", kind: "generic" },
    });
    const message = formatLogMessage([error]);
    expect(message).toStartWith("Error: Failed to cancel. (at ");
    expect(message).toEndWith(
      'caused by {"message":"Session not initialized.","kind":"generic"}',
    );
  });

  test("does not write down requests with their secrets", () => {
    const error = Object.assign(new Error("Request failed"), {
      config: { headers: { Cookie: "MALSESSIONID=secret" } },
    });
    expect(formatLogMessage([error])).not.toContain("secret");
  });

  test("survives circular and huge values", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(formatLogMessage([circular])).toBe("[object Object]");
    expect(formatLogMessage(["x".repeat(50_000)]).length).toBeLessThan(2100);

    const endless = new Error("again");
    endless.cause = endless;
    expect(formatLogMessage([endless]).length).toBeLessThan(5000);
  });
});
