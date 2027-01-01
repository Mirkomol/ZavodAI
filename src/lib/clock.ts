import { todayIn } from "./dates";
import { env } from "./env";

/** Zavod vaqti böyicha bugungi sana. */
export const today = () => todayIn(env().APP_TIMEZONE);
