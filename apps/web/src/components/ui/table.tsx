import { Table as ChakraTable } from "@chakra-ui/react";
import { forwardRef } from "react";

export const Table = forwardRef<
  HTMLTableElement,
  React.ComponentProps<typeof ChakraTable.Root>
>((props, ref) => {
  return <ChakraTable.Root ref={ref} {...props} />;
});
Table.displayName = "Table";

export const TableHeader = forwardRef<
  HTMLTableSectionElement,
  React.ComponentProps<typeof ChakraTable.Header>
>((props, ref) => {
  return <ChakraTable.Header ref={ref} {...props} />;
});
TableHeader.displayName = "TableHeader";

export const TableBody = forwardRef<
  HTMLTableSectionElement,
  React.ComponentProps<typeof ChakraTable.Body>
>((props, ref) => {
  return <ChakraTable.Body ref={ref} {...props} />;
});
TableBody.displayName = "TableBody";

export const TableRow = forwardRef<
  HTMLTableRowElement,
  React.ComponentProps<typeof ChakraTable.Row>
>((props, ref) => {
  return <ChakraTable.Row ref={ref} {...props} />;
});
TableRow.displayName = "TableRow";

export const TableHead = forwardRef<
  HTMLTableCellElement,
  React.ComponentProps<typeof ChakraTable.ColumnHeader>
>((props, ref) => {
  return <ChakraTable.ColumnHeader ref={ref} {...props} />;
});
TableHead.displayName = "TableHead";

export const TableCell = forwardRef<
  HTMLTableCellElement,
  React.ComponentProps<typeof ChakraTable.Cell> & { className?: string }
>(({ className, ...props }, ref) => {
  return <ChakraTable.Cell ref={ref} className={className} {...props} />;
});
TableCell.displayName = "TableCell";
