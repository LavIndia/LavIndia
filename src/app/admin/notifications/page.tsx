import { NotificationCenter } from "@/components/admin/notifications/NotificationCenter";
import { css } from "styled-system/css";

const pageStyle = css({ display: "flex", flexDirection: "column", gap: "6" });
const titleStyle = css({ fontFamily: "display", fontSize: { base: "2xl", sm: "3xl" }, fontWeight: "semibold", letterSpacing: "tight", color: "fg.default" });
const subtitleStyle = css({ marginTop: "2", fontSize: "sm", color: "fg.muted" });

export default function NotificationsPage() {
  return (
    <div className={pageStyle}>
      <div>
        <h1 className={titleStyle}>Notifications</h1>
        <p className={subtitleStyle}>Orders, payments, stock and everything else that needs your attention</p>
      </div>
      <NotificationCenter />
    </div>
  );
}
