export type Role = "admin" | "laborant" | "monitor";
export type Action =
  | "read"
  | "write"
  | "delete"
  | "manage_refs"
  | "manage_stands";

const ROLE_ACTIONS: Record<Role, Action[]> = {
  admin: ["read", "write", "delete", "manage_refs", "manage_stands"],
  laborant: ["read", "write", "manage_stands"],
  monitor: ["read"],
};

export function can(role: string | undefined, action: Action): boolean {
  if (!role) return false;
  const actions = ROLE_ACTIONS[role as Role];
  return actions?.includes(action) ?? false;
}
