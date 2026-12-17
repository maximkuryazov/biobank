"use client";

import { Box, HStack, IconButton, Text, VStack } from "@chakra-ui/react";
import {
  BeakerIcon,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Grid3x3,
  PlusCircle,
  ShieldBan,
  UserCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import type { Action } from "@/lib/permissions";

interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

interface MenuItem {
  id: string;
  label: string;
  icon: typeof UserCircle;
  requires?: Action;
  disabled?: boolean;
}

const menuItems: MenuItem[] = [
  { id: "profile", label: "Профиль", icon: UserCircle },
  { id: "library", label: "Библиотека", icon: BeakerIcon, requires: "read" },
  { id: "add", label: "Аликвоты", icon: PlusCircle, requires: "write" },

  {
    id: "stands",
    label: "Штативы",
    icon: Grid3x3,
    requires: "read",
  },

  {
    id: "blocks",
    label: "Заблокировать",
    icon: ShieldBan,
    requires: "read",
  },
  
  {
    id: "references",
    label: "Справочники",
    icon: BookOpen,
    requires: "manage_refs",
  },
  
];

export function Sidebar({ activeTab, onTabChange }: SidebarProps) {
  const { can } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("sidebarCollapsed");
    if (saved) {
      setCollapsed(saved === "true");
    }
  }, []);

  const toggleCollapsed = () => {
    const newState = !collapsed;
    setCollapsed(newState);
    localStorage.setItem("sidebarCollapsed", String(newState));
  };

  const visibleItems = menuItems.filter(
    (item) => !item.requires || can(item.requires),
  );

  return (
    <Box
      width={collapsed ? "64px" : "220px"}
      minHeight="100vh"
      backgroundColor="#F8FAFC"
      borderRightWidth="1px"
      borderRightColor="#D8E3EA"
      transition="width 0.2s ease"
      position="relative"
      flexShrink={0}
    >
      <VStack gap="1" p="3" pt="14">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const isDisabled = item.disabled === true;

          return (
            <Box
              key={item.id}
              width="full"
              px="3"
              py="2.5"
              borderRadius="md"
              cursor={isDisabled ? "not-allowed" : "pointer"}
              opacity={isDisabled ? 0.4 : 1}
              backgroundColor={isActive ? "#E0F2FE" : "transparent"}
              color={isActive ? "#075985" : "#334155"}
              boxShadow={isActive ? "inset 3px 0 0 #0F766E" : "none"}
              _hover={
                isDisabled
                  ? undefined
                  : { backgroundColor: isActive ? "#E0F2FE" : "#F1F5F9" }
              }
              onClick={isDisabled ? undefined : () => onTabChange(item.id)}
              transition="all 0.15s ease"
              aria-disabled={isDisabled || undefined}
              title={isDisabled ? "Раздел временно недоступен" : undefined}
            >
              <HStack gap="3" justify={collapsed ? "center" : "flex-start"}>
                <Icon size={20} />
                {!collapsed && (
                    <Text fontSize="sm" fontWeight={isActive ? "700" : "500"}>
                      {item.label}
                    </Text>
                )}
              </HStack>
            </Box>
          );
        })}
      </VStack>

      <IconButton
        aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
        size="sm"
        variant="ghost"
        position="absolute"
        top="4"
        left={collapsed ? "50%" : "auto"}
        right={collapsed ? "auto" : "2"}
        transform={collapsed ? "translateX(-50%)" : "none"}
        onClick={toggleCollapsed}
        color="#64748B"
        _hover={{ color: "#0F766E", backgroundColor: "#E0F2FE" }}
      >
        {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
      </IconButton>
    </Box>
  );
}