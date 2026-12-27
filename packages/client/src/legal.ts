/** Where people write to when a deployment does not say otherwise: help, deletion of an account. */
export const defaultContact = "contact@meditime-app.com";

/** What a section holds: titles, paragraphs and lists, by the end of their translation key. */
export type LegalBlock = { title: string } | { text: string } | { list: string[] } | "contact";

const privacy: LegalBlock[][] = [
  [{ text: "content" }],
  [
    { title: "personal_data.title" }, { list: ["personal_data.email", "personal_data.uid", "personal_data.guests"] },
    { title: "treatment_data.title" }, { list: ["treatment_data.medicines", "treatment_data.boxes", "treatment_data.prescriptions", "treatment_data.history"] },
    { title: "tech_data.title" }, { list: ["tech_data.tokens", "tech_data.settings", "tech_data.device", "tech_data.links", "tech_data.logs", "tech_data.cookies"] },
  ],
  [{ list: ["sync", "reminders", "sharing", "stability"] }, { text: "no_ads" }],
  [
    { list: ["server", "old_photos", "backups", "cloudflare", "signin", "email", "push", "push_next", "ai"] }, { text: "location" },
    { title: "retention.title" }, { list: ["retention.account", "retention.sessions", "retention.trash", "retention.deletion", "retention.copies"] },
  ],
  [{ list: ["encryption", "auth", "members", "passwords"] }],
  [{ text: "intro" }, { list: ["access", "delete", "revoke", "disable"] }, { text: "contact" }, "contact"],
  [{ text: "developer" }, "contact"],
];
const terms: LegalBlock[][] = [
  [{ text: "p1" }, { text: "p2" }],
  [{ text: "intro" }, { list: ["list.item1", "list.item2", "list.item3"] }, { text: "disclaimer" }],
  [{ text: "intro" }, { list: ["list.item1", "list.item2"] }, { text: "conclusion" }],
  [{ text: "content" }],
  [{ text: "p1" }, { text: "p2" }, { list: ["list.item1", "list.item2", "list.item3"] }],
  [{ text: "intro" }, { list: ["list.item1", "list.item2"] }, { text: "conclusion" }],
  [{ text: "content" }],
  [{ text: "intro" }, "contact"],
];

/** The texts everyone may read, section after section. Their translations are under the same names. */
export const legalTexts = { privacy, terms };
export type LegalName = keyof typeof legalTexts;
