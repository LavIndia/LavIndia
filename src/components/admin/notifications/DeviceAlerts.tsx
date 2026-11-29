"use client";

/**
 * The chime, and alerts to this device. Device alerts show only once the server
 * has push keys; without them this is the sound switch alone.
 */
import { BellRing } from "lucide-react";
import { css } from "styled-system/css";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useNotifications } from "./NotificationsProvider";
import { usePush, type PushState } from "./use-push";

const MESSAGES: Record<PushState, string> = {
  checking: "Checking this device…",
  "not-set-up": "Alerts to your phone are not set up on the server yet.",
  unsupported: "This browser cannot receive alerts. On an iPhone, add this site to the Home Screen and open it from there.",
  blocked: "Alerts are blocked. Allow notifications for this site in your browser settings, then reload.",
  off: "Get new orders on this device, even when the dashboard is closed.",
  on: "This device receives new orders and urgent alerts.",
};

const boxStyle = css({ display: "flex", flexDirection: "column", gap: "3", padding: "3", borderRadius: "md", border: "1px solid", borderColor: "border.subtle", background: "bg.surface" });
const lineStyle = css({ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "2" });
const textStyle = css({ display: "flex", alignItems: "center", gap: "2", flex: "1", minWidth: "12rem", fontSize: "sm", color: "fg.muted" });

export function DeviceAlerts() {
  const { soundOn, setSoundOn } = useNotifications();
  const { state, busy, enable, disable, test } = usePush();

  const pushOffered = state !== "checking" && state !== "not-set-up";

  return (
    <div className={boxStyle}>
      {pushOffered && <div className={lineStyle}>
        <p className={textStyle}>
          <BellRing className={css({ height: "4", width: "4", flexShrink: "0", color: "accent.pressed" })} />
          {MESSAGES[state]}
        </p>
        {state === "off" && (
          <Button size="sm" onClick={enable} disabled={busy}>Turn on alerts</Button>
        )}
        {state === "on" && (
          <div className={css({ display: "flex", gap: "2" })}>
            <Button size="sm" variant="outline" onClick={test} disabled={busy}>Send test</Button>
            <Button size="sm" variant="ghost" onClick={disable} disabled={busy}>Turn off</Button>
          </div>
        )}
      </div>}
      <label className={lineStyle}>
        <span className={textStyle}>Sound while the dashboard is open</span>
        <Switch checked={soundOn} onCheckedChange={setSoundOn} aria-label="Sound for new alerts" />
      </label>
    </div>
  );
}
