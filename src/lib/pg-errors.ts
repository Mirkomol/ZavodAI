/** Drizzle asl PostgreSQL xatosini `cause` ichiga öraydi, shuning uchun zanjir böylab qaraymiz. */
function hasCode(error: unknown, code: string): boolean {
  let current: unknown = error;
  while (current instanceof Error) {
    if ((current as { code?: unknown }).code === code) return true;
    current = current.cause;
  }
  return false;
}

export const isUniqueViolation = (error: unknown) => hasCode(error, "23505");

/** Ikki tranzaksiya bir yozuvni bir vaqtda özgartirganda PostgreSQL ikkinchisini rad etadi. */
export const isSerializationFailure = (error: unknown) => hasCode(error, "40001");
