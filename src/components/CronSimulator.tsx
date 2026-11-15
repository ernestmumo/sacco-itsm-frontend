"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";

/**
 * In a real production environment, Vercel Cron or AWS EventBridge 
 * would trigger the /api/cron/telemetry route automatically.
 * 
 * Since we are running locally, this invisible client component
 * acts as our "cron engine". As long as the Admin Dashboard is open,
 * it silently pings the telemetry route every 10 seconds.
 */
export default function CronSimulator() {
  // Silently triggers the telemetry cron job in the background
  useSWR("/api/cron/telemetry", fetcher, {
    refreshInterval: 10000,
    revalidateOnFocus: false,
  });

  // This component renders nothing
  return null;
}
