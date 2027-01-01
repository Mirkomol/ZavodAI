import { useTranslations } from "next-intl";
import type { Note } from "@/modules/ai/notes";
import { NoteText } from "./note-text";

export function NoteView({ note, links }: { note: Note; links?: Record<string, string> }) {
  const t = useTranslations("analyst");
  return (
    <div className="grid gap-4">
      <NoteText text={note.summary} links={links} />
      {note.actions.length > 0 ? (
        <div>
          <h3 className="mb-1 font-semibold">{t("whatToDo")}</h3>
          <NoteText text={note.actions.map((action) => `- ${action}`).join("\n")} links={links} />
        </div>
      ) : null}
    </div>
  );
}
