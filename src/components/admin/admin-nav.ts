/** What the admin sidebar lists, in order. */
import {
  LayoutDashboard,
  Package,
  FolderTree,
  ShoppingCart,
  Users,
  UserCheck,
  BarChart3,
  Settings,
  FileText,
  Image,
  Images,
  Tag,
  Megaphone,
  DollarSign,
  LayoutGrid,
  ListFilter,
  Store,
  Boxes,
  PackagePlus,
  SlidersHorizontal,
  History,
  ScanLine,
  Award,
  Calculator,
  Truck,
  Layers,
  HelpCircle,
  Bell,
} from "lucide-react";
import { GST_NAV_GROUP } from "./gst-nav-group";

type NavItem = { name: string; href: string; icon: typeof LayoutDashboard };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { name: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
      { name: "Notifications", href: "/admin/notifications", icon: Bell },
      { name: "Analytics", href: "/admin/analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Catalog",
    items: [
      { name: "Products", href: "/admin/products", icon: Package },
      { name: "Categories", href: "/admin/categories", icon: FolderTree },
      { name: "Filters", href: "/admin/filters", icon: ListFilter },
      { name: "Budget Tiers", href: "/admin/budget-tiers", icon: DollarSign },
    ],
  },
  {
    label: "Inventory",
    items: [
      { name: "Stock", href: "/admin/inventory/stock", icon: Boxes },
      { name: "Receive Stock", href: "/admin/inventory/receive", icon: PackagePlus },
      { name: "Adjustments", href: "/admin/inventory/adjustments", icon: SlidersHorizontal },
      { name: "Movements", href: "/admin/inventory/movements", icon: History },
      { name: "Barcodes", href: "/admin/inventory/barcodes", icon: ScanLine },
      { name: "Suppliers", href: "/admin/suppliers", icon: Truck },
    ],
  },
  {
    label: "Sales",
    items: [
      { name: "Store POS", href: "/admin/pos", icon: Store },
      // One Orders screen covers BOTH channels, filtered by channel — a
      // separate "Online Orders" entry implied counter sales lived elsewhere.
      { name: "Orders", href: "/admin/orders", icon: ShoppingCart },
      { name: "Sales Insights", href: "/admin/sales-insights", icon: BarChart3 },
      // Accounting sits beside the trading figures rather than under System:
      // it answers what the shop made, which is a question about sales.
      { name: "Accounting", href: "/admin/accounting", icon: Calculator },
      { name: "Customers", href: "/admin/customers", icon: Users },
      // Segmentation sits beside the customer list rather than under
      // analytics: it is a list of people to act on, not a report to read.
      { name: "Customer Segments", href: "/admin/customers/rfm", icon: UserCheck },
    ],
  },
  GST_NAV_GROUP,
  {
    label: "Marketing & Content",
    items: [
      { name: "Offers", href: "/admin/promotions", icon: Tag },
      { name: "Piece Sets", href: "/admin/promotions/sets", icon: Layers },
      { name: "Hero Banners", href: "/admin/hero-banners", icon: Image },
      { name: "Login Screen Images", href: "/admin/auth-images", icon: Images },
      { name: "Promo Banners", href: "/admin/promo-banners", icon: Megaphone },
      { name: "Highlights", href: "/admin/highlights", icon: Award },
      { name: "Homepage Layout", href: "/admin/homepage-layout", icon: LayoutGrid },
      // The written pages - story, FAQ and the policies. Grouped here
      // because they are content an admin edits, not a system setting.
      { name: "Page Content", href: "/admin/content-pages", icon: FileText },
    ],
  },
  {
    label: "System",
    items: [
      { name: "Settings", href: "/admin/settings", icon: Settings },
      { name: "Audit Logs", href: "/admin/audit-logs", icon: FileText },
      { name: "Help", href: "/admin/help", icon: HelpCircle },
    ],
  },
];
