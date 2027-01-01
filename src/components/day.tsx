import { useFormatter } from "next-intl";

/** Kalendar sanasi (YYYY-MM-DD). Vaqt mintaqasi kunni surib yubormasligi uchun UTC'da formatlanadi. */
export function Day({ value }: { value: string }) {
  const format = useFormatter();
  return (
    <time dateTime={value} className="whitespace-nowrap">
      {format.dateTime(new Date(`${value}T00:00:00Z`), {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "UTC",
      })}
    </time>
  );
}
