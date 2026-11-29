"use client";

import { useEffect, useRef } from "react";
import { ACCESS } from "@/config/access";

/**
 * Registers an active playback with the server while `playing` is true and calls `onTakenOver`
 * when another device or tab starts playing on the same account. Visitors without a session
 * (the free gift on the landing) get 401 and are simply not tracked.
 */
export function usePlaybackLock(playing: boolean, onTakenOver: () => void) {
  const cb = useRef(onTakenOver);
  cb.current = onTakenOver;

  useEffect(() => {
    if (!playing) return;
    const playbackId = crypto.randomUUID().replace(/-/g, "");
    let tracked = true;
    const post = async (action: "start" | "heartbeat" | "stop") => {
      try {
        const res = await fetch("/api/playback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, playbackId }),
          keepalive: action === "stop",
        });
        if (res.status === 401) tracked = false;
        if (!res.ok) return null;
        return ((await res.json()) as { status?: string }).status ?? null;
      } catch {
        return null; // offline: keep playing, try again at the next beat
      }
    };
    void post("start");
    const timer = setInterval(async () => {
      if (!tracked) return;
      if ((await post("heartbeat")) === "stop") cb.current();
    }, ACCESS.heartbeatSeconds * 1000);
    return () => {
      clearInterval(timer);
      if (tracked) void post("stop");
    };
  }, [playing]);
}
