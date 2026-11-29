"use client";

/** Allowing this phone or computer to receive alerts, and stopping again. */
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { requestJson } from "./api";

export type PushState =
  | "checking"
  /** The server has no push keys yet. */
  | "not-set-up"
  /** This browser cannot receive push (on iPhone: add to Home Screen first). */
  | "unsupported"
  | "blocked"
  | "off"
  | "on";

const API = "/api/admin/notifications/push";

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = base64.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Removes this device from the alert list, here and on the server. */
export async function stopDeviceAlerts(): Promise<void> {
  if (!supported()) return;
  const registration = await navigator.serviceWorker.getRegistration("/sw.js");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await requestJson(API, { method: "DELETE", body: JSON.stringify({ endpoint: subscription.endpoint }) });
  await subscription.unsubscribe();
}

export function usePush() {
  const [state, setState] = useState<PushState>("checking");
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const { publicKey } = await requestJson<{ publicKey: string | null }>(API);
        if (!publicKey) return setState("not-set-up");
        setPublicKey(publicKey);
        if (!supported()) return setState("unsupported");
        if (Notification.permission === "denied") return setState("blocked");
        const registration = await navigator.serviceWorker.getRegistration("/sw.js");
        const subscription = await registration?.pushManager.getSubscription();
        if (!subscription) return setState("off");
        // Re-saved so alerts follow whoever is signed in on this device now.
        await requestJson(API, { method: "POST", body: JSON.stringify(subscription.toJSON()) });
        setState("on");
      } catch {
        setState("off");
      }
    })();
  }, []);

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change alerts on this device");
    } finally {
      setBusy(false);
    }
  }, []);

  const enable = () =>
    run(async () => {
      if ((await Notification.requestPermission()) !== "granted") {
        setState(Notification.permission === "denied" ? "blocked" : "off");
        return;
      }
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(publicKey!),
      });
      await requestJson(API, { method: "POST", body: JSON.stringify(subscription.toJSON()) });
      setState("on");
      toast.success("This device will now receive alerts");
    });

  const disable = () =>
    run(async () => {
      await stopDeviceAlerts();
      setState("off");
    });

  const test = () =>
    run(async () => {
      const { delivered } = await requestJson<{ delivered: number }>(API, {
        method: "POST",
        body: JSON.stringify({ test: true }),
      });
      if (delivered) toast.success(`Test alert sent to ${delivered} device${delivered === 1 ? "" : "s"}`);
      else toast.error("No device accepted the test alert. Turn alerts off and on again.");
    });

  return { state, busy, enable, disable, test };
}
