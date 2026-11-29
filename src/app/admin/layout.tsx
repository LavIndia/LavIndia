import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminTopbar } from "@/components/admin/AdminTopbar";
import { AdminCommandPalette } from "@/components/admin/AdminCommandPalette";
import { AdminBodyLock } from "@/components/admin/AdminBodyLock";
import { NotificationsProvider } from "@/components/admin/notifications/NotificationsProvider";
import type { Metadata } from "next";
import { css } from "styled-system/css";

// Lets an admin add the dashboard to a phone's Home Screen, which an iPhone
// requires before it will deliver alerts.
export const metadata: Metadata = {
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "LV Admin" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

const shellStyle = css({
  display: "flex",
  height: "100vh",
  overflow: "hidden",
  background: "bg.canvas",
  // The display face draws old-style figures by default, so "₹1,299" sits
  // unevenly in a heading. The admin is read for its numbers: every figure
  // here is set level and evenly spaced.
  fontVariantNumeric: "lining-nums",
});

const contentColStyle = css({
  display: "flex",
  flex: "1",
  flexDirection: "column",
  overflow: "hidden",
});

const mainStyle = css({
  flex: "1",
  overflowY: "auto",
  padding: { base: "4", sm: "6", lg: "8" },
});

const mainInnerStyle = css({
  marginInline: "auto",
  width: "full",
  maxWidth: "1600px",
});

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session?.user) {
    redirect("/");
  }

  if (session.user.role !== "ADMIN") {
    redirect("/");
  }

  return (
    <NotificationsProvider>
    <div className={shellStyle}>
      <AdminBodyLock />
      <AdminSidebar />
      <div className={contentColStyle}>
        <AdminTopbar user={session.user} />
        <main className={mainStyle}>
          <div className={mainInnerStyle}>{children}</div>
        </main>
      </div>
      <AdminCommandPalette />
    </div>
    </NotificationsProvider>
  );
}
