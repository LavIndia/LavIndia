"use client";

/** The top bar: orders waiting to be shipped, and the bell with its latest. */
import { useState } from "react";
import Link from "next/link";
import { Bell, Truck } from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";
import { css, cx } from "styled-system/css";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TO_SHIP_HREF, type NotificationDto } from "@/modules/notifications/types";
import { sendAction } from "./api";
import { DeviceAlerts } from "./DeviceAlerts";
import { NotificationRow } from "./NotificationRow";
import { useNotifications } from "./NotificationsProvider";

/** An order still unshipped after this long is shown as overdue. */
const OVERDUE_MS = 24 * 3_600_000;

const chipStyle = css({ display: "inline-flex", alignItems: "center", gap: "1.5", height: "8", paddingInline: "2.5", borderRadius: "full", border: "1px solid", borderColor: "accent.default", background: "gold.50", color: "gold.700", fontSize: "xs", fontWeight: "semibold", whiteSpace: "nowrap", _dark: { background: "onyx.600", color: "gold.200" } });
const overdueStyle = css({ borderColor: "danger", color: "danger", _dark: { color: "rose.300" } });
const chipWordStyle = css({ display: { base: "none", lg: "inline" } });
const countStyle = css({ position: "absolute", top: "0", right: "0", minWidth: "4.5", height: "4.5", paddingInline: "1", display: "grid", placeItems: "center", borderRadius: "full", background: "accent.default", color: "fg.onGold", fontSize: "10px", fontWeight: "semibold", lineHeight: "1" });
const countCriticalStyle = css({ background: "danger", color: "white" });
const panelStyle = css({ paddingInline: "4", paddingBottom: "8", display: "flex", flexDirection: "column", gap: "3" });
const toolbarStyle = css({ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "2" });
const emptyStyle = css({ paddingBlock: "8", textAlign: "center", fontSize: "sm", color: "fg.muted" });

function ToShipChip({ count, oldestAt }: { count: number; oldestAt: string | null }) {
  if (count === 0) return null;
  const overdue = !!oldestAt && Date.now() - new Date(oldestAt).getTime() > OVERDUE_MS;
  const waiting = oldestAt ? `Oldest has waited ${formatDistanceToNowStrict(new Date(oldestAt))}` : "";
  const label = `${count} order${count === 1 ? "" : "s"} to ship. ${waiting}`;
  return (
    <Link href={TO_SHIP_HREF} className={cx(chipStyle, overdue && overdueStyle)} aria-label={label} title={label}>
      <Truck className={css({ height: "4", width: "4" })} aria-hidden />
      {count}
      <span className={chipWordStyle}>to ship</span>
    </Link>
  );
}

export function NotificationBell() {
  const { summary, refresh } = useNotifications();
  const [open, setOpen] = useState(false);
  const unread = summary?.unread ?? 0;

  const act = async (work: Promise<unknown>) => {
    try {
      await work;
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update notifications");
    }
  };
  const follow = (item: NotificationDto) => {
    setOpen(false);
    if (!item.read) void act(sendAction("read", [item.id]));
  };

  return (
    <>
      <ToShipChip count={summary?.toShip ?? 0} oldestAt={summary?.oldestToShipAt ?? null} />
      <Button
        variant="ghost"
        size="icon"
        className={css({ overflow: "visible" })}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        title="Notifications"
        onClick={() => setOpen(true)}
      >
        <Bell className={css({ height: "5", width: "5" })} />
        {unread > 0 && (
          <span className={cx(countStyle, !!summary?.criticalUnread && countCriticalStyle)}>
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className={css({ width: "full", maxWidth: "28rem", overflowY: "auto" })}>
          <SheetHeader>
            <SheetTitle>Notifications</SheetTitle>
            <SheetDescription>{unread ? `${unread} unread` : "You are up to date"}</SheetDescription>
          </SheetHeader>
          <div className={panelStyle}>
            <div className={toolbarStyle}>
              <Button size="sm" variant="outline" disabled={!unread} onClick={() => act(sendAction("readAll"))}>
                Mark all as read
              </Button>
              <Link href="/admin/notifications" onClick={() => setOpen(false)} className={css({ fontSize: "sm", fontWeight: "medium", color: "accent.pressed" })}>
                View all →
              </Link>
            </div>
            {summary?.latest.map((item) => <NotificationRow key={item.id} item={item} onOpen={follow} />)}
            {summary && summary.latest.length === 0 && <p className={emptyStyle}>Nothing yet. New orders will appear here.</p>}
            <DeviceAlerts />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
