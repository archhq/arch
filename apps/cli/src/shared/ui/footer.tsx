import { Text } from "ink";
import { theme } from "@/shared/lib/theme.ts";

type Props = { text: string };

export const Footer = ({ text }: Props) => (
  <Text color={theme.muted} wrap="truncate">
    {text}
  </Text>
);
