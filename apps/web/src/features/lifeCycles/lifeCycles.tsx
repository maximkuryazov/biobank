import { Box, Card, HStack, Text, VStack } from "@chakra-ui/react";
import { ArrowRight, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { mockSamples, mockTransfers, workflowSteps } from "@/lib/mockData";
import type { Sample, Transfer } from "@/types/sample";

export function TransferAliquots() {
  const [_samples] = useState<Sample[]>(mockSamples);
  const [transfers, setTransfers] = useState<Transfer[]>(mockTransfers);
  const [selectedSample, setSelectedSample] = useState<string>("");
  const [fromLab] = useState("Lab A - Moscow");
  const [toLab, setToLab] = useState("");
  const [notes, setNotes] = useState("");
  const [_isDialogOpen, setIsDialogOpen] = useState(false);

  const _handleTransfer = () => {
    if (!selectedSample || !toLab) {
      toaster.create({
        title: "Ошибка",
        description: "Выберите образец и лабораторию назначения",
        type: "error",
      });
      return;
    }

    const newTransfer: Transfer = {
      id: `TRF-${Date.now()}`,
      sample_id: selectedSample,
      from_location_id: "",
      from_location_name: fromLab,
      to_location_id: "",
      to_location_name: toLab,
      transfer_date: new Date().toISOString(),
      status: "pending",
      notes,
      initiated_by: "Current User",
    };

    setTransfers([newTransfer, ...transfers]);
    toaster.create({
      title: "Успех",
      description: "Передача инициирована",
      type: "success",
    });

    // Reset form
    setSelectedSample("");
    setToLab("");
    setNotes("");
    setIsDialogOpen(false);
  };

  const _updateTransferStatus = (id: string, status: Transfer["status"]) => {
    setTransfers(transfers.map((t) => (t.id === id ? { ...t, status } : t)));
    toaster.create({
      title: "Успех",
      description: "Статус обновлен",
      type: "success",
    });
  };

  const _getStatusColorPalette = (status: Transfer["status"]) => {
    switch (status) {
      case "pending":
        return "yellow";
      case "in_transit":
        return "blue";
      case "completed":
        return "green";
    }
  };

  const _getStatusLabel = (status: Transfer["status"]) => {
    const labels: Record<Transfer["status"], string> = {
      pending: "Ожидает",
      in_transit: "В пути",
      completed: "Завершена",
      cancelled: "Отменена",
    };
    return labels[status];
  };

  const _getStatusIcon = (status: Transfer["status"]) => {
    switch (status) {
      case "pending":
        return <Clock size={16} color="#d97706" />;
      case "in_transit":
        return (
          <Loader2
            size={16}
            color="#2563eb"
            style={{ animation: "spin 1s linear infinite" }}
          />
        );
      case "completed":
        return <CheckCircle2 size={16} color="#16a34a" />;
      case "cancelled":
        return null;
    }
  };

  // Color mapping for workflow steps
  const getWorkflowColors = (stepId: string) => {
    const colorMap: Record<
      string,
      { bg: string; border: string; text: string }
    > = {
      received: { bg: "blue.50", border: "blue.300", text: "blue.700" },
      stored: { bg: "green.50", border: "green.300", text: "green.700" },
      in_use: { bg: "yellow.50", border: "yellow.300", text: "yellow.700" },
      transferred: {
        bg: "purple.50",
        border: "purple.300",
        text: "purple.700",
      },
      disposed: { bg: "red.50", border: "red.300", text: "red.700" },
    };
    return (
      colorMap[stepId] || {
        bg: "gray.50",
        border: "gray.300",
        text: "gray.700",
      }
    );
  };

  return (
    <VStack gap={{ base: "4", md: "6" }} width="full" align="start">
      {/* Workflow Steps */}
      <Card.Root width="full" boxShadow="sm" borderColor="gray.200">
        <Card.Header>
          <Card.Title fontSize={{ base: "lg", md: "xl" }}>
            Жизненный цикл образца
          </Card.Title>
          <Card.Description>
            Workflow система управления этапами обработки образцов (подобно
            Jira)
          </Card.Description>
        </Card.Header>
        <Card.Body>
          <Box
            overflowX={{ base: "auto", md: "visible" }}
            paddingBottom={{ base: "4", md: "0" }}
          >
            <HStack
              gap={{ base: "3", md: "4" }}
              width="full"
              minWidth="min-content"
            >
              {workflowSteps.map((step, index) => {
                const colors = getWorkflowColors(step.id);
                return (
                  <HStack key={step.id} gap="4" flexShrink={0}>
                    <Box
                      paddingX={{ base: "3", md: "4" }}
                      paddingY={{ base: "2.5", md: "3" }}
                      borderRadius="md"
                      borderWidth="2px"
                      minW={{ base: "140px", md: "160px" }}
                      backgroundColor={colors.bg}
                      borderColor={colors.border}
                      transition="all 0.2s"
                      _hover={{
                        boxShadow: "md",
                        transform: "translateY(-2px)",
                      }}
                    >
                      <Text
                        fontSize={{ base: "sm", md: "base" }}
                        fontWeight="600"
                        color={colors.text}
                        marginBottom="1"
                      >
                        {step.name}
                      </Text>
                      <Text
                        fontSize="xs"
                        color={colors.text}
                        opacity={0.8}
                        lineHeight="1.4"
                      >
                        {step.description}
                      </Text>
                    </Box>
                    {index < workflowSteps.length - 1 && (
                      <ArrowRight
                        size={24}
                        color="#cbd5e1"
                        style={{ flexShrink: 0 }}
                      />
                    )}
                  </HStack>
                );
              })}
            </HStack>
          </Box>
        </Card.Body>
      </Card.Root>
    </VStack>
  );
}
