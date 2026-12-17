import { type ExternalStore, createExternalStore } from "@/shared/lib/external-store.ts";

export type BusyState = { title: string; activity: string; startedAt: number };

export type BusyAction = { type: "activity"; text: string };

export const reduceBusy = (state: BusyState, action: BusyAction): BusyState => ({
  ...state,
  activity: action.text,
});

export type BusyStore = ExternalStore<BusyState, BusyAction>;

export const createBusyStore = (title: string, startedAt: number): BusyStore =>
  createExternalStore({ title, activity: "", startedAt }, reduceBusy);
