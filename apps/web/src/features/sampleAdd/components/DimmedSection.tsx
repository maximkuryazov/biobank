import { Box, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { LINEAR } from "../lib/tokens";

interface DimmedSectionProps {
  active: boolean;
  hint?: string;
  children: ReactNode;
}

export function DimmedSection({ active, hint, children }: DimmedSectionProps) {
  return (
    <Box
      position="relative"
      opacity={active ? 1 : 0.4}
      pointerEvents={active ? "auto" : "none"}
      aria-disabled={!active || undefined}
      transition="opacity 150ms ease"
    >
      {children}
      {!active && hint && (
        <Text fontSize="xs" color={LINEAR.textFaint} mt="2" fontStyle="italic">
          {hint}
        </Text>
      )}
    </Box>
  );
}
