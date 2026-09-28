"use client";

import { useState, useEffect } from "react";

export function SlaTimer({ 
  slaBreachAt, 
  resolvedAt 
}: { 
  slaBreachAt: Date | null;
  resolvedAt: Date | null;
}) {
  const [timeLeft, setTimeLeft] = useState<string>("Calculating...");
  const [isBreached, setIsBreached] = useState(false);

  useEffect(() => {
    if (resolvedAt) {
      setTimeLeft("Resolved");
      setIsBreached(false);
      return;
    }

    if (!slaBreachAt) {
      setTimeLeft("No SLA");
      return;
    }

    const calculateTime = () => {
      const now = new Date().getTime();
      const deadline = new Date(slaBreachAt).getTime();
      const difference = deadline - now;

      if (difference <= 0) {
        setIsBreached(true);
        setTimeLeft("00:00:00 (Breached)");
        return;
      }

      setIsBreached(false);
      const hours = Math.floor((difference / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((difference / 1000 / 60) % 60);
      const seconds = Math.floor((difference / 1000) % 60);

      setTimeLeft(
        `${hours.toString().padStart(2, "0")}:${minutes
          .toString()
          .padStart(2, "0")}:${seconds.toString().padStart(2, "0")} remaining`
      );
    };

    calculateTime(); // Run immediately so it doesn't flash "Calculating..."
    const interval = setInterval(calculateTime, 1000);
    return () => clearInterval(interval);
  }, [slaBreachAt, resolvedAt]);

  return (
    <span className={`font-mono font-bold ${isBreached ? 'text-red-400 animate-pulse' : 'text-amber-400'}`}>
      {timeLeft}
    </span>
  );
}
