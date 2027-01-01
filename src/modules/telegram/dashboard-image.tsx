import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { ImageResponse } from "next/og";
import type { CSSProperties, ReactNode } from "react";
import type { Locale } from "@/i18n/locales";
import { formatDay } from "@/lib/dates";
import type { ReportKind } from "@/modules/ai/schema";
import { riskTone } from "@/modules/analytics/domain/readiness";
import type { Dashboard } from "@/modules/analytics/service";
import { translatorFor } from "@/modules/notifications/render";

/*
  Hisobot rasmi: rahbar saytga kirmasdan butun holatni telefonda köradi.
  Rasm Telegram serverida qoladi, shuning uchun narx va mijoz nomi chizilmaydi.
  Ranglar globals.css dagi bilan bir xil.
*/
const WIDTH = 1080;
const HEIGHT = 1440;
const MAX_ROWS = 5;
const BAR_HEIGHT = 120;

const INK = "#1d1d1f";
const MUTED = "#4b4b50";
const LINE = "#e3e3e8";
const BLUE = "#0069d9";
const TONES = {
  late: { mark: "#ff3b30", text: "#c0190f", soft: "#ffe7e5" },
  warn: { mark: "#ff9f0a", text: "#8a4b00", soft: "#fff1d9" },
  ok: { mark: "#30c05a", text: "#146c35", soft: "#e2f8e8" },
} as const;
type Tone = keyof typeof TONES;

const require = createRequire(import.meta.url);
const loadFonts = () =>
  Promise.all(
    (["latin", "cyrillic"] as const).flatMap((script) =>
      ([400, 700] as const).map(async (weight) => ({
        name: `Inter ${script}`,
        data: await readFile(
          require.resolve(`@fontsource/inter/files/inter-${script}-${weight}-normal.woff`),
        ),
        weight,
        style: "normal" as const,
      })),
    ),
  );
let fonts: ReturnType<typeof loadFonts> | undefined;

const row = (style: CSSProperties = {}): CSSProperties => ({ display: "flex", ...style });
const column = (style: CSSProperties = {}): CSSProperties => ({
  display: "flex",
  flexDirection: "column",
  ...style,
});

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={column({ background: "#fff", borderRadius: 32, padding: "26px 32px" })}>
      <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 18 }}>{title}</div>
      {children}
    </div>
  );
}

interface Urgent {
  number: string;
  detail: string;
  state: string;
  tone: Tone;
}

interface ImageOptions {
  data: Dashboard;
  kind: ReportKind;
  day: string;
  locale: Locale;
}

/** Avval qizillar, keyin sariqlar. Saytdagi "E'tibor kerak" röyxati bilan bir xil tartib. */
function urgentRows({ data, locale }: ImageOptions): Urgent[] {
  const t = translatorFor(locale);
  const delivery = (entry: Dashboard["deliveries"]["late"][number]): Urgent => {
    const { tone, daysLeft } = entry.deadline;
    return {
      number: entry.number,
      detail: entry.supplierName,
      state:
        tone === "late"
          ? t("deliveries.daysLate", { days: -daysLeft })
          : t("deliveries.daysLeft", { days: daysLeft }),
      tone,
    };
  };
  const ordersBy = (tone: Tone) =>
    data.orders
      .filter((order) => riskTone(order.risk) === tone)
      .map((order) => ({
        number: order.number,
        detail: `${t("dashboard.dueDate")}: ${formatDay(order.dueDate)}`,
        state: t(`risk.${order.risk}`),
        tone,
      }));
  return [
    ...data.deliveries.late.map(delivery),
    ...data.stuck.map((entry) => ({
      number: entry.number,
      detail: t("dashboard.stuckAt", { stage: t(`stages.${entry.stage}`) }),
      state: t("requisitions.days", { days: entry.days }),
      tone: "late" as const,
    })),
    ...ordersBy("late"),
    ...data.deliveries.warn.map(delivery),
    ...ordersBy("warn"),
  ];
}

