/** Drizzle asl PostgreSQL xatosini `cause` ichiga öraydi, shuning uchun zanjir böylab qaraymiz. */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  while (current instanceof Error) {
    if ((current as { code?: unknown }).code === "23505") return true;
    current = current.cause;
  }
  return false;
}
