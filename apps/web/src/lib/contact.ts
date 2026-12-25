import { defaultContact } from "@meditime/client";

/** Where people write to: help, deletion of an account. */
export const contactAddress: string = import.meta.env.VITE_CONTACT_EMAIL || defaultContact;
