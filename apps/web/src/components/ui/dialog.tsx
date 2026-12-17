"use client";

import { Dialog as ChakraDialog } from "@chakra-ui/react";
import { forwardRef } from "react";

export const Dialog = ChakraDialog.Root;

export const DialogTrigger = ChakraDialog.Trigger;

export const DialogContent = forwardRef<
  HTMLDivElement,
  React.ComponentProps<typeof ChakraDialog.Content> & { className?: string }
>(({ className, children, ...props }, ref) => {
  return (
    <ChakraDialog.Backdrop>
      <ChakraDialog.Positioner>
        <ChakraDialog.Content ref={ref} className={className} {...props}>
          {children}
          <ChakraDialog.CloseTrigger />
        </ChakraDialog.Content>
      </ChakraDialog.Positioner>
    </ChakraDialog.Backdrop>
  );
});
DialogContent.displayName = "DialogContent";

export const DialogHeader = forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ ...props }, ref) => {
  return <ChakraDialog.Header ref={ref} {...props} />;
});
DialogHeader.displayName = "DialogHeader";

export const DialogTitle = forwardRef<
  HTMLHeadingElement,
  React.ComponentProps<typeof ChakraDialog.Title>
>((props, ref) => {
  return <ChakraDialog.Title ref={ref} {...props} />;
});
DialogTitle.displayName = "DialogTitle";

export const DialogDescription = forwardRef<
  HTMLParagraphElement,
  React.ComponentProps<typeof ChakraDialog.Description>
>((props, ref) => {
  return <ChakraDialog.Description ref={ref} {...props} />;
});
DialogDescription.displayName = "DialogDescription";

export const DialogFooter = forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ ...props }, ref) => {
  return <ChakraDialog.Footer ref={ref} {...props} />;
});
DialogFooter.displayName = "DialogFooter";
