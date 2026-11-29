import type { HelpEntry } from "./types";

/** Help for the notifications screen, and the bell. */
export const NOTIFICATIONS_HELP: HelpEntry[] = [
  {
    route: "/admin/notifications",
    area: "Overview",
    title: "Notifications",
    purpose:
      "What has happened in the shop, newest first: orders, payments, new clients, product changes, stock, reviews and offers.",
    steps: [
      "Open it from Notifications in the sidebar, or from View all in the bell at the top.",
      "Start with Unread, or choose Critical or High under priority to see what needs action first.",
      "Select a notification to open its record. It is marked as read as you open it.",
    ],
    sections: [
      {
        heading: "Finding notifications",
        items: [
          { term: "All / Unread / Read", text: "Switches the list. The number beside each is how many you have in it." },
          { term: "Total and unread", text: "Total is every notification you have not deleted; it is the number on All. Unread is the number on Unread." },
          { term: "Category", text: "Orders, Payments, Customers, Products, Inventory, Reviews or Offers." },
          { term: "Priority", text: "Critical, High or Normal." },
          { term: "Search", text: "Finds words in a notification, such as an order number, a client's name or a piece's name." },
          { term: "Newer / Older", text: "The list shows 20 at a time. These move between pages and appear only when there is more than one." },
        ],
      },
      {
        heading: "Acting on them",
        items: [
          { term: "Open the record", text: "Select the notification itself to go to the order, client, piece, stock line or offer it is about, and mark it as read. A review opens the piece's page on the website." },
          { term: "Mark as read / unread", text: "The round button on a row. Mark something unread to come back to it." },
          { term: "Delete", text: "The bin on a row removes that notification from your list at once. It cannot be brought back. The order or other record is not touched." },
          { term: "Mark all as read", text: "Marks every notification as read, including those on other pages or hidden by your filters." },
          { term: "Clear read", text: "Deletes every notification you have read, on all pages and whatever the filters. Unread ones stay. It cannot be undone." },
        ],
      },
      {
        heading: "Critical — act before anything else",
        items: [
          { term: "Wrong amount received", text: "A payment differs from the order's total. Check before shipping." },
          { term: "Payment could not be verified", text: "Check it in Razorpay before shipping." },
          { term: "Payment on a cancelled order", text: "Do not ship. The money is owed back to the client." },
          { term: "Paid twice", text: "The extra payment is owed back to the client." },
        ],
      },
      {
        heading: "High — needs attention soon",
        items: [
          { term: "New order / Order paid — pack and ship", text: "A cash on delivery order has been placed, or a website order has been paid online." },
          { term: "Order cancelled", text: "An order was moved to Cancelled." },
          { term: "Refund owed to client", text: "A paid order was cancelled. Send the money back and record it on the order." },
          { term: "Payment failed", text: "A client's online payment attempt did not go through." },
          { term: "Low stock / Out of stock", text: "Sent when a piece falls to its reorder point, or to nothing. It is not repeated for every later sale while the piece stays low. A retired piece never raises Low stock. Pieces only held at checkout raise nothing." },
          { term: "Negative review", text: "A review of 1 or 2 stars." },
          { term: "Offer has run out", text: "An offer has reached its usage limit or its budget." },
        ],
      },
      {
        heading: "Normal — for your information",
        items: [
          { term: "Orders and payments", text: "A new website order awaiting payment (do not ship yet), a counter sale, other stage changes such as Shipped, Delivered or Refunded, and a refund being recorded." },
          { term: "Clients and reviews", text: "A new customer account, and a new review of 3 stars or more." },
          { term: "Products", text: "A piece added, updated or removed, and one summary for a bulk upload. Repeated saves of the same change within the hour are usually reported once." },
          { term: "Stock and offers", text: "A sold-out piece back in stock, and a new offer created." },
        ],
      },
      {
        heading: "Sound",
        items: [
          { term: "Sound while the dashboard is open", text: "A short chime for new Critical and High notifications, remembered on this computer or phone. The browser stays silent until you have clicked somewhere on the page." },
        ],
      },
      {
        heading: "The top bar",
        items: [
          { term: "Bell", text: "Shows how many notifications are unread, in red when any of them is Critical. Press it for the latest eight, Mark all as read, View all and the sound switch." },
          { term: "N to ship", text: "Website orders at Processing: confirmed and waiting to be packed and sent. Select it to open them in Orders. It turns red when the oldest was placed more than 24 hours ago. Reading notifications does not lower it; moving an order on, for example to Shipped, does. It is hidden when nothing is waiting, and on smaller screens shows just the lorry and the number." },
        ],
      },
    ],
    notes: [
      "New notifications appear within about 20 seconds, with no need to refresh. A tab left in the background checks about once a minute. New Critical and High ones also show a message on screen.",
      "Read, unread and delete are yours alone. What you do never changes another administrator's list.",
      "Your own counter sales, order stage changes, product changes and new offers are not shown to you as unread. Follow-ups such as stock running low, a refund owed or recorded, or an offer running out stay unread even if your action caused them.",
      "Customer cancellation requests, returns, complaints and support requests are not covered, because the website does not offer these yet.",
    ],
    related: [
      { label: "Orders", href: "/admin/orders" },
      { label: "Stock", href: "/admin/inventory/stock" },
      { label: "Offers", href: "/admin/promotions" },
      { label: "Dashboard", href: "/admin/dashboard" },
    ],
  },
];
