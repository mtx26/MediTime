import { LANGUAGES } from "@meditime/constants";

export const getLabel = (code: string): string => LANGUAGES.find((language) => language.code === code)?.label ?? code;

export const enabledLanguageCodes: string[] = LANGUAGES.map((language) => language.code);
