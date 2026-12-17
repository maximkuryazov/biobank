import { useState } from "react";
import { toaster } from "@/components/ui/toaster";
import type { Transfer, TransferStatus } from "@/types/sample";

export const useMoveTransfer = (initialTransfers: Transfer[]) => {
  const [transfers, setTransfers] = useState<Transfer[]>(initialTransfers);

  const createTransfer = (
    sampleId: string,
    fromLocationId: string,
    fromLocationName: string,
    toLocationId: string,
    toLocationName: string,
    notes: string,
  ): boolean => {
    if (!sampleId || !toLocationId) {
      toaster.create({
        title: "Ошибка",
        description: "Выберите образец и локацию назначения",
        type: "error",
      });
      return false;
    }

    const newTransfer: Transfer = {
      id: `MVE-${Date.now()}`,
      sample_id: sampleId,
      from_location_id: fromLocationId,
      from_location_name: fromLocationName,
      to_location_id: toLocationId,
      to_location_name: toLocationName,
      transfer_date: new Date().toISOString(),
      status: "pending",
      notes,
      initiated_by: "Current User",
    };

    setTransfers([newTransfer, ...transfers]);
    toaster.create({
      title: "Успех",
      description: "Перемещение инициировано",
      type: "success",
    });
    return true;
  };

  const updateTransferStatus = (id: string, status: TransferStatus) => {
    setTransfers(transfers.map((t) => (t.id === id ? { ...t, status } : t)));
    toaster.create({
      title: "Успех",
      description: "Статус обновлен",
      type: "success",
    });
  };

  const getStatusColorPalette = (
    status: TransferStatus,
  ): "yellow" | "blue" | "green" | "red" => {
    switch (status) {
      case "pending":
        return "yellow";
      case "in_transit":
        return "blue";
      case "completed":
        return "green";
      case "cancelled":
        return "red";
    }
  };

  const getStatusLabel = (status: TransferStatus): string => {
    const labels: Record<TransferStatus, string> = {
      pending: "Ожидает",
      in_transit: "В пути",
      completed: "Завершена",
      cancelled: "Отменена",
    };
    return labels[status];
  };

  return {
    transfers,
    createTransfer,
    updateTransferStatus,
    getStatusColorPalette,
    getStatusLabel,
  };
};
