import { authHandlers } from "@/lib/neon-auth";
import { enforce, isAuthAttempt, RULES } from "@/lib/rate-limit";

type Context = { params: Promise<{ path: string[] }> };
type Method = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

// Sign-in, sign-up and password/OTP calls are counted per client IP before they reach Neon Auth.
async function handle(req: Request, ctx: Context, method: Method) {
  const { path } = await ctx.params;
  if (isAuthAttempt(req.method, path)) {
    const limited = await enforce(req, null, RULES.auth);
    if (limited) return limited;
  }
  return authHandlers()[method](req, ctx);
}

export const GET = (req: Request, ctx: Context) => handle(req, ctx, "GET");
export const POST = (req: Request, ctx: Context) => handle(req, ctx, "POST");
export const PUT = (req: Request, ctx: Context) => handle(req, ctx, "PUT");
export const DELETE = (req: Request, ctx: Context) =>
  handle(req, ctx, "DELETE");
export const PATCH = (req: Request, ctx: Context) => handle(req, ctx, "PATCH");
