import { readPhone } from "@meditime/client";
import { enabledLanguageCodes, getLabel } from "@meditime/config";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useSignOut } from "../accounts";
import { auth, mutations, queries, useAction } from "../client";
import { chooseLanguage } from "../i18n";
import { appearances, useTheme } from "../theme";
import { Button } from "../ui/Button";
import { Mark, Toggle } from "../ui/controls";
import { Field, Fields } from "../ui/Field";
import { Avatar, Group, Label, nameOf, Note, Row, Value } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Sheet } from "../ui/Sheet";
import { Failure, Loading } from "../ui/states";
import { TimePicker } from "../ui/TimePicker";
import { toast } from "../ui/Toasts";

const looks = { system: "preferences.auto", light: "preferences.light", dark: "preferences.dark" } as const;

export default function Settings() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { colors, appearance, choose } = useTheme();
  const { data } = auth.useSession();
  const signOut = useSignOut();
  const [open, setOpen] = useState<"look" | "language" | null>(null);
  const close = () => setOpen(null);
  return (
    <Screen title={t("preferences.title")} tabs>
      <Group>{data && <Row title={nameOf(data.user)} text={data.user.email} left={<Avatar person={data.user} size={48} />} right={<Value />} bold height={72} onPress={() => router.push("/settings/account")} />}</Group>
      <Reminders />
      <Label>{t("preferences.application")}</Label>
      <Group>
        <Row title={t("preferences.look")} right={<Value>{t(looks[appearance])}</Value>} height={52} onPress={() => setOpen("look")} />
        <Row title={t("preferences.language")} right={<Value>{getLabel(i18n.language)}</Value>} height={52} onPress={() => setOpen("language")} />
        <Row title={t("preferences.help")} right={<Value />} height={52} onPress={() => router.push("/settings/help")} />
      </Group>
      <Group><Row title={t("shell.sign_out")} color={colors.danger.text} height={50} onPress={() => void signOut()} /></Group>
      <Sheet title={t("preferences.look")} text={t("preferences.look_text")} visible={open === "look"} onClose={close}>
        <Group>{appearances.map((id) => <Row key={id} title={t(looks[id])} selected={id === appearance} right={<Mark on={id === appearance} />} height={52} onPress={() => { choose(id); close(); }} />)}</Group>
      </Sheet>
      <Sheet title={t("preferences.language")} visible={open === "language"} onClose={close}>
        <Group>{enabledLanguageCodes.map((code) => <Row key={code} title={getLabel(code)} selected={code === i18n.language} right={<Mark on={code === i18n.language} />} height={52} onPress={() => { void chooseLanguage(code); close(); }} />)}</Group>
      </Sheet>
    </Screen>
  );
}

function Reminders() {
  const { t, i18n } = useTranslation();
  const settings = useQuery(queries.settings());
  const { data: devices = [] } = useQuery(queries.devices());
  const update = useAction(mutations.updateSettings());
  const [open, setOpen] = useState<"phone" | "time" | null>(null);
  if (settings.isError && !settings.data) return <Failure error={settings.error} onRetry={() => void settings.refetch()} />;
  if (!settings.data) return <Loading cards={1} />;
  // Shown as asked while it is being saved.
  const current = { ...settings.data, ...(update.isPending ? update.variables : null) };
  const toggle = (key: "pushEnabled" | "emailEnabled" | "smsEnabled", label: string) => <Toggle label={label} on={current[key]} disabled={update.isPending} onChange={(on) => update.mutate({ [key]: on })} />;
  const names = devices.map((device) => device.name ?? t(device.platform === "ios" ? "preferences.iphone" : "preferences.android"));
  const time = current.notificationTime.slice(0, 5);
  const [hours, minutes] = time.split(":").map(Number);
  const saveTime = (next: string) => {
    if (next !== time) update.mutate({ notificationTime: next, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, { onSuccess: () => toast(t("preferences.saved")) });
  };
  return (
    <>
      <Label>{t("preferences.how")}</Label>
      <Group>
        <Row title={t("preferences.phones")} text={names.length ? names.join(", ") : t("preferences.no_phone")} height={52} right={toggle("pushEnabled", t("preferences.phones"))} />
        <Row title={t("preferences.by_email")} height={52} right={toggle("emailEnabled", t("preferences.by_email"))} />
        {current.phone
          ? <Row title={t("preferences.by_sms")} height={52} right={toggle("smsEnabled", t("preferences.by_sms"))} />
          : <Row title={t("preferences.by_sms")} text={t("preferences.sms_text")} height={52} right={<Value />} onPress={() => setOpen("phone")} />}
        {current.phone && <Row title={t("preferences.phone_short")} height={52} right={<Value>{current.phone}</Value>} onPress={() => setOpen("phone")} />}
        <Row title={t("preferences.time")} right={<Value>{new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(i18n.language, { hour: "numeric", minute: "2-digit" })}</Value>} height={52} onPress={() => setOpen("time")} />
      </Group>
      <Note>{t("preferences.how_text")}</Note>
      <Sheet title={t("preferences.phone_title")} text={t("preferences.phone_text")} visible={open === "phone"} onClose={() => setOpen(null)}><Phone phone={current.phone} onClose={() => setOpen(null)} /></Sheet>
      <TimePicker title={t("preferences.time")} text={t("preferences.time_text")} value={time} visible={open === "time"} onClose={() => setOpen(null)} onPick={saveTime} />
    </>
  );
}

/** Mounted with its sheet: it starts from the saved number each time. */
function Phone({ phone, onClose }: { phone: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [text, setText] = useState(phone ?? "");
  const [refused, setRefused] = useState(false);
  const update = useAction(mutations.updateSettings());
  const save = () => {
    const read = readPhone(text);
    if (!read) return setRefused(true);
    update.mutate(phone ? { phone: read } : { phone: read, smsEnabled: true }, { onSuccess: onClose });
  };
  return (
    <>
      <Fields><Field label={t("preferences.phone_short")} placeholder="+32 470 12 34 56" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" autoFocus value={text} onChangeText={(next) => { setText(next); setRefused(false); }} /></Fields>
      {refused && <Note color={colors.danger.text}>{t("preferences.phone_refused")}</Note>}
      <View style={{ gap: 8 }}>
        <Button busy={update.isPending} disabled={!text.trim()} onPress={save}>{t("calendar_week.save")}</Button>
        {phone && <Button kind="text" disabled={update.isPending} onPress={() => update.mutate({ phone: null, smsEnabled: false }, { onSuccess: onClose })}>{t("preferences.remove")}</Button>}
      </View>
    </>
  );
}
