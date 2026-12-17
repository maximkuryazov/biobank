"use client";

import { Box, HStack, Text, VStack } from "@chakra-ui/react";
import { Barcode, FileSpreadsheet } from "lucide-react";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ExcelImport } from "./components/ExcelImport";
import { SampleAddScanner } from "./components/SampleAddScanner";

interface SampleAddProps {
  pendingStandBarcode?: string | null;
  onConsumePendingStandBarcode?: () => void;
}

export function SampleAdd({
  pendingStandBarcode,
  onConsumePendingStandBarcode,
}: SampleAddProps = {}) {
  const [activeTab, setActiveTab] = useState("scanner");
  const [selectedProjectScanner, setSelectedProjectScanner] =
    useState<string>("");

  return (
    <VStack
      gap="3"
      width="full"
      maxWidth="100%"
      minWidth="0"
      flex="1"
      minHeight="0"
      align="stretch"
    >
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <Box paddingBottom="1">
          <TabsList>
            <TabsTrigger value="scanner">
              <HStack gap="2">
                <Barcode size={18} />
                <Text>Управление аликвотами</Text>
              </HStack>
            </TabsTrigger>
            <TabsTrigger value="excel">
              <HStack gap="2">
                <FileSpreadsheet size={18} />
                <Text>Импорт Excel</Text>
              </HStack>
            </TabsTrigger>
          </TabsList>
        </Box>

        <TabsContent value="scanner">
          <SampleAddScanner
            selectedProject={selectedProjectScanner}
            onProjectChange={setSelectedProjectScanner}
            pendingStandBarcode={pendingStandBarcode}
            onConsumePendingStandBarcode={onConsumePendingStandBarcode}
          />
        </TabsContent>

        <TabsContent value="excel">
          <ExcelImport />
        </TabsContent>
      </Tabs>
    </VStack>
  );
}
