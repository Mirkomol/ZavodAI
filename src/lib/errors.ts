/** Foydalanuvchiga körsatish mumkin bölgan xatolar. `code` tarjima kaliti: messages → errors.<code> */
export const ERROR_CODES = [
  "forbidden",
  "notFound",
  "conflict",
  "invalidInput",
  "invalidTransition",
  "reasonRequired",
  "emptyRequisition",
  "emptyBom",
  "drawingMissing",
  "quoteMissing",
  "nothingToOrder",
  "badFile",
  "overReceipt",
  "duplicateCode",
  "insufficientStock",
  "unexpected",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "AppError";
  }
}
