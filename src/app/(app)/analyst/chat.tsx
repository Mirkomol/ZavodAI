"use client";

import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { DefaultChatTransport } from "ai/ui";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { NoteText } from "@/components/ai/note-text";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import type { ErrorCode } from "@/lib/errors";
import { houseSpelling } from "@/modules/ai/domain/grounding";

const MAX_QUESTION = 1000;
const MAX_HISTORY = 12;
const EXAMPLES = ["risk", "late", "stock"] as const;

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

export function Chat() {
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
  const busy = status === "submitted" || status === "streaming";
  const links = linksOf(messages);
  const last = messages.at(-1);
  const waiting = busy && (last?.role === "user" || (last ? textOf(last) === "" : true));

  function ask(text: string) {
    if (busy || text.trim() === "") return;
    setUnanswered(false);
    void sendMessage({ text: text.trim() });
    setQuestion("");
  }

  return (
    <div className="grid gap-5">
      {messages.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((key) => (
            <Button
              key={key}
              variant="secondary"
              className="h-auto whitespace-normal py-2 text-left"
              onClick={() => ask(t(`examples.${key}`))}
            >
              {t(`examples.${key}`)}
            </Button>
          ))}
        </div>
      ) : (
        <ol className="grid gap-5" aria-live="polite">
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
              <li
                key={message.id}
                className="max-w-[92%] justify-self-start rounded-[1.25rem] rounded-bl-md bg-steel-100 px-4 py-3"
              >
                <NoteText text={houseSpelling(text)} links={links} />
              </li>
            );
          })}
        </ol>
      )}
      {waiting ? (
        <p role="status" className="animate-pulse text-steel-700 motion-reduce:animate-none">
          {t("looking")}
        </p>
      ) : null}
      {error || unanswered ? (
        <p role="alert" className="text-sm text-late">
          {errors(
            (error && AI_ERRORS.includes(error.message)
              ? error.message
              : "aiUnavailable") as ErrorCode,
          )}
        </p>
      ) : null}
      <form
        ref={formRef}
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          ask(question);
        }}
      >
        <Field label={t("ask")} hint={t("privacy")}>
          {(ids) => (
            <Textarea
              {...ids}
              value={question}
              maxLength={MAX_QUESTION}
              placeholder={t("placeholder")}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  formRef.current?.requestSubmit();
                }
              }}
            />
          )}
        </Field>
        <div>
          {busy ? (
            <Button variant="secondary" onClick={() => void stop()}>
              {t("stop")}
            </Button>
          ) : (
            <Button type="submit" disabled={question.trim() === ""}>
              {t("send")}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
