import type { ReactNode } from "react";
import Svg, { Circle, Path } from "react-native-svg";

/** Sign-in providers offered, in display order. Marks are the ones each brand asks for. */
export const providers: { id: "apple" | "google" | "microsoft" | "facebook"; name: string; logo: (color: string) => ReactNode }[] = [
  { id: "apple", name: "Apple", logo: (color) => (
    <Svg width={22} height={22} viewBox="0 0 24 24"><Path fill={color} d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" /></Svg>
  ) },
  { id: "google", name: "Google", logo: () => (
    <Svg width={22} height={22} viewBox="0 0 24 24"><Path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.5 5.5 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.16 3.57-8.81z" /><Path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z" /><Path fill="#FBBC05" d="M5.28 14.28a7.2 7.2 0 0 1 0-4.56v-3.1h-4a12 12 0 0 0 0 10.76z" /><Path fill="#EA4335" d="M12 4.77c1.76 0 3.35.61 4.6 1.8l3.43-3.43A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.28 6.62l4 3.1C6.23 6.88 8.87 4.77 12 4.77z" /></Svg>
  ) },
  { id: "microsoft", name: "Microsoft", logo: () => (
    <Svg width={22} height={22} viewBox="0 0 24 24"><Path fill="#F25022" d="M2 2h9.5v9.5H2z" /><Path fill="#7FBA00" d="M12.5 2H22v9.5h-9.5z" /><Path fill="#00A4EF" d="M2 12.5h9.5V22H2z" /><Path fill="#FFB900" d="M12.5 12.5H22V22h-9.5z" /></Svg>
  ) },
  { id: "facebook", name: "Facebook", logo: () => (
    <Svg width={22} height={22} viewBox="0 0 24 24"><Circle cx="12" cy="12" r="12" fill="#1877F2" /><Path fill="#fff" d="M16.67 15.47l.53-3.47h-3.33V9.75c0-.95.47-1.87 1.96-1.87h1.51V4.93S15.97 4.7 14.66 4.7c-2.74 0-4.54 1.66-4.54 4.67V12H7.08v3.47h3.04v8.38a12.1 12.1 0 0 0 3.75 0v-8.38z" /></Svg>
  ) },
];
