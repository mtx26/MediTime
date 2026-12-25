/** `0032 470 12 34 56` or `+32 470/12.34.56`, as the providers expect it. Null when the country is missing. */
export function readPhone(text: string) {
  const digits = text.replace(/[\s./()-]/g, "").replace(/^00/, "+");
  return /^\+[1-9]\d{6,14}$/.test(digits) ? digits : null;
}
