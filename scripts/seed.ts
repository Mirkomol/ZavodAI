import { createDatabase } from "@/db/client";
import { seedDemo } from "@/db/seed";

const url = process.env.DATABASE_URL;
const password = process.env.DEMO_PASSWORD;
if (!url) throw new Error("DATABASE_URL kiritilmagan");
if (!password)
  throw new Error("DEMO_PASSWORD kiritilmagan: demo xodimlar paroli .env faylida beriladi");

const { db, pool } = createDatabase(url);
try {
  const created = await seedDemo(db, password);
  console.log(created ? "Namuna ma'lumotlar yozildi" : "Baza bösh emas, hech narsa özgartirilmadi");
} finally {
  await pool.end();
}
