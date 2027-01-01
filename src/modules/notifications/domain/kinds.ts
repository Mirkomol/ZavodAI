export const NOTIFICATION_KINDS = [
  "requisitionWaiting",
  "requisitionReturned",
  "requisitionCancelled",
  "requisitionCompleted",
  "requisitionStuck",
  "deliveryWarn",
  "deliveryLate",
  "deliverySlipped",
  "stockLow",
  "reportDaily",
  "reportWeekly",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type NotificationParams = Record<string, string | number>;

/** Zayavka bosqichdan ötsa, bu xabarlar eskiradi va öqilgan hisoblanadi. */
export const REQUISITION_TODO: NotificationKind[] = [
  "requisitionWaiting",
  "requisitionReturned",
  "requisitionStuck",
];

export const DELIVERY_ALERTS: NotificationKind[] = [
  "deliveryWarn",
  "deliveryLate",
  "deliverySlipped",
];

/** Kechikish davom etsa, har necha kunda qayta eslatiladi. */
const REMIND_EVERY_DAYS = 7;

/** Birinchi kechikkan kuni, keyin har haftada yangi kalit chiqadi. */
export const lateReminderKey = (deliveryId: string, daysLate: number) =>
  `late:${deliveryId}:${Math.floor((daysLate - 1) / REMIND_EVERY_DAYS)}`;

export const MAX_TELEGRAM_ATTEMPTS = 6;

/** Xatodan keyin kutish: 1, 2, 4, 8, 16 daqiqa. Urinish tugasa null. */
export function retryDelayMinutes(attempts: number): number | null {
  return attempts >= MAX_TELEGRAM_ATTEMPTS ? null : 2 ** (attempts - 1);
}
