"use client";

/**
 * Keeps the admin up to date without a refresh.
 *
 * Asks for the summary every 20 seconds while the dashboard is on screen, and
 * every minute while the tab is in the background so the chime still sounds.
 * A new urgent notification raises an on-screen alert; a new order also
 * refreshes the Orders and Dashboard lists in place.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import type { NotificationDto, NotificationSummary } from "@/modules/notifications/types";
import { requestJson } from "./api";
import { playChime, unlockChime } from "./chime";

const VISIBLE_MS = 20_000;
const HIDDEN_MS = 60_000;
const SOUND_KEY = "admin:notification-sound";
const LIVE_SCREENS = ["/admin/orders", "/admin/dashboard"];

interface NotificationsState {
  summary: NotificationSummary | null;
  /** Goes up each time something new arrives, so an open list can reload. */
  arrivals: number;
  soundOn: boolean;
  setSoundOn: (on: boolean) => void;
  refresh: () => Promise<void>;
}

const Context = createContext<NotificationsState | null>(null);

export function useNotifications(): NotificationsState {
  const value = useContext(Context);
  if (!value) throw new Error("useNotifications needs NotificationsProvider");
  return value;
}

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [summary, setSummary] = useState<NotificationSummary | null>(null);
  const [arrivals, setArrivals] = useState(0);
  const [soundOn, setSound] = useState(true);
  // Ids already known. Null until the first answer, which announces nothing.
  const seen = useRef<Set<string> | null>(null);
  const live = useRef({ pathname, soundOn });
  live.current = { pathname, soundOn };

  const announce = useCallback(
    (fresh: NotificationDto[]) => {
      const urgent = fresh.filter((n) => n.priority !== "NORMAL");
      urgent.slice(0, 3).forEach((n) => {
        const show = n.priority === "CRITICAL" ? toast.error : toast.info;
        show(n.title, {
          id: n.id,
          description: n.body,
          duration: n.priority === "CRITICAL" ? Infinity : 15_000,
          closeButton: true,
          action: n.href ? { label: "View", onClick: () => router.push(n.href!) } : undefined,
        });
      });
      if (urgent.length && live.current.soundOn) playChime(urgent.some((n) => n.priority === "CRITICAL"));
      const touchesOrders = fresh.some((n) => n.category === "ORDERS" || n.category === "PAYMENTS");
      if (touchesOrders && LIVE_SCREENS.includes(live.current.pathname)) router.refresh();
    },
    [router],
  );

  const refresh = useCallback(async () => {
    try {
      const next = await requestJson<NotificationSummary>("/api/admin/notifications/summary");
      setSummary(next);
      const known = seen.current;
      const fresh = known ? next.latest.filter((n) => !known.has(n.id) && !n.read) : [];
      seen.current = new Set([...(known ?? []), ...next.latest.map((n) => n.id)]);
      if (fresh.length) {
        setArrivals((count) => count + 1);
        announce(fresh);
      }
    } catch {
      // A dropped connection is retried at the next tick; the last figures stay.
    }
  }, [announce]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      clearTimeout(timer);
      await refresh();
      if (stopped) return;
      clearTimeout(timer);
      timer = setTimeout(tick, document.hidden ? HIDDEN_MS : VISIBLE_MS);
    };
    const onVisible = () => {
      if (!document.hidden) void tick();
    };
    void tick();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [refresh]);

  useEffect(() => {
    try {
      setSound(localStorage.getItem(SOUND_KEY) !== "off");
    } catch {}
    window.addEventListener("pointerdown", unlockChime, { once: true });
    return () => window.removeEventListener("pointerdown", unlockChime);
  }, []);

  const setSoundOn = useCallback((on: boolean) => {
    setSound(on);
    if (on) {
      unlockChime();
      setTimeout(() => playChime(), 50);
    }
    try {
      localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    } catch {}
  }, []);

  // The unread count in the browser tab, visible from any other tab.
  // The page rewrites its own title on navigation and refresh, so the count is
  // put back whenever the title changes.
  useEffect(() => {
    const unread = summary?.unread ?? 0;
    const apply = () => {
      const plain = document.title.replace(/^\(\d+\+?\) /, "");
      const next = unread ? `(${unread > 99 ? "99+" : unread}) ${plain}` : plain;
      if (document.title !== next) document.title = next;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [summary?.unread, pathname]);

  return (
    <Context.Provider value={{ summary, arrivals, soundOn, setSoundOn, refresh }}>{children}</Context.Provider>
  );
}
