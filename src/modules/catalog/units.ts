export const UNITS = ["pcs", "m", "kg", "set", "l"] as const;
export type Unit = (typeof UNITS)[number];
