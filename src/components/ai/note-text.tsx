import Link from "next/link";
import { Fragment, type ReactNode } from "react";

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Hujjat raqamlarini havolaga aylantiradi. Manzil tizimdan keladi, model yozgan havola ishlatilmaydi. */
function withLinks(text: string, links: Record<string, string>): ReactNode {
  const labels = Object.keys(links).sort((a, b) => b.length - a.length);
  if (labels.length === 0) return text;
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}-])(${labels.map(escapeRegExp).join("|")})(?![\\p{L}\\p{N}])`,
    "gu",
  );
  return text.split(pattern).map((part, index) => {
    const href = index % 2 === 1 ? links[part] : undefined;
    const key = `${index}.${part}`;
    return href ? (
      <Link
        key={key}
        href={href}
        className="whitespace-nowrap font-medium text-blueprint hover:underline"
      >
        {part}
      </Link>
    ) : (
      <Fragment key={key}>{part}</Fragment>
    );
  });
}

const withBold = (text: string, links: Record<string, string>) =>
  text
    .split(/\*\*(.+?)\*\*/g)
    .map((part, index) =>
      index % 2 === 1 ? (
        <strong key={`${index}.${part}`}>{withLinks(part, links)}</strong>
      ) : (
        <Fragment key={`${index}.${part}`}>{withLinks(part, links)}</Fragment>
      ),
    );

interface Block {
  list: boolean;
  lines: string[];
}

/** AI matni: abzas, röyxat va qalin yozuv. HTML va rasm hech qachon chiqarilmaydi. */
export function NoteText({ text, links = {} }: { text: string; links?: Record<string, string> }) {
  const blocks: Block[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const item = /^(?:[-*•]|\d+[.)])\s+(.+)$/.exec(line);
    const last = blocks.at(-1);
    if (item?.[1]) {
      if (last?.list) last.lines.push(item[1]);
      else blocks.push({ list: true, lines: [item[1]] });
    } else {
      blocks.push({ list: false, lines: [line.replace(/^#+\s*/, "")] });
    }
  }
  return (
    <div className="grid max-w-prose gap-2">
      {blocks.map((block, index) =>
        block.list ? (
          <ul key={`${index}.list`} className="grid list-disc gap-1 pl-5">
            {block.lines.map((line) => (
              <li key={line}>{withBold(line, links)}</li>
            ))}
          </ul>
        ) : (
          <p key={`${index}.text`}>{withBold(block.lines.join(" "), links)}</p>
        ),
      )}
    </div>
  );
}
