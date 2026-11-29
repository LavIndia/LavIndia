/**
 * Browser-safe shapes and labels for admin notifications. No server imports.
 */

export const PRIORITIES = ["CRITICAL", "HIGH", "NORMAL"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const CATEGORIES = [
  "ORDERS",
  "PAYMENTS",
  "CUSTOMERS",
  "PRODUCTS",
  "INVENTORY",
  "REVIEWS",
  "OFFERS",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  ORDERS: "Orders",
  PAYMENTS: "Payments",
  CUSTOMERS: "Customers",
  PRODUCTS: "Products",
  INVENTORY: "Inventory",
  REVIEWS: "Reviews",
  OFFERS: "Offers",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  NORMAL: "Normal",
};

export const VIEWS = ["all", "unread", "read"] as const;
export type View = (typeof VIEWS)[number];

/** What a domain says happened. */
export interface NewNotification {
  type: string;
  category: Category;
  priority: Priority;
  title: string;
  body: string;
  reference?: string | null;
  href?: string | null;
  actorId?: string | null;
  dedupeKey: string;
}

export interface NotificationDto {
  id: string;
  type: string;
  category: Category;
  priority: Priority;
  title: string;
  body: string;
  reference: string | null;
  href: string | null;
  createdAt: string;
  read: boolean;
}

export interface NotificationSummary {
  unread: number;
  criticalUnread: number;
  /** Website orders waiting to be packed and sent. */
  toShip: number;
  /** When the longest-waiting of those was placed. */
  oldestToShipAt: string | null;
  latest: NotificationDto[];
}

export interface NotificationPage {
  items: NotificationDto[];
  /** Everything this admin has not deleted. */
  total: number;
  unread: number;
  /** How many match the view, category and search. */
  matching: number;
  page: number;
  pageSize: number;
}

export type BulkAction = "read" | "unread" | "delete" | "readAll" | "clearRead";

/** Where orders waiting to be shipped are listed. */
export const TO_SHIP_HREF = "/admin/orders?channel=ONLINE&status=PROCESSING";
