"use client";

import Link from "next/link";
import {
  AlertOctagon,
  Boxes,
  CreditCard,
  Package,
  ShoppingCart,
  Star,
  Tag,
  UserPlus,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { css, cx } from "styled-system/css";
import {
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  type Category,
  type NotificationDto,
  type Priority,
} from "@/modules/notifications/types";

const ICONS: Record<Category, typeof ShoppingCart> = {
  ORDERS: ShoppingCart,
  PAYMENTS: CreditCard,
  CUSTOMERS: UserPlus,
  PRODUCTS: Package,
  INVENTORY: Boxes,
  REVIEWS: Star,
  OFFERS: Tag,
};

const rowStyle = css({
  display: "flex",
  gap: "3",
  alignItems: "flex-start",
  padding: "3",
  borderRadius: "md",
  borderLeft: "3px solid transparent",
});
const unreadStyle = css({ background: "gold.50", _dark: { background: "onyx.600" } });
const edgeStyle: Record<Priority, string> = {
  CRITICAL: css({ borderLeftColor: "danger" }),
  HIGH: css({ borderLeftColor: "accent.default" }),
  NORMAL: css({ borderLeftColor: "border.subtle" }),
};
const iconStyle: Record<Priority, string> = {
  CRITICAL: css({ background: "danger", color: "white" }),
  HIGH: css({ background: "gold.100", color: "gold.700" }),
  NORMAL: css({ background: "bg.surface", color: "fg.muted" }),
};
const iconBoxStyle = css({ display: "grid", placeItems: "center", flexShrink: "0", height: "9", width: "9", borderRadius: "full" });
const textStyle = css({ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", gap: "1", textAlign: "left" });
const titleStyle = css({ fontSize: "sm", color: "fg.default", fontWeight: "medium" });
const titleUnreadStyle = css({ fontWeight: "semibold" });
const bodyStyle = css({ fontSize: "sm", color: "fg.muted", overflowWrap: "anywhere" });
const metaStyle = css({ display: "flex", flexWrap: "wrap", gap: "2", fontSize: "xs", color: "fg.muted" });
const tagStyle: Record<Priority, string> = {
  CRITICAL: css({ color: "danger", fontWeight: "semibold" }),
  HIGH: css({ color: "accent.pressed", fontWeight: "semibold" }),
  NORMAL: css({ color: "fg.muted" }),
};
const dotStyle = css({ flexShrink: "0", marginTop: "1.5", height: "2", width: "2", borderRadius: "full", background: "accent.default" });
const linkStyle = css({ cursor: "pointer", "&:hover [data-title]": { color: "accent.pressed" } });

export function NotificationRow({
  item,
  onOpen,
  actions,
}: {
  item: NotificationDto;
  /** Called when the admin follows the notification to its record. */
  onOpen: (item: NotificationDto) => void;
  actions?: React.ReactNode;
}) {
  const Icon = item.priority === "CRITICAL" ? AlertOctagon : ICONS[item.category];
  const when = new Date(item.createdAt);
  const content = (
    <>
      <span className={cx(iconBoxStyle, iconStyle[item.priority])} aria-hidden>
        <Icon className={css({ height: "4", width: "4" })} />
      </span>
      <span className={textStyle}>
        <span data-title className={cx(titleStyle, !item.read && titleUnreadStyle)}>{item.title}</span>
        <span className={bodyStyle}>{item.body}</span>
        <span className={metaStyle}>
          <span className={tagStyle[item.priority]}>{PRIORITY_LABELS[item.priority]}</span>
          <span>{CATEGORY_LABELS[item.category]}</span>
          <time
            dateTime={item.createdAt}
            title={when.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
          >
            {formatDistanceToNow(when, { addSuffix: true })}
          </time>
          <span>{item.read ? "Read" : "Unread"}</span>
        </span>
      </span>
      {!item.read && !actions && <span className={dotStyle} aria-hidden />}
    </>
  );
  const bodyClass = css({ display: "flex", flex: "1", gap: "3", minWidth: "0", alignItems: "flex-start" });

  return (
    <div className={cx(rowStyle, edgeStyle[item.priority], !item.read && unreadStyle)}>
      {item.href ? (
        <Link href={item.href} className={cx(bodyClass, linkStyle)} onClick={() => onOpen(item)}>
          {content}
        </Link>
      ) : (
        <button type="button" className={cx(bodyClass, linkStyle)} onClick={() => onOpen(item)}>
          {content}
        </button>
      )}
      {actions}
    </div>
  );
}
