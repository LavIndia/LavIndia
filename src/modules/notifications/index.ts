/**
 * Notifications module — public surface (server only).
 *
 * Domains say what happened with `publish`; this module stores it once, shows
 * it to each administrator and pushes the urgent ones to their devices.
 * Browser code imports from `./types` instead. Sending to devices is imported
 * from `./push` by server routes only: its library cannot be bundled for a
 * browser, and screens do import modules that record notifications.
 */
export { publish } from "./publish";
export { orderEvents, type OrderRef } from "./events/order-events";
export { storeEvents, type StockRef } from "./events/store-events";
export { bellFeed, listNotifications, PAGE_SIZE, type ListInput } from "./queries";
export { applyAction } from "./receipts";
export * from "./types";
