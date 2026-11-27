// The footer must say the site is unofficial and name BELIFT LAB. The server enforces it
// (SETTING_SCHEMAS.footer); this splits the same rule in two so the editor can see which half is missing.
// tests/settings-admin/footer-check.test.ts keeps it in step with the schema.
export type FooterCheck = { label: string; ok: boolean };

export function checkFooter(text: string): FooterCheck[] {
  return [
    { label: "Says the site is unofficial", ok: /unofficial/i.test(text) },
    { label: "Names BELIFT LAB", ok: /BELIFT LAB/i.test(text) },
  ];
}
