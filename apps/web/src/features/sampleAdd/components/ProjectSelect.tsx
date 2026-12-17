"use client";

import { Box, HStack, NativeSelect, Text } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import { useDraft } from "@/contexts/DraftProvider";
import type { Project } from "@/types/sample";
import { LINEAR } from "../lib/tokens";

type ProjectsLoadError =
  | { kind: "unauthorized" }
  | { kind: "other"; message: string }
  | null;

interface ProjectSelectProps {
  projects: Project[];
  selectedProject: string;
  projectsLoadError: ProjectsLoadError;
  onProjectChange: (project: string) => void;
}

export function ProjectSelect({
  projects,
  selectedProject,
  projectsLoadError,
  onProjectChange,
}: ProjectSelectProps) {
  const draft = useDraft();

  return (
    <HStack gap="2" align="center">
      <Text
        fontSize="11px"
        textTransform="uppercase"
        letterSpacing="0.06em"
        fontWeight="600"
        color={LINEAR.textMuted}
        minWidth="55px"
      >
        Проект
      </Text>
      <Box flex="1">
        <NativeSelect.Root size="sm">
          <NativeSelect.Field
            value={selectedProject}
            onChange={(e) => {
              draft.dispatch({
                type: "SET_PROJECT",
                project_id: e.target.value,
              });
              onProjectChange(e.target.value);
            }}
          >
            <option value="">— выберите —</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.campaign}
              </option>
            ))}
          </NativeSelect.Field>
        </NativeSelect.Root>
        {projectsLoadError && (
          <Box
            mt="1"
            paddingX="2"
            paddingY="1.5"
            borderWidth="1px"
            borderColor={LINEAR.danger}
            borderRadius="4px"
            backgroundColor="red.50"
          >
            <Text fontSize="11px" color={LINEAR.danger}>
              {projectsLoadError.kind === "unauthorized"
                ? "Сессия истекла. Войдите заново, чтобы продолжить."
                : `Не удалось загрузить проекты: ${projectsLoadError.message}`}
            </Text>
            {projectsLoadError.kind === "unauthorized" && (
              <Button
                mt="1"
                size="xs"
                variant="outline"
                onClick={() => {
                  window.location.href = "/login";
                }}
              >
                Перелогиниться
              </Button>
            )}
          </Box>
        )}
      </Box>
    </HStack>
  );
}
