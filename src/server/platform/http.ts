import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  return schema.parse(value);
}
export function required(value: unknown, max = 200) {
  return z.string().trim().min(1).max(max).parse(value);
}
export function stamp(actual: string | null, supplied: unknown) {
  if (actual && actual !== supplied)
    throw new HttpError(409, "This record changed. Reload it before saving.");
}
export function pagination(query: Request["query"]) {
  return {
    page: parse(
      z.coerce.number().int().min(1).max(10000).default(1),
      query.page,
    ),
    pageSize: parse(
      z.coerce.number().int().min(1).max(200).default(25),
      query.pageSize,
    ),
  };
}
export function csv(rows: unknown[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            let text = String(value ?? "");
            if (
              /^[=+@\-\t\r\n]/.test(text.trimStart()) ||
              /^[\t\r\n]/.test(text)
            )
              text = "'" + text;
            return '"' + text.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
export function download(res: Response, name: string, contents: string) {
  res.type("text/csv; charset=utf-8").attachment(name).send(contents);
}
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (res.headersSent) {
    res.end();
    return;
  }
  const tooLarge =
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.too.large";
  const status = tooLarge
    ? 413
    : error instanceof HttpError
      ? error.status
      : error instanceof z.ZodError ||
          error instanceof URIError ||
          error instanceof SyntaxError
        ? 400
        : 500;
  const message = tooLarge
    ? "Request data is too large."
    : error instanceof HttpError
      ? error.message
      : error instanceof z.ZodError
        ? error.issues
            .map(
              (issue) =>
                `${issue.path.join(".") || "Request"}: ${issue.message}`,
            )
            .join("; ")
        : status === 400
          ? "Invalid request."
          : "The request could not be completed.";
  res.status(status).json({
    title: status === 500 ? "Server error" : "Request refused",
    status,
    detail: message,
    message,
    correlationId: res.locals.requestId,
  });
}
