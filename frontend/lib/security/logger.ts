/**
 * Structured logger. Writes JSON in production, prettier format in dev.
 * Backed by console so it ships inside the Next.js runtime.
 */
const isProd = process.env.NODE_ENV === "production";

type Level = "debug" | "info" | "warn" | "error";

function emit(level: Level, msg: string, meta?: Record<string, unknown>) {
  const record = { ts: new Date().toISOString(), level, msg, ...(meta ?? {}) };
  if (isProd) {
    const line = JSON.stringify(record);
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  } else {
    const fn =
      level === "error"
        ? console.error
        : level === "warn"
          ? console.warn
          : console.log;
    fn(
      `[${record.ts}] ${level.toUpperCase()} ${msg}`,
      meta ?? "",
    );
  }
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) => emit("debug", msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => emit("info", msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => emit("warn", msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => emit("error", msg, meta),
};
