import { Text as NativeText, type TextProps } from "react-native";
import { shape, useColors } from "../theme";

type Props = TextProps & {
  size?: number;
  weight?: "medium" | "semibold" | "bold" | "strong";
  muted?: boolean;
  color?: string;
  center?: boolean;
};

/** `strong` is bold on both systems; the other weights follow each one's habits. */
export function Text({ size = shape.title, weight, muted, color, center, style, ...props }: Props) {
  const colors = useColors();
  return (
    <NativeText
      {...props}
      style={[{
        fontSize: size,
        lineHeight: Math.round(size * (size > 22 ? 1.15 : 1.35)),
        color: color ?? (muted ? colors.muted : colors.text),
        ...(weight && { fontWeight: weight === "strong" ? "700" : shape[weight] }),
        ...(center && { textAlign: "center" }),
      }, style]}
    />
  );
}
