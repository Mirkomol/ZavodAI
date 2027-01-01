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
  "quoteIncomplete",
  "nothingToOrder",
  "badFile",
  "overReceipt",
  "badWorkbook",
  "columnsMissing",
  "columnsRepeated",
  "decisionMissing",
  "nothingSelected",
  "excelNotEditable",
  "duplicateCode",
  "insufficientStock",
  "wrongPassword",
  "aiOff",
  "aiBusy",
  "aiUnavailable",
  "aiLimit",
  "unexpected",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class AppError extends Error {
  /** Next.js xato matnini brauzerga bermaydi, digest'ni beradi: xato sahifasi sababni shundan biladi. */
  readonly digest: string;

  constructor(
    readonly code: ErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "AppError";
    this.digest = code;
  }
}
