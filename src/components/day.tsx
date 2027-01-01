import { formatDay, formatMoment } from "@/lib/dates";
import { env } from "@/lib/env";

export function Day({ value }: { value: string }) {
  return (
    <time dateTime={value} className="whitespace-nowrap">
      {formatDay(value)}
    </time>
  );
}

/** Voqea vaqti zavod mintaqasida: 01.02.2027 18:05. */
export function Moment({ value }: { value: Date }) {
  return (
    <time dateTime={value.toISOString()} className="whitespace-nowrap">
      {formatMoment(value, env().APP_TIMEZONE)}
    </time>
  );
}
