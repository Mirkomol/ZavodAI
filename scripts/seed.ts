import { createDatabase } from "@/db/client";
import { seedDemo } from "@/db/seed";

const { DATABASE_URL, DEMO_PASSWORD, APP_TIMEZONE = "Asia/Tashkent" } = process.env;
if (!DATABASE_URL) throw new Error("DATABASE_URL kiritilmagan");
if (!DEMO_PASSWORD || DEMO_PASSWORD.length < 10) {
  throw new Error("DEMO_PASSWORD kamida 10 belgi bölishi kerak (.env)");
}

const { db, pool } = createDatabase(DATABASE_URL);
try {
  const created = await seedDemo(db, { password: DEMO_PASSWORD, timeZone: APP_TIMEZONE });
  console.log(created ? "Namuna ma'lumotlar yozildi" : "Baza bösh emas, hech narsa özgartirilmadi");
} finally {
  await pool.end();
}
