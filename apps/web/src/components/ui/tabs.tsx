"use client";

import { Box, Tabs as ChakraTabs } from "@chakra-ui/react";
import { forwardRef } from "react";

interface TabsProps {
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  children: React.ReactNode;
}

export const Tabs = ({
  value,
  onValueChange,
  className,
  children,
}: TabsProps) => {
  return (
    <ChakraTabs.Root
      value={value}
      onValueChange={(e) => onValueChange?.(e.value as string)}
      className={className}
      variant="enclosed"
      width="100%"
    >
      {children}
    </ChakraTabs.Root>
  );
};

export const TabsList = forwardRef<
  HTMLDivElement,
  { className?: string; children: React.ReactNode }
>(({ className, children }, ref) => {
  return (
    <Box
      ref={ref}
      className={className}
      display="flex"
      gap="2"
      marginBottom="3"
      padding="1"
      backgroundColor="white"
      borderWidth="1px"
      borderColor="#D8E3EA"
      borderRadius="lg"
      boxShadow="0 8px 24px rgba(15, 23, 42, 0.04)"
      flexWrap="wrap"
      width="fit-content"
      maxWidth="100%"
    >
      {children}
    </Box>
  );
});
TabsList.displayName = "TabsList";

export const TabsTrigger = forwardRef<
  HTMLButtonElement,
  {
    value: string;
    className?: string;
    children: React.ReactNode;
    disabled?: boolean;
  }
>(({ value, className, children, disabled }, ref) => {
  return (
    <ChakraTabs.Trigger
      ref={ref}
      value={value}
      className={className}
      paddingX="4"
      paddingY="2"
      fontSize={{ base: "sm", md: "md" }}
      fontWeight="700"
      color="#475569"
      borderRadius="md"
      disabled={disabled}
      _selected={{
        color: "#075985",
        backgroundColor: "#E0F2FE",
        boxShadow: "inset 0 -2px 0 #0F766E",
      }}
      _hover={{
        color: disabled ? "#475569" : "#0F172A",
        backgroundColor: disabled ? "transparent" : "#F8FAFC",
      }}
      _disabled={{
        opacity: 0.4,
        cursor: "not-allowed",
      }}
      transition="all 0.2s"
      cursor={disabled ? "not-allowed" : "pointer"}
      bg="transparent"
    >
      {children}
    </ChakraTabs.Trigger>
  );
});
TabsTrigger.displayName = "TabsTrigger";

export const TabsContent = forwardRef<
  HTMLDivElement,
  { value: string; className?: string; children: React.ReactNode }
>(({ value, className, children }, ref) => {
  return (
    <ChakraTabs.Content
      ref={ref}
      value={value}
      className={className}
      marginTop="0"
      width="100%"
    >
      {children}
    </ChakraTabs.Content>
  );
});
TabsContent.displayName = "TabsContent";
