"use client";

import { Box, Heading, Text, VStack } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { Projects } from "@/features/projects/Projects";
import { BiobankStoragesAdmin } from "./components/BiobankStoragesAdmin";
import { BiomaterialTypesAdmin } from "./components/BiomaterialTypesAdmin";
import { LocationsAdmin } from "./components/LocationsAdmin";
import { StandsAdmin } from "./components/StandsAdmin";
import { StandTypesAdmin } from "./components/StandTypesAdmin";
import { StatusesAdmin } from "./components/StatusesAdmin";

export function ReferenceData() {
  const [activeTab, setActiveTab] = useState("projects");
  const { can } = useAuth();
  const canManageRefs = can("manage_refs");
  const canManageStands = can("manage_stands");

  useEffect(() => {
    if (!canManageRefs && canManageStands && activeTab !== "stands") {
      setActiveTab("stands");
    }
  }, [activeTab, canManageRefs, canManageStands]);

  if (!canManageRefs && !canManageStands) {
    return (
      <Box
        padding="4"
        backgroundColor="white"
        borderWidth="1px"
        borderColor="#D8E3EA"
        borderRadius="lg"
      >
        <Text color="#475569">Раздел доступен только сотрудникам биобанка</Text>
      </Box>
    );
  }

  return (
    <VStack align="stretch" gap="3" width="full" minWidth="0" overflow="hidden">
      <Heading as="h1" size="lg" color="#0F172A">
        Справочники
      </Heading>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          {canManageRefs && <TabsTrigger value="projects">Проекты</TabsTrigger>}
          {canManageStands && <TabsTrigger value="stands">Штативы</TabsTrigger>}
          {canManageRefs && (
            <>
              <TabsTrigger value="stand-types">Типы штативов</TabsTrigger>
              <TabsTrigger value="biomaterials">Биоматериалы</TabsTrigger>
              <TabsTrigger value="locations">Локации</TabsTrigger>
              <TabsTrigger value="storages">Хранилища</TabsTrigger>
              <TabsTrigger value="statuses">Статусы</TabsTrigger>
            </>
          )}
        </TabsList>

        {canManageRefs && (
          <TabsContent value="projects">
            <Projects />
          </TabsContent>
        )}
        {canManageStands && (
          <TabsContent value="stands">
            <StandsAdmin />
          </TabsContent>
        )}
        {canManageRefs && (
          <>
            <TabsContent value="stand-types">
              <StandTypesAdmin />
            </TabsContent>
            <TabsContent value="biomaterials">
              <BiomaterialTypesAdmin />
            </TabsContent>
            <TabsContent value="locations">
              <LocationsAdmin />
            </TabsContent>
            <TabsContent value="storages">
              <BiobankStoragesAdmin />
            </TabsContent>
            <TabsContent value="statuses">
              <StatusesAdmin />
            </TabsContent>
          </>
        )}
      </Tabs>
    </VStack>
  );
}
