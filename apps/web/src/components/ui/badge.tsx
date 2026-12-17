import { Badge as ChakraBadge } from "@chakra-ui/react";
import { forwardRef } from "react";

type BadgeProps = React.ComponentProps<typeof ChakraBadge> & {
  className?: string;
};

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, ...props }, ref) => {
    return <ChakraBadge ref={ref} className={className} {...props} />;
  },
);
Badge.displayName = "Badge";
