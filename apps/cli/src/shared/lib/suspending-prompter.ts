import { suspendScreen } from "@/shared/ui/render-full-screen.tsx";
import type { Prompter } from "./prompter.ts";

/** A prompter for use while a full screen is held: each question gives the terminal back, then takes it again. */
export const suspendingPrompter = (prompter: Prompter): Prompter => ({
  ...prompter,
  text: (opts) => suspendScreen(() => prompter.text(opts)),
  select: (opts) => suspendScreen(() => prompter.select(opts)),
  autocomplete: (opts) => suspendScreen(() => prompter.autocomplete(opts)),
  multiselect: (opts) => suspendScreen(() => prompter.multiselect(opts)),
  confirm: (opts) => suspendScreen(() => prompter.confirm(opts)),
});
