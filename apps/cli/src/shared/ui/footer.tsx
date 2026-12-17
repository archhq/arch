import { Text } from "ink";
import { theme } from "@/shared/lib/theme.ts";

type Props = { text: string };

const SEPARATOR = " · ";

export const Footer = ({ text }: Props) => (
  <Text color={theme.muted} wrap="truncate">
    {text.split(SEPARATOR).map((part, index) => {
      const at = part.indexOf(" ");
      const key = at === -1 ? part : part.slice(0, at);
      return (
        <Text key={`${index}-${key}`}>
          {index > 0 && SEPARATOR}
          <Text bold color="white">
            {key}
          </Text>
          {at === -1 ? "" : part.slice(at)}
        </Text>
      );
    })}
  </Text>
);
