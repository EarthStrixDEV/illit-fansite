// Shared pieces of the admin Hero slides route handlers.
export const notFound = () =>
  Response.json({ error: "Not found" }, { status: 404 });

/** 400 for a rule the saved slide breaks (bad image, ...). */
export const badRequest = (error: string) =>
  Response.json({ error }, { status: 400 });

/** 409 for a state that forbids the change (the list is full, the list changed meanwhile). */
export const conflict = (error: string) =>
  Response.json({ error }, { status: 409 });
