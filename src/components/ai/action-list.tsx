import { NoteText } from "./note-text";

/** AI tavsiyalari muhimlik tartibida. */
export function ActionList({
  actions,
  links,
}: {
  actions: string[];
  links?: Record<string, string>;
}) {
  return (
    <ol className="grid gap-2.5">
      {actions.map((action, index) => (
        <li key={action} className="flex items-start gap-3">
          <span
            aria-hidden
            className="ai-gradient grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
          >
            {index + 1}
          </span>
          <NoteText text={action} links={links} />
        </li>
      ))}
    </ol>
  );
}
