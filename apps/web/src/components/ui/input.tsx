import { Input as ChakraInput } from "@chakra-ui/react";
import { forwardRef } from "react";

type InputProps = React.ComponentProps<typeof ChakraInput> & {
  className?: string;
};

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => {
    return <ChakraInput ref={ref} className={className} {...props} />;
  },
);
Input.displayName = "Input";
