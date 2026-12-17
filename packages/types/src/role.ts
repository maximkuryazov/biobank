export const Role = {
  ADMIN: "admin",
  LABORANT: "laborant",
  MONITOR: "monitor",
} as const;

export type Role = (typeof Role)[keyof typeof Role];

export interface User {
  username: string;
  role: Role;
}
