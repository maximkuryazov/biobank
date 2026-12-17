export const Permission = {
  READ: "read",
  WRITE: "write",
  DELETE: "delete",
  MANAGE_USERS: "manage_users",
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

export const Role = {
  ADMIN: "admin",
  LABORANT: "laborant",
  MONITOR: "monitor",
} as const;

export type Role = (typeof Role)[keyof typeof Role];

export const rolePermissions: Record<Role, Permission[]> = {
  [Role.ADMIN]: [
    Permission.READ,
    Permission.WRITE,
    Permission.DELETE,
    Permission.MANAGE_USERS,
  ],
  [Role.LABORANT]: [Permission.READ, Permission.WRITE],
  [Role.MONITOR]: [Permission.READ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  const permissions = rolePermissions[role];
  return permissions?.includes(permission) ?? false;
}

export function isValidRole(role: string): role is Role {
  return Object.values(Role).includes(role as Role);
}
