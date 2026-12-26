import DateTimePicker from "@react-native-community/datetimepicker";
import { getCalendars } from "expo-localization";
import { createElement, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { useTheme } from "../theme";
import { Button } from "./Button";
import { Card } from "./Group";
import { Sheet } from "./Sheet";

type Props = { title: string; text?: string; /** `08:30` */ value: string; visible: boolean; onClose: () => void; onPick: (value: string) => void };

const dateOf = (value: string) => { const [hours, minutes] = value.split(":").map(Number); return new Date(2000, 0, 1, hours, minutes); };
const textOf = (date: Date) => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

/** An hour chosen with the system's own control: a clock on Android, wheels in a sheet on iPhone. */
export function TimePicker(props: Props) {
  const { title, text, value, visible, onClose, onPick } = props;
  if (Platform.OS === "android") {
    return visible && <DateTimePicker mode="time" value={dateOf(value)} is24Hour={getCalendars()[0]?.uses24hourClock ?? true} onChange={({ type }, date) => { onClose(); if (type === "set" && date) onPick(textOf(date)); }} />;
  }
  return <Sheet title={title} text={text} visible={visible} onClose={onClose}><Wheels {...props} /></Sheet>;
}

function Wheels({ title, value, onClose, onPick }: Props) {
  const { t, i18n } = useTranslation();
  const { dark } = useTheme();
  const [chosen, setChosen] = useState(value);
  return (
    <>
      <Card style={{ alignItems: "center" }}>
        {Platform.OS === "web"
          ? createElement("input", { type: "time", "aria-label": title, value: chosen, onChange: (event: { target: { value: string } }) => setChosen(event.target.value || value) })
          : <DateTimePicker mode="time" display="spinner" locale={i18n.language} themeVariant={dark ? "dark" : "light"} accessibilityLabel={title} value={dateOf(chosen)} onChange={(_, date) => { if (date) setChosen(textOf(date)); }} />}
      </Card>
      <Button onPress={() => { onClose(); onPick(chosen); }}>{t("calendar_week.save")}</Button>
    </>
  );
}
