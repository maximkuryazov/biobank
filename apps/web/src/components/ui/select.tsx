"use client";

import { Select as ChakraSelect, createListCollection } from "@chakra-ui/react";
import * as React from "react";

interface SelectProps {
  value?: string;
  onValueChange?: (value: string) => void;
  children: React.ReactNode;
  defaultValue?: string;
}

// Простая обертка которая рендерит детей как есть
export const Select = ({
  value,
  onValueChange,
  children,
  defaultValue,
}: SelectProps) => {
  // Извлекаем items из детей
  const selectItems = React.useMemo(() => {
    const items: { value: string; label: string }[] = [];

    React.Children.forEach(children, (child) => {
      if (React.isValidElement(child)) {
        // Ищем SelectContent
        if (child.type === SelectContent) {
          const contentChild = child as React.ReactElement<{
            children: React.ReactNode;
          }>;
          React.Children.forEach(contentChild.props.children, (item) => {
            if (React.isValidElement(item) && item.type === SelectItem) {
              const itemChild = item as React.ReactElement<{
                value: string;
                children: React.ReactNode;
              }>;
              items.push({
                value: itemChild.props.value,
                label:
                  typeof itemChild.props.children === "string"
                    ? itemChild.props.children
                    : itemChild.props.value,
              });
            }
          });
        }
      }
    });

    return items;
  }, [children]);

  const collection = createListCollection({
    items: selectItems.map((item) => ({
      value: item.value,
      label: item.label,
    })),
  });

  return (
    <ChakraSelect.Root
      collection={collection}
      value={value ? [value] : undefined}
      defaultValue={defaultValue ? [defaultValue] : undefined}
      onValueChange={(e) => onValueChange?.(e.value[0])}
    >
      {children}
    </ChakraSelect.Root>
  );
};

export const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  { children?: React.ReactNode; className?: string }
>(({ children, className }, ref) => {
  return (
    <ChakraSelect.Trigger ref={ref} className={className}>
      {children}
    </ChakraSelect.Trigger>
  );
});
SelectTrigger.displayName = "SelectTrigger";

export const SelectValue = ({ placeholder }: { placeholder?: string }) => {
  return <ChakraSelect.ValueText placeholder={placeholder} />;
};

export const SelectContent = ({ children }: { children: React.ReactNode }) => {
  return (
    <ChakraSelect.Positioner>
      <ChakraSelect.Content>{children}</ChakraSelect.Content>
    </ChakraSelect.Positioner>
  );
};

export const SelectItem = React.forwardRef<
  HTMLDivElement,
  { value: string; children: React.ReactNode }
>(({ value, children }, ref) => {
  return (
    <ChakraSelect.Item ref={ref} item={{ value, label: String(children) }}>
      <ChakraSelect.ItemText>{children}</ChakraSelect.ItemText>
      <ChakraSelect.ItemIndicator />
    </ChakraSelect.Item>
  );
});
SelectItem.displayName = "SelectItem";
