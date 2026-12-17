import { type Key, useInput as useInkInput } from "ink";
import { useContext } from "react";
import { ScreenLiveContext } from "@/shared/ui/render-full-screen.tsx";

/** Ink's useInput, switched off while the screen it belongs to has been closed but is still on display. */
export const useInput = (handler: (input: string, key: Key) => void): void => {
  const isLive = useContext(ScreenLiveContext);
  useInkInput(handler, { isActive: isLive });
};
