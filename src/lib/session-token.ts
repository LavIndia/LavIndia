import { getToken } from "next-auth/jwt";

/**
 * Reads the signed-in visitor's token straight from the request cookies.
 *
 * Over HTTPS the session cookie is named `__Secure-authjs.session-token`.
 * getToken looks for the unprefixed name unless told otherwise, which made
 * every signed-in visitor look signed out in production.
 */
export function readSessionToken(req: { headers: Headers }) {
  const cookies = req.headers.get("cookie") ?? "";
  return getToken({
    req,
    secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
    secureCookie: cookies.includes("__Secure-authjs.session-token"),
  });
}
