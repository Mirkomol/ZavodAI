import { createInterface } from "node:readline";
import { createDatabase } from "@/db/client";
import { createUserInput, insertUser } from "@/modules/identity/service";

/** Namuna ma'lumotsiz, bösh bazada birinchi administratorni ochadi. Qolgan xodimlarni u saytda qöshadi. */
const { DATABASE_URL } = process.env;
if (!DATABASE_URL) throw new Error("DATABASE_URL kiritilmagan");

const terminal = createInterface({ input: process.stdin });
const lines = terminal[Symbol.asyncIterator]();
const answers: string[] = [];
for (const question of ["Ism", "Email", "Parol (kamida 10 belgi, kirgach almashtiring)"]) {
  process.stdout.write(`${question}: `);
  answers.push((await lines.next()).value ?? "");
}
terminal.close();

const [name, email, password] = answers;
const input = createUserInput.safeParse({ name, email, password, role: "admin" });
if (!input.success) {
  console.error("Ma'lumot notöğri: ism kamida 2, parol kamida 10 belgi, email töliq bölsin.");
  process.exit(1);
}
const { db, pool } = createDatabase(DATABASE_URL);
try {
  await db.transaction((tx) => insertUser(tx, input.data));
  console.log("Administrator yaratildi, endi saytga kirishingiz mumkin.");
} finally {
  await pool.end();
}
