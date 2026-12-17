import { Card as ChakraCard } from "@chakra-ui/react";
import { forwardRef } from "react";

export const Card = forwardRef<
  HTMLDivElement,
  React.ComponentProps<typeof ChakraCard.Root>
>((props, ref) => {
  return <ChakraCard.Root ref={ref} {...props} />;
});
Card.displayName = "Card";

export const CardHeader = forwardRef<
  HTMLDivElement,
  React.ComponentProps<typeof ChakraCard.Header>
>((props, ref) => {
  return <ChakraCard.Header ref={ref} {...props} />;
});
CardHeader.displayName = "CardHeader";

export const CardTitle = forwardRef<
  HTMLHeadingElement,
  React.ComponentProps<typeof ChakraCard.Title>
>((props, ref) => {
  return <ChakraCard.Title ref={ref} {...props} />;
});
CardTitle.displayName = "CardTitle";

export const CardDescription = forwardRef<
  HTMLParagraphElement,
  React.ComponentProps<typeof ChakraCard.Description>
>((props, ref) => {
  return <ChakraCard.Description ref={ref} {...props} />;
});
CardDescription.displayName = "CardDescription";

export const CardContent = forwardRef<
  HTMLDivElement,
  React.ComponentProps<typeof ChakraCard.Body>
>((props, ref) => {
  return <ChakraCard.Body ref={ref} {...props} />;
});
CardContent.displayName = "CardContent";

export const CardFooter = forwardRef<
  HTMLDivElement,
  React.ComponentProps<typeof ChakraCard.Footer>
>((props, ref) => {
  return <ChakraCard.Footer ref={ref} {...props} />;
});
CardFooter.displayName = "CardFooter";
