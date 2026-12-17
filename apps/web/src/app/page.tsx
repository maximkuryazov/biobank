"use client";

import { Box, Heading, HStack, Spinner, Text, VStack } from "@chakra-ui/react";
import { LogOut } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { ReferenceDataProvider } from "@/contexts/ReferenceDataContext";
import { Profile } from "@/features/profile/Profile";
import { Projects } from "@/features/projects/Projects";
import { ReferenceData } from "@/features/referenceData/ReferenceData";
import { SampleAdd } from "@/features/sampleAdd/SampleAdd";
import { SampleLibrary } from "@/features/sampleLibrary/SampleLibrary";
import { SmartSearch } from "@/features/smartSearch/SmartSearch";
import { Stands } from "@/features/stands/Stands";
import { BlocksPage } from "@/features/locks/locks";
import { RequisitionForm } from "@/features/transfers/transfers";

export default function Home() {
  const { isAuthenticated, isLoading, logout, user } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("library");
  const [isMounted, setIsMounted] = useState(false);
  const [pendingStandBarcode, setPendingStandBarcode] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/login");
      return;
    }

    const savedTab = localStorage.getItem("activeTab");
    if (savedTab) {
      setActiveTab(savedTab);
    }
    setIsMounted(true);
  }, [isLoading, isAuthenticated, router]);

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    localStorage.setItem("activeTab", tab);
  };

  if (isLoading) {
    return (
      <VStack minH="100vh" width="full" justify="center" align="center">
        <Spinner size="xl" />
        <Text color="gray.600">Загрузка...</Text>
      </VStack>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  const renderContent = () => {
    switch (activeTab) {
      case "library":
        return <SampleLibrary />;
      case "projects":
        return <Projects />;
      case "add":
        return (
          <SampleAdd
            pendingStandBarcode={pendingStandBarcode}
            onConsumePendingStandBarcode={() => setPendingStandBarcode(null)}
          />
        );
      case "transfer":
        return <RequisitionForm />;
      case "profile":
        return <Profile />;
      case "smartSearch":
        return <SmartSearch />;
      case "stands":
        return (
          <Stands
            onEditStand={(barcode) => {
              setPendingStandBarcode(barcode);
              handleTabChange("add");
            }}
          />
        );
      case "references":
        return <ReferenceData />;
      case "blocks":
        return <BlocksPage />;  
      default:
        return <SampleLibrary />;
    }
  };

  return (
    <ReferenceDataProvider>
      <HStack minH="100vh" width="full" gap="0" align="stretch">
        {isMounted && (
          <Sidebar activeTab={activeTab} onTabChange={handleTabChange} />
        )}

        <Box
          flex="1"
          display="flex"
          flexDirection="column"
          minWidth="0"
          maxWidth="100%"
          minHeight="100vh"
          overflow="hidden"
        >
          <Box
            width="full"
            backgroundColor="white"
            borderBottomWidth="1px"
            borderBottomColor="gray.200"
            position="sticky"
            top="0"
            zIndex="50"
          >
            <Box px={{ base: "4", md: "6" }} py="3">
              <HStack gap="3" align="center" justify="space-between">
                <HStack gap="3" align="center">
                  <Image
                    src="/logo.png"
                    alt="Logo"
                    width={36}
                    height={36}
                    style={{ borderRadius: "8px" }}
                  />
                  <VStack align="start" gap="0">
                    <Heading as="h1" size="md" color="gray.900">
                      БИМБOS
                    </Heading>
                  </VStack>
                </HStack>
                <HStack gap="3" align="center">
                  <Text fontSize="sm" color="gray.600">
                    {user?.username}
                  </Text>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleLogout}
                    className="flex items-center gap-2"
                  >
                    <LogOut size={16} />
                  </Button>
                </HStack>
              </HStack>
            </Box>
          </Box>

          <Box
            flex="1"
            width="full"
            maxWidth="100%"
            minWidth="0"
            backgroundColor="white"
            p={{ base: "4", md: "6" }}
            overflowX="hidden"
            overflowY="auto"
          >
            {isMounted && renderContent()}
          </Box>
        </Box>
      </HStack>
    </ReferenceDataProvider>
  );
}