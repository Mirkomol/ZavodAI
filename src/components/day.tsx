/** Kalendar sanasi: bazadagi YYYY-MM-DD ekranda KK.OO.YYYY körinishida (özbek va rus odatiga mos). */
export function formatDay(value: string): string {
  return value.split("-").reverse().join(".");
}

export function Day({ value }: { value: string }) {
  return (
    <time dateTime={value} className="whitespace-nowrap">
      {formatDay(value)}
    </time>
  );
}
