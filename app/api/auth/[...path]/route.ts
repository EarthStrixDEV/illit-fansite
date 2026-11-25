import { authHandlers } from "@/lib/neon-auth";

type Context = { params: Promise<{ path: string[] }> };

export const GET = (req: Request, ctx: Context) => authHandlers().GET(req, ctx);
export const POST = (req: Request, ctx: Context) =>
  authHandlers().POST(req, ctx);
export const PUT = (req: Request, ctx: Context) => authHandlers().PUT(req, ctx);
export const DELETE = (req: Request, ctx: Context) =>
  authHandlers().DELETE(req, ctx);
export const PATCH = (req: Request, ctx: Context) =>
  authHandlers().PATCH(req, ctx);
