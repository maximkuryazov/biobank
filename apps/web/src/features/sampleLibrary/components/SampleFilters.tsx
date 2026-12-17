import {
  Badge,
  Box,
  Button,
  Field,
  Grid,
  GridItem,
  Input,
  NativeSelect,
  Text,
} from "@chakra-ui/react";
import { Search, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

interface RefOption {
  id: string;
  name: string;
}

interface ProjectOption {
  id: string;
  campaign: string;
}

interface SampleFiltersProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedProject: string;
  onProjectChange: (value: string) => void;
  selectedLocation: string;
  onLocationChange: (value: string) => void;
  selectedStorage: string;
  onStorageChange: (value: string) => void;
  selectedBiomaterial: string;
  onBiomaterialChange: (value: string) => void;
  selectedStatus: string;
  onStatusChange: (value: string) => void;
  lockStatus: string;
  onLockStatusChange: (value: string) => void;
  visitNumber: string;
  onVisitNumberChange: (value: string) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  dateError?: string;
  projects: ProjectOption[];
  locations: RefOption[];
  storages: RefOption[];
  biomaterials: RefOption[];
  statuses: RefOption[];
}

export const SampleFilters = ({
  searchQuery,
  onSearchChange,
  selectedProject,
  onProjectChange,
  selectedLocation,
  onLocationChange,
  selectedStorage,
  onStorageChange,
  selectedBiomaterial,
  onBiomaterialChange,
  selectedStatus,
  onStatusChange,
  lockStatus,
  onLockStatusChange,
  visitNumber,
  onVisitNumberChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  dateError,
  projects,
  locations,
  storages,
  biomaterials,
  statuses,
}: SampleFiltersProps) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const activeAdvancedCount = [
    selectedLocation !== "all",
    selectedStorage !== "all",
    selectedBiomaterial !== "all",
    lockStatus !== "all",
    Boolean(visitNumber),
    Boolean(dateFrom),
    Boolean(dateTo),
  ].filter(Boolean).length;

  return (
    <Box
      width="full"
      backgroundColor="#FFFFFF"
      borderColor="#D8E3EA"
      borderRadius="md"
      borderWidth="1px"
      boxShadow="0 6px 18px rgba(15, 23, 42, 0.04)"
      p="2.5"
    >
      <Grid
        templateColumns={{
          base: "1fr",
          md: "minmax(220px, 1.2fr) minmax(180px, 1fr) minmax(180px, 1fr) auto",
        }}
        gap="2"
        alignItems="end"
        width="full"
      >
        <GridItem>
          <Field.Root width="full">
            <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
              Поиск
            </Field.Label>
            <Box position="relative" width="full">
              <Input
                width="full"
                placeholder="Введите штрихкод или ЛВЛ-код"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                style={{ paddingLeft: "2.5rem" }}
                borderWidth="1px"
                borderColor="#D8E3EA"
                borderRadius="md"
                fontSize="sm"
                height="36px"
                _focus={{
                  borderColor: "#0F766E",
                  boxShadow: "0 0 0 1px #0F766E",
                }}
                _hover={{ borderColor: "#94A3B8" }}
              />
              <Search
                style={{
                  position: "absolute",
                  left: "0.75rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: "1rem",
                  height: "1rem",
                  color: "#64748B",
                  pointerEvents: "none",
                }}
              />
            </Box>
          </Field.Root>
        </GridItem>

        <GridItem>
          <Field.Root width="full">
            <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
              Проект
            </Field.Label>
            <NativeSelect.Root width="full">
              <NativeSelect.Field
                width="full"
                value={selectedProject}
                onChange={(e) => onProjectChange(e.target.value)}
                borderWidth="1px"
                borderColor="#D8E3EA"
                borderRadius="md"
                fontSize="sm"
                height="36px"
                paddingX="3"
                backgroundColor="white"
                _focus={{
                  borderColor: "#0F766E",
                  boxShadow: "0 0 0 1px #0F766E",
                }}
                _hover={{ borderColor: "#94A3B8" }}
              >
                <option value="all">Все проекты</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.campaign}
                  </option>
                ))}
              </NativeSelect.Field>
            </NativeSelect.Root>
          </Field.Root>
        </GridItem>

        <GridItem>
          <Field.Root width="full">
            <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
              Статус
            </Field.Label>
            <NativeSelect.Root width="full">
              <NativeSelect.Field
                width="full"
                value={selectedStatus}
                onChange={(e) => onStatusChange(e.target.value)}
                borderWidth="1px"
                borderColor="#D8E3EA"
                borderRadius="md"
                fontSize="sm"
                height="36px"
                paddingX="3"
                backgroundColor="white"
                _focus={{
                  borderColor: "#0F766E",
                  boxShadow: "0 0 0 1px #0F766E",
                }}
                _hover={{ borderColor: "#94A3B8" }}
              >
                <option value="all">Все статусы</option>
                {statuses.map((status) => (
                  <option key={status.id} value={status.id}>
                    {status.name}
                  </option>
                ))}
              </NativeSelect.Field>
            </NativeSelect.Root>
          </Field.Root>
        </GridItem>

        <GridItem>
          <Button
            variant={showAdvanced ? "solid" : "outline"}
            colorPalette={showAdvanced ? "teal" : "gray"}
            height="36px"
            onClick={() => setShowAdvanced((value) => !value)}
          >
            <SlidersHorizontal size={16} />
            {showAdvanced ? "Скрыть фильтры" : "Фильтры"}
            {activeAdvancedCount > 0 && (
              <Badge colorPalette="teal" borderRadius="full">
                {activeAdvancedCount}
              </Badge>
            )}
          </Button>
        </GridItem>
      </Grid>

      {showAdvanced && (
        <Grid
          templateColumns={{ base: "1fr", sm: "1fr 1fr", md: "repeat(5, 1fr)" }}
          gap="2"
          width="full"
          mt="2"
        >
          <GridItem>
            <Field.Root width="full">
              <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
                Локация
              </Field.Label>
              <NativeSelect.Root width="full">
                <NativeSelect.Field
                  width="full"
                  value={selectedLocation}
                  onChange={(e) => onLocationChange(e.target.value)}
                  borderWidth="1px"
                  borderColor="#D8E3EA"
                  borderRadius="md"
                  fontSize="sm"
                  height="36px"
                  paddingX="3"
                  backgroundColor="white"
                  _focus={{
                    borderColor: "#0F766E",
                    boxShadow: "0 0 0 1px #0F766E",
                  }}
                  _hover={{ borderColor: "#94A3B8" }}
                >
                  <option value="all">Все локации</option>
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </NativeSelect.Field>
              </NativeSelect.Root>
            </Field.Root>
          </GridItem>

          <GridItem>
            <Field.Root width="full">
              <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
                Хранилище
              </Field.Label>
              <NativeSelect.Root width="full">
                <NativeSelect.Field
                  width="full"
                  value={selectedStorage}
                  onChange={(e) => onStorageChange(e.target.value)}
                  borderWidth="1px"
                  borderColor="#D8E3EA"
                  borderRadius="md"
                  fontSize="sm"
                  height="36px"
                  paddingX="3"
                  backgroundColor="white"
                  _focus={{
                    borderColor: "#0F766E",
                    boxShadow: "0 0 0 1px #0F766E",
                  }}
                  _hover={{ borderColor: "#94A3B8" }}
                >
                  <option value="all">Все хранилища</option>
                  {storages.map((storage) => (
                    <option key={storage.id} value={storage.id}>
                      {storage.name}
                    </option>
                  ))}
                </NativeSelect.Field>
              </NativeSelect.Root>
            </Field.Root>
          </GridItem>

          <GridItem>
            <Field.Root width="full">
              <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
                Тип биоматериала
              </Field.Label>
              <NativeSelect.Root width="full">
                <NativeSelect.Field
                  width="full"
                  value={selectedBiomaterial}
                  onChange={(e) => onBiomaterialChange(e.target.value)}
                  borderWidth="1px"
                  borderColor="#D8E3EA"
                  borderRadius="md"
                  fontSize="sm"
                  height="36px"
                  paddingX="3"
                  backgroundColor="white"
                  _focus={{
                    borderColor: "#0F766E",
                    boxShadow: "0 0 0 1px #0F766E",
                  }}
                  _hover={{ borderColor: "#94A3B8" }}
                >
                  <option value="all">Все типы</option>
                  {biomaterials.map((biomaterial) => (
                    <option key={biomaterial.id} value={biomaterial.id}>
                      {biomaterial.name}
                    </option>
                  ))}
                </NativeSelect.Field>
              </NativeSelect.Root>
            </Field.Root>
          </GridItem>

          <GridItem>
            <Field.Root width="full">
              <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
                № визита
              </Field.Label>
              <Input
                type="number"
                width="full"
                placeholder="Номер визита"
                value={visitNumber}
                onChange={(e) => onVisitNumberChange(e.target.value)}
                borderWidth="1px"
                borderColor="#D8E3EA"
                borderRadius="md"
                fontSize="sm"
                height="36px"
                _focus={{
                  borderColor: "#0F766E",
                  boxShadow: "0 0 0 1px #0F766E",
                }}
                _hover={{ borderColor: "#94A3B8" }}
              />
            </Field.Root>
          </GridItem>

          <GridItem>
            <Field.Root width="full">
              <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
                Добавлен с
              </Field.Label>
              <Input
                type="date"
                width="full"
                value={dateFrom}
                onChange={(e) => onDateFromChange(e.target.value)}
                borderWidth="1px"
                borderColor={dateError ? "red.500" : "gray.300"}
                borderRadius="md"
                fontSize="sm"
                height="36px"
                paddingX="3"
                backgroundColor="white"
                _focus={{
                  borderColor: dateError ? "red.500" : "#0F766E",
                  boxShadow: dateError
                    ? "0 0 0 1px var(--chakra-colors-red-500)"
                    : "0 0 0 1px #0F766E",
                }}
                _hover={{ borderColor: dateError ? "red.500" : "#94A3B8" }}
              />
            </Field.Root>
          </GridItem>

          <GridItem>
            <Field.Root width="full">
              <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
                Добавлен по
              </Field.Label>
              <Input
                type="date"
                width="full"
                value={dateTo}
                onChange={(e) => onDateToChange(e.target.value)}
                borderWidth="1px"
                borderColor={dateError ? "red.500" : "gray.300"}
                borderRadius="md"
                fontSize="sm"
                height="36px"
                paddingX="3"
                backgroundColor="white"
                _focus={{
                  borderColor: dateError ? "red.500" : "#0F766E",
                  boxShadow: dateError
                    ? "0 0 0 1px var(--chakra-colors-red-500)"
                    : "0 0 0 1px #0F766E",
                }}
                _hover={{ borderColor: dateError ? "red.500" : "#94A3B8" }}
              />
              {dateError && (
                <Text color="red.500" fontSize="xs" mt="1">
                  {dateError}
                </Text>
              )}
            </Field.Root>
          </GridItem>

          <GridItem>
            <Field.Root width="full">
              <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
                Блокировка
              </Field.Label>
              <NativeSelect.Root width="full">
                <NativeSelect.Field
                  width="full"
                  value={lockStatus}
                  onChange={(e) => onLockStatusChange(e.target.value)}
                  borderWidth="1px"
                  borderColor="#D8E3EA"
                  borderRadius="md"
                  fontSize="sm"
                  height="36px"
                  paddingX="3"
                  backgroundColor="white"
                  _focus={{
                    borderColor: "#0F766E",
                    boxShadow: "0 0 0 1px #0F766E",
                  }}
                  _hover={{ borderColor: "#94A3B8" }}
                >
                  <option value="all">Все</option>
                  <option value="locked">Заблокированные</option>
                  <option value="unlocked">Незаблокированные</option>
                </NativeSelect.Field>
              </NativeSelect.Root>
            </Field.Root>
          </GridItem>
        </Grid>
      )}
    </Box>
  );
};
