"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import type { Action } from "@/lib/permissions";

interface RequirePermissionProps {
  action: Action;
  fallback?: ReactNode;
  children: ReactNode;
}

export function RequirePermission({
  action,
  fallback = null,
  children,
}: RequirePermissionProps) {
  const { can } = useAuth();
  return can(action) ? children : fallback;
}
