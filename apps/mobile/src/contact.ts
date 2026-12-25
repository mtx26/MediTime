import { defaultContact } from "@meditime/client";
import * as Linking from "expo-linking";
import { toast } from "./ui/Toasts";

export const contactAddress = process.env.EXPO_PUBLIC_CONTACT_EMAIL || defaultContact;

/** Without an e-mail application, the address is at least shown. */
export const writeToUs = () => void Linking.openURL(`mailto:${contactAddress}`).catch(() => toast(contactAddress));