function Report(options: ImageOptions) {
  const { data, kind, day, locale } = options;
  const t = translatorFor(locale);
  const { late, warn, ok } = data.deliveries;
  const tiles: { label: string; count: number; alarm: Tone }[] = [
    { label: t("analyst.totals.lateDeliveries"), count: late.length, alarm: "late" },
    { label: t("analyst.totals.stuckRequisitions"), count: data.stuck.length, alarm: "late" },
    {
      label: t("analyst.totals.ordersAtRisk"),
      count: data.orders.filter((order) => order.risk !== "none").length,
      alarm: "late",
    },
    { label: t("analyst.totals.itemsBelowMinimum"), count: data.lowStockCount, alarm: "warn" },
  ];
  const highest = Math.max(1, ...data.floors.map((floor) => floor.total));
  const loads: { tone: Tone; count: number }[] = [
    { tone: "late", count: late.length },
    { tone: "warn", count: warn.length },
    { tone: "ok", count: ok.length },
  ];
  const urgent = urgentRows(options);
  const hidden = urgent.length - MAX_ROWS;

  return (
    <div
      style={column({
        width: "100%",
        height: "100%",
        padding: 40,
        gap: 22,
        background: "#f4f5f8",
        color: INK,
        fontFamily: "Inter latin, Inter cyrillic",
        fontSize: 24,
      })}
    >
      <div
        style={row({
          alignItems: "center",
          justifyContent: "space-between",
          padding: "30px 36px",
          borderRadius: 36,
          color: "#fff",
          background: "linear-gradient(120deg, #0a5fe0, #4b45e0 50%, #8a35c4)",
        })}
      >
        <div style={column()}>
          <div style={{ fontSize: 44, fontWeight: 700 }}>{t(`bot.report.${kind}`)}</div>
          <div style={{ fontSize: 26, marginTop: 4 }}>{t("app.tagline")}</div>
        </div>
        <div style={{ fontSize: 32, fontWeight: 700 }}>{formatDay(day)}</div>
      </div>

      <div style={row({ gap: 18 })}>
        {tiles.map(({ label, count, alarm }) => (
          <div
            key={label}
            style={column({
              flex: 1,
              background: "#fff",
              borderRadius: 32,
              padding: "20px 22px 22px",
            })}
          >
            <div
              style={{
                fontSize: 64,
                fontWeight: 700,
                lineHeight: 1.1,
                color: TONES[count > 0 ? alarm : "ok"].text,
              }}
            >
              {String(count)}
            </div>
            <div style={{ fontSize: 22, marginTop: 6, lineHeight: 1.25 }}>{label}</div>
          </div>
        ))}
      </div>

      <Card title={t("dashboard.pipeline")}>
        <div style={row({ gap: 14 })}>
          {data.floors.map(({ stage, total, stuck }) => (
            <div key={stage} style={column({ flex: 1, alignItems: "center" })}>
              <div
                style={column({
                  height: BAR_HEIGHT + 44,
                  justifyContent: "flex-end",
                  alignItems: "center",
                })}
              >
                <div style={{ fontSize: 30, fontWeight: 700, marginBottom: 6 }}>
                  {String(total)}
                </div>
                <div
                  style={column({
                    width: 64,
                    height: Math.max(6, (total / highest) * BAR_HEIGHT),
                    borderRadius: 10,
                    overflow: "hidden",
                    background: total > 0 ? BLUE : LINE,
                    justifyContent: "flex-end",
                  })}
                >
                  <div
                    style={{
                      height: `${total > 0 ? (stuck / total) * 100 : 0}%`,
                      background: TONES.late.mark,
                    }}
                  />
                </div>
              </div>
              <div style={{ fontSize: 21, marginTop: 10 }}>{t(`stages.${stage}`)}</div>
              <div style={{ fontSize: 19, height: 26, color: TONES.late.text }}>
                {stuck > 0
                  ? t(stage === "delivery" ? "dashboard.lateCount" : "dashboard.stuckCount", {
                      count: stuck,
                    })
                  : ""}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title={t("dashboard.deliveries")}>
        <div style={row({ height: 20, gap: 4, borderRadius: 10, overflow: "hidden" })}>
          {loads
            .filter(({ count }) => count > 0)
            .map(({ tone, count }) => (
              <div key={tone} style={{ flexGrow: count, background: TONES[tone].mark }} />
            ))}
        </div>
        <div style={row({ gap: 40, marginTop: 16 })}>
          {loads.map(({ tone, count }) => (
            <div key={tone} style={row({ alignItems: "center", gap: 10 })}>
              <div
                style={{ width: 16, height: 16, borderRadius: 8, background: TONES[tone].mark }}
              />
              <div style={{ fontSize: 32, fontWeight: 700 }}>{String(count)}</div>
              <div style={{ fontSize: 22 }}>{t(`deliveries.${tone}`)}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card title={t("dashboard.attention")}>
        {urgent.length === 0 ? <div>{t("dashboard.calm")}</div> : null}
        {urgent.slice(0, MAX_ROWS).map((entry, index) => (
          <div
            key={entry.number}
            style={row({
              alignItems: "center",
              padding: "9px 0",
              borderTop: index === 0 ? "none" : `1px solid ${LINE}`,
            })}
          >
            <div style={{ width: 120, fontWeight: 700, color: BLUE }}>{entry.number}</div>
            <div
              style={{
                flex: 1,
                overflow: "hidden",
                whiteSpace: "nowrap",
                textOverflow: "ellipsis",
              }}
            >
              {entry.detail}
            </div>
            <div
              style={{
                fontSize: 21,
                fontWeight: 700,
                padding: "4px 16px",
                marginLeft: 16,
                borderRadius: 20,
                color: TONES[entry.tone].text,
                background: TONES[entry.tone].soft,
              }}
            >
              {entry.state}
            </div>
          </div>
        ))}
        {hidden > 0 ? (
          <div style={{ fontSize: 21, marginTop: 8, color: MUTED }}>
            {t("dashboard.more", { count: hidden })}
          </div>
        ) : null}
      </Card>
    </div>
  );
}

export async function drawDashboard(options: ImageOptions): Promise<Uint8Array> {
  fonts ??= loadFonts();
  const image = new ImageResponse(<Report {...options} />, {
    width: WIDTH,
    height: HEIGHT,
    fonts: await fonts,
  });
  return new Uint8Array(await image.arrayBuffer());
}
