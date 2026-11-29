/**
 * Service worker for admin alerts (Web Push). It only shows notifications and
 * opens the record when one is tapped: no fetch handler and no caching, so it
 * never changes how the website loads.
 */
const ICON = "/icons/admin-192.png";
const FALLBACK_HREF = "/admin/notifications";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

/** A path on this site only; anything else opens the notifications list. */
function safeHref(href) {
  if (typeof href !== "string" || !href.startsWith("/")) return FALLBACK_HREF;
  try {
    const url = new URL(href, self.location.origin);
    if (url.origin !== self.location.origin) return FALLBACK_HREF;
    return url.pathname + url.search + url.hash;
  } catch {
    return FALLBACK_HREF;
  }
}

function readPayload(data) {
  try {
    const payload = data ? data.json() : null;
    return payload && typeof payload === "object" ? payload : {};
  } catch {
    return {};
  }
}

const text = (value, fallback) => (typeof value === "string" && value ? value : fallback);

// Every push must end in a visible notification, or the browser may withdraw
// the permission.
self.addEventListener("push", (event) => {
  const payload = readPayload(event.data);
  const title = text(payload.title, "LavIndia Admin");
  const tag = text(payload.tag, undefined);
  const critical = payload.critical === true;

  const options = {
    body: text(payload.body, "You have a new alert. Open the dashboard to see it."),
    icon: ICON,
    badge: "/icons/admin-badge.png",
    tag,
    renotify: Boolean(tag),
    data: { href: safeHref(payload.href) },
    requireInteraction: critical,
    vibrate: critical ? [200, 100, 200, 100, 200] : [200, 100, 200],
  };

  event.waitUntil(
    self.registration
      .showNotification(title, options)
      .catch(() => self.registration.showNotification(title, { body: options.body, data: options.data })),
  );
});

const isAdminTab = (client) => {
  const url = new URL(client.url);
  return url.origin === self.location.origin && (url.pathname === "/admin" || url.pathname.startsWith("/admin/"));
};

/** Reuses an open admin tab; opens a new window if there is none to reuse. */
async function openRecord(href) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const tab = windows.find(isAdminTab);
  if (tab) {
    try {
      const focused = await tab.focus();
      if (await focused.navigate(href)) return;
    } catch {
      // A tab this worker does not control cannot be steered.
    }
  }
  await self.clients.openWindow(href);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openRecord(safeHref(event.notification.data?.href)));
});
