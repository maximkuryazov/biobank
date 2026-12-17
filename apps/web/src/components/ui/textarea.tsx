import { Textarea as ChakraTextarea } from "@chakra-ui/react";
import { forwardRef } from "react";

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<typeof ChakraTextarea> & { className?: string }
>(({ className, ...props }, ref) => {
  return <ChakraTextarea ref={ref} className={className} {...props} />;
});
Textarea.displayName = "Textarea";
