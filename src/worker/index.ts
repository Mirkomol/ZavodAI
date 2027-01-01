import { PgBoss } from "pg-boss";
import { createDatabase } from "@/db/client";
import { env } from "@/lib/env";
import { purgeAi } from "@/modules/ai/notes";
import { getModel } from "@/modules/ai/provider";
import { publishReport } from "@/modules/ai/reports";
import { REPORT_KINDS } from "@/modules/ai/schema";
import { purgeExcel } from "@/modules/excel/service";
import { scanDeadlines } from "@/modules/notifications/scan";
import { createBot, messageSender, publishCommands } from "@/modules/telegram/bot";
import { saveBotName } from "@/modules/telegram/links";
import { dispatchTelegram } from "@/modules/telegram/outbox";

/*
  Fon jarayoni: muddatlarni tekshiradi va Telegram bilan gaplashadi.
  Sayt usiz ham ishlaydi, faqat eslatmalar chiqmay turadi.
*/
const { DATABASE_URL, APP_URL, APP_TIMEZONE, TELEGRAM_BOT_TOKEN } = env();
const DISPATCH_EVERY_MS = 5_000;
const SCAN_QUEUE = "deadline-scan";
const PURGE_QUEUE = "purge";
const REPORT_QUEUES = { daily: "report-daily", weekly: "report-weekly" } as const;
/** Ish boshlanishidan oldin tayyor bölsin: dushanba haftalik, qolgan ish kunlari kunlik. */
const REPORT_TIMES = { daily: "0 8 * * 2-6", weekly: "0 8 * * 1" } as const;

const { db, pool } = createDatabase(DATABASE_URL);
const boss = new PgBoss({ connectionString: DATABASE_URL });
boss.on("error", (error) => console.error("Navbat xatosi:", error.message));

await boss.start();
await boss.createQueue(SCAN_QUEUE, { retryLimit: 3, retryDelay: 60 });
await boss.work(SCAN_QUEUE, async () => scanDeadlines(db, APP_TIMEZONE));
// Ish vaqtida har soatda. Ishga tushganda ham bir marta: kompyuter öchiq turgan bölishi mumkin.
await boss.schedule(SCAN_QUEUE, "0 8-19 * * *", null, { tz: APP_TIMEZONE });
await boss.send(SCAN_QUEUE);

await boss.createQueue(PURGE_QUEUE, { retryLimit: 3, retryDelay: 60 });
await boss.work(PURGE_QUEUE, async () => {
  await purgeExcel(db);
  await purgeAi(db);
});
await boss.schedule(PURGE_QUEUE, "30 3 * * *", null, { tz: APP_TIMEZONE, missed: "once" });

for (const kind of REPORT_KINDS) {
  const queue = REPORT_QUEUES[kind];
  await boss.createQueue(queue, { retryLimit: 3, retryDelay: 60 });
  await boss.work(queue, async () => publishReport(db, getModel(), kind, APP_TIMEZONE));
  await boss.schedule(queue, REPORT_TIMES[kind], null, { tz: APP_TIMEZONE, missed: "once" });
}

const bot = TELEGRAM_BOT_TOKEN
  ? createBot({
      token: TELEGRAM_BOT_TOKEN,
      db,
      timeZone: APP_TIMEZONE,
      appUrl: APP_URL,
      model: getModel("chat"),
    })
  : null;

let stopping = false;
let dispatching: Promise<unknown> = Promise.resolve();
let timer: NodeJS.Timeout | undefined;

if (bot) {
  const send = messageSender(bot);
  const tick = () => {
    dispatching = dispatchTelegram(db, send, { appUrl: APP_URL, timeZone: APP_TIMEZONE })
      .catch((error: Error) => console.error("Telegram navbati xatosi:", error.message))
      .finally(() => {
        if (!stopping) timer = setTimeout(tick, DISPATCH_EVERY_MS);
      });
  };
  bot
    .start({
      onStart: async ({ username = null }) => {
        await saveBotName(db, username);
        await publishCommands(bot);
        console.log(`Telegram bot ulandi: @${username}`);
        tick();
      },
    })
    .catch(async () => {
      // Token notöğri bölsa ham muddat tekshiruvi ishlashda davom etadi.
      await saveBotName(db, null);
      console.error("Telegram botga ulanib bölmadi. TELEGRAM_BOT_TOKEN ni tekshiring.");
    });
} else {
  await saveBotName(db, null);
  console.log("TELEGRAM_BOT_TOKEN yöq, xabarlar faqat saytda chiqadi");
}
console.log("Fon jarayoni ishga tushdi");

async function shutdown() {
  if (stopping) return;
  stopping = true;
  clearTimeout(timer);
  await bot?.stop();
  await dispatching;
  await boss.stop({ timeout: 10_000 });
  await pool.end();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
