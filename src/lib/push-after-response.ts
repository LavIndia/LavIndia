/**
 * Pushes new urgent alerts once the response has gone, so a client placing an
 * order never waits on a push service.
 */
import { after } from "next/server";
import { dispatchPendingPush } from "@/modules/notifications/push";

export function pushAfterResponse(): void {
  after(() => dispatchPendingPush());
}
