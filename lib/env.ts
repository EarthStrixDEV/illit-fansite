/** Reads an env var when it is first needed, so a build without secrets still works. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}
