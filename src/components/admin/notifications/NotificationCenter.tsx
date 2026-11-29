"use client";

import { CheckCheck, Circle, CircleCheck, Search, Trash2 } from "lucide-react";
import { css } from "styled-system/css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  PRIORITIES,
  PRIORITY_LABELS,
  VIEWS,
  type NotificationDto,
} from "@/modules/notifications/types";
import { DeviceAlerts } from "./DeviceAlerts";
import { NotificationRow } from "./NotificationRow";
import { useNotificationList } from "./use-notification-list";

const VIEW_LABELS = { all: "All", unread: "Unread", read: "Read" };

const stackStyle = css({ display: "flex", flexDirection: "column", gap: "4" });
const lineStyle = css({ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "2" });
const groupStyle = css({ display: "flex", flexWrap: "wrap", gap: "2" });
const filtersStyle = css({ display: "grid", gap: "2", gridTemplateColumns: { base: "1fr 1fr", md: "1fr 12rem 10rem" } });
const searchStyle = css({ position: "relative", gridColumn: { base: "1 / -1", md: "auto" } });
const searchIconStyle = css({ position: "absolute", left: "3", top: "50%", transform: "translateY(-50%)", height: "4", width: "4", color: "fg.muted", pointerEvents: "none" });
const listStyle = css({ display: "flex", flexDirection: "column", gap: "1", padding: "2", borderRadius: "md", border: "1px solid", borderColor: "border.subtle", background: "bg.surface" });
const mutedStyle = css({ fontSize: "sm", color: "fg.muted" });
const emptyStyle = css({ paddingBlock: "10", textAlign: "center", fontSize: "sm", color: "fg.muted" });
const iconSize = css({ height: "4", width: "4" });

export function NotificationCenter() {
  const { filters, change, data, error, act } = useNotificationList();
  const counts = data ? { all: data.total, unread: data.unread, read: data.total - data.unread } : null;
  const pages = data ? Math.max(1, Math.ceil(data.matching / data.pageSize)) : 1;
  const follow = (item: NotificationDto) => {
    if (!item.read) void act("read", [item.id]);
  };

  return (
    <div className={stackStyle}>
      <DeviceAlerts />

      <div className={lineStyle}>
        <div className={groupStyle} role="group" aria-label="Show">
          {VIEWS.map((view) => (
            <Button key={view} size="sm" variant={filters.view === view ? "default" : "outline"} aria-pressed={filters.view === view} onClick={() => change({ view })}>
              {VIEW_LABELS[view]}
              {counts ? ` (${counts[view]})` : ""}
            </Button>
          ))}
        </div>
        <div className={groupStyle}>
          <Button size="sm" variant="outline" disabled={!data?.unread} onClick={() => act("readAll")}>
            <CheckCheck className={iconSize} /> Mark all as read
          </Button>
          <Button size="sm" variant="ghost" disabled={!counts?.read} onClick={() => act("clearRead")}>
            <Trash2 className={iconSize} /> Clear read
          </Button>
        </div>
      </div>

      <div className={filtersStyle}>
        <div className={searchStyle}>
          <Search className={searchIconStyle} aria-hidden />
          <Input className={css({ paddingLeft: "9" })} aria-label="Search notifications" placeholder="Order number, customer or product" maxLength={100} value={filters.search} onChange={(e) => change({ search: e.target.value })} />
        </div>
        <Select value={filters.category} onValueChange={(category) => change({ category })}>
          <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filters.priority} onValueChange={(priority) => change({ priority })}>
          <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priorities</SelectItem>
            {PRIORITIES.map((p) => <SelectItem key={p} value={p}>{PRIORITY_LABELS[p]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {error && <p role="alert" className={css({ fontSize: "sm", color: "danger" })}>{error}</p>}

      <div className={listStyle} aria-busy={!data}>
        {!data && !error && <p className={emptyStyle}>Loading…</p>}
        {data?.items.length === 0 && <p className={emptyStyle}>No notifications here.</p>}
        {data?.items.map((item) => (
          <NotificationRow
            key={item.id}
            item={item}
            onOpen={follow}
            actions={
              <span className={css({ display: "flex", flexDirection: { base: "column", sm: "row" }, gap: "1" })}>
                <Button variant="ghost" size="icon-sm" aria-label={item.read ? "Mark as unread" : "Mark as read"} title={item.read ? "Mark as unread" : "Mark as read"} onClick={() => act(item.read ? "unread" : "read", [item.id])}>
                  {item.read ? <Circle className={iconSize} /> : <CircleCheck className={iconSize} />}
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label="Delete" title="Delete" onClick={() => act("delete", [item.id])}>
                  <Trash2 className={iconSize} />
                </Button>
              </span>
            }
          />
        ))}
      </div>

      {data && pages > 1 && (
        <div className={lineStyle}>
          <p className={mutedStyle}>Page {data.page} of {pages} · {data.matching} notifications</p>
          <div className={groupStyle}>
            <Button size="sm" variant="outline" disabled={data.page <= 1} onClick={() => change({ page: data.page - 1 })}>Newer</Button>
            <Button size="sm" variant="outline" disabled={data.page >= pages} onClick={() => change({ page: data.page + 1 })}>Older</Button>
          </div>
        </div>
      )}
    </div>
  );
}
