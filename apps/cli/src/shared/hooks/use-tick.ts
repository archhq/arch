import { useEffect, useState } from "react";

export const useTick = (intervalMs: number): number => {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((current) => current + 1), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return tick;
};
