export const ROLES = [
  "admin",
  "director",
  "planner",
  "engineer",
  "procurement",
  "finance",
  "warehouse",
] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "users.manage",
  "audit.view",
  "settings.manage",
  "analytics.view",
  "catalog.view",
  "catalog.manage",
  "orders.manage",
  "stock.adjust",
  "suppliers.view",
  "suppliers.manage",
  "prices.view",
  "requisitions.view",
  "requisitions.create",
  "requisitions.approveDirector",
  "requisitions.approveEngineer",
  "requisitions.approveProcurement",
  "requisitions.approveFinance",
  "deliveries.view",
  "deliveries.track",
  "deliveries.receive",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const everyone = [
  "catalog.view",
  "requisitions.view",
  "deliveries.view",
] as const satisfies Permission[];

const GRANTS: Record<Role, ReadonlySet<Permission>> = {
  // Administrator tizimni boshqaradi, lekin zayavkani tasdiqlamaydi: vazifalar ajratilgan.
  admin: new Set<Permission>([
    ...everyone,
    "users.manage",
    "audit.view",
    "settings.manage",
    "analytics.view",
    "catalog.manage",
    "suppliers.view",
    "suppliers.manage",
  ]),
  director: new Set<Permission>([
    ...everyone,
    "audit.view",
    "analytics.view",
    "suppliers.view",
    "prices.view",
    "requisitions.approveDirector",
  ]),
  planner: new Set<Permission>([
    ...everyone,
    "analytics.view",
    "catalog.manage",
    "orders.manage",
    "suppliers.view",
    "requisitions.create",
  ]),
  engineer: new Set<Permission>([...everyone, "catalog.manage", "requisitions.approveEngineer"]),
  procurement: new Set<Permission>([
    ...everyone,
    "analytics.view",
    "suppliers.view",
    "suppliers.manage",
    "prices.view",
    "requisitions.approveProcurement",
    "deliveries.track",
  ]),
  finance: new Set<Permission>([
    ...everyone,
    "analytics.view",
    "suppliers.view",
    "prices.view",
    "requisitions.approveFinance",
  ]),
  warehouse: new Set<Permission>([...everyone, "stock.adjust", "deliveries.receive"]),
};

export function can(role: Role, permission: Permission): boolean {
  return GRANTS[role].has(permission);
}

export function rolesWith(permission: Permission): Role[] {
  return ROLES.filter((role) => can(role, permission));
}
