import { useTranslations } from "next-intl";
import type { Note } from "@/modules/ai/notes";
import { ActionList } from "./action-list";
import { NoteText } from "./note-text";

export function NoteView({ note, links }: { note: Note; links?: Record<string, string> }) {
  const t = useTranslations("analyst");
  return (
    <div className="grid gap-4">
      <NoteText text={note.summary} links={links} />
      {note.actions.length > 0 ? (
        <div>
          <h3 className="mb-2.5 font-semibold">{t("whatToDo")}</h3>
          <ActionList actions={note.actions} links={links} />
        </div>
      ) : null}
    </div>
  );
}
