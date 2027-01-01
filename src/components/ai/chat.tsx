"use client";

import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { DefaultChatTransport } from "ai/ui";
import { ArrowUp, PackageMinus, ShieldAlert, Square, Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { ErrorCode } from "@/lib/errors";
import { houseSpelling } from "@/modules/ai/domain/grounding";
import { AiOrb } from "./ai-orb";
import { NoteText } from "./note-text";

const MAX_QUESTION = 1000;
const MAX_HISTORY = 12;
const EXAMPLES = [
  { key: "risk", icon: ShieldAlert },
  { key: "late", icon: Truck },
  { key: "stock", icon: PackageMinus },
] as const;

const textOf = (message: UIMessage) =>
  message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");

/** Vositalar qaytargan hujjat manzillari: javobdagi raqamlar shular bilan havolaga aylanadi. */
function linksOf(messages: UIMessage[]): Record<string, string> {
  const links: Record<string, string> = {};
  for (const part of messages.flatMap((message) => message.parts)) {
    if ("output" in part && part.output && typeof part.output === "object") {
      Object.assign(links, (part.output as { links?: Record<string, string> }).links);
    }
  }
  return links;
}

const transport = new DefaultChatTransport<UIMessage>({
  api: "/api/chat",
  // Serverga faqat oxirgi savol-javoblar matni ketadi.
  prepareSendMessagesRequest: ({ messages }) => ({
    body: {
      messages: messages
        .map((message) => ({ role: message.role, text: textOf(message).slice(0, 8000) }))
        .filter((message) => message.text.trim() !== "")
        .slice(-MAX_HISTORY),
    },
  }),
});

const AI_ERRORS: readonly string[] = ["aiOff", "aiBusy", "aiLimit", "invalidInput", "forbidden"];

/** `ai-surface` ustida turadi: savollar shaffof, javoblar oq fonda. */
export function Chat({ className }: { className?: string }) {
  const t = useTranslations("analyst");
  const errors = useTranslations("errors");
  // Javob matnsiz tugasa (masalan vaqti tugab uzilsa) jim qolmaymiz. Xodim özi töxtatgani xato emas.
  const [unanswered, setUnanswered] = useState(false);
  const { messages, sendMessage, status, stop, error } = useChat({
    transport,
    onFinish: ({ message, isAbort, isError }) =>
      setUnanswered(!isAbort && !isError && textOf(message).trim() === ""),
  });
  const [question, setQuestion] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const busy = status === "submitted" || status === "streaming";
  const links = linksOf(messages);
  const last = messages.at(-1);
  const waiting = busy && (last?.role === "user" || (last ? textOf(last) === "" : true));

  // Yangi matn kelgani sari suhbatning oxiri körinib turadi, sahifaning özi siljimaydi.
  useEffect(() => {
    if (messages.length > 0) logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages]);

  function ask(text: string) {
    if (busy || text.trim() === "") return;
    setUnanswered(false);
    void sendMessage({ text: text.trim() });
    setQuestion("");
  }

  return (
    <div className={cn("grid grid-cols-1 gap-3", className)}>
      {messages.length > 0 ? (
        <div
          ref={logRef}
          className="relative max-h-[26rem] overflow-y-auto rounded-[1.25rem] bg-sheet p-4 text-ink"
        >
          <ol className="grid gap-4" aria-live="polite">
            {messages.map((message) => {
              const text = textOf(message);
              if (!text) return null;
              return message.role === "user" ? (
                <li
                  key={message.id}
                  className="max-w-[85%] justify-self-end rounded-[1.25rem] rounded-br-md bg-blueprint px-4 py-2.5 text-white"
                >
                  <span className="sr-only">{t("you")}: </span>
                  {text}
                </li>
              ) : (
                <li key={message.id} className="flex items-start gap-3">
                  <AiOrb className="mt-0.5 size-7" />
                  <NoteText text={houseSpelling(text)} links={links} />
                </li>
              );
            })}
          </ol>
          {waiting ? (
            <p role="status" className="mt-4 flex items-center gap-3 text-steel-700">
              <AiOrb busy className="size-7" />
              {t("looking")}
            </p>
          ) : null}
          {error || unanswered ? (
            <p role="alert" className="mt-4 text-sm text-late">
              {errors(
                (error && AI_ERRORS.includes(error.message)
                  ? error.message
                  : "aiUnavailable") as ErrorCode,
              )}
            </p>
          ) : null}
        </div>
      ) : null}
      <form
        ref={formRef}
        className="flex items-end gap-2 rounded-[1.625rem] bg-sheet p-1.5 pl-5 shadow-lg focus-within:outline-3 focus-within:outline-white/60"
        onSubmit={(event) => {
          event.preventDefault();
          ask(question);
        }}
      >
        <textarea
          rows={1}
          value={question}
          maxLength={MAX_QUESTION}
          aria-label={t("ask")}
          aria-describedby={hintId}
          placeholder={t("placeholder")}
          className="field-sizing-content max-h-32 min-w-0 flex-1 resize-none self-center py-2 text-base text-ink outline-none placeholder:text-steel-500"
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
        />
        {busy ? (
          <button
            type="button"
            aria-label={t("stop")}
            title={t("stop")}
            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-ink text-white"
            onClick={() => void stop()}
          >
            <Square aria-hidden className="size-3.5 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            aria-label={t("send")}
            title={t("send")}
            disabled={question.trim() === ""}
            className="ai-gradient grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-white transition active:scale-95 disabled:cursor-default disabled:opacity-45"
          >
            <ArrowUp aria-hidden className="size-5" strokeWidth={2.5} />
          </button>
        )}
      </form>
      {messages.length === 0 ? (
        <ul className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
          {EXAMPLES.map(({ key, icon: Icon }) => (
            <li key={key} className="shrink-0">
              <button
                type="button"
                className="flex cursor-pointer items-center gap-2 rounded-full bg-white/15 px-3.5 py-2 text-left text-sm font-medium transition hover:bg-white/25"
                onClick={() => ask(t(`examples.${key}`))}
              >
                <Icon aria-hidden className="size-4 shrink-0" />
                {t(`examples.${key}`)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p id={hintId} className="text-xs leading-relaxed text-white/90">
        {t("privacy")}
      </p>
    </div>
  );
}
