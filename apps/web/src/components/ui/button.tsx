import { Button as ChakraButton } from "@chakra-ui/react";
import { forwardRef } from "react";

type ButtonProps = React.ComponentProps<typeof ChakraButton> & {
  variant?: "solid" | "outline" | "ghost" | "link";
  size?: "xs" | "sm" | "md" | "lg";
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "solid", size = "md", ...props }, ref) => {
    return <ChakraButton ref={ref} variant={variant} size={size} {...props} />;
  },
);
Button.displayName = "Button";
