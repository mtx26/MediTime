import { aMonday, addDays, defaultMomentTimes, lowStockRepeats, type TimeOfDay, weekDayNumbers } from "@meditime/client";
import { enabledLanguageCodes, getLabel } from "@meditime/config";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSignOut } from "../accounts";
import { auth, mutations, queries, useAction } from "../client";
import { chooseLanguage, useFormat } from "../i18n";
import { appearances, useTheme } from "../theme";
import { Mark, Toggle } from "../ui/controls";
import { Avatar, Group, Label, nameOf, Note, Row, Value } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { Sheet } from "../ui/Sheet";
import { Skeleton } from "../ui/skeleton";
import { Failure } from "../ui/states";
import { moments } from "../ui/moments";
import { TimePicker } from "../ui/TimePicker";
import { toast } from "../ui/Toasts";
import { Columns } from "../ui/wide";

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
    <Screen wide title={t("preferences.title")} tabs>
      <Columns>
      <>
      <Group>{data && <Row title={nameOf(data.user)} text={data.user.email} left={<Avatar person={data.user} size={48} />} right={<Value />} bold height={72} onPress={() => router.push("/settings/account")} />}</Group>
      <Reminders />
      </>
      <>
      <OnPhone />
      <Label>{t("preferences.application")}</Label>
      <Group>
        <Row title={t("preferences.look")} right={<Value>{t(looks[appearance])}</Value>} height={52} onPress={() => setOpen("look")} />
        <Row title={t("preferences.language")} right={<Value>{getLabel(i18n.language)}</Value>} height={52} onPress={() => setOpen("language")} />
        <Row title={t("preferences.help")} right={<Value />} height={52} onPress={() => router.push("/settings/help")} />
      </Group>
      <Group><Row title={t("shell.sign_out")} color={colors.danger.text} height={50} onPress={() => void signOut()} /></Group>
      </>
      </Columns>
      <Sheet title={t("preferences.look")} text={t("preferences.look_text")} visible={open === "look"} onClose={close}>
        <Group>{appearances.map((id) => <Row key={id} title={t(looks[id])} selected={id === appearance} right={<Mark on={id === appearance} />} height={52} onPress={() => { choose(id); close(); }} />)}</Group>
      </Sheet>
      <Sheet title={t("preferences.language")} visible={open === "language"} onClose={close}>
        <Group>{enabledLanguageCodes.map((code) => <Row key={code} title={getLabel(code)} selected={code === i18n.language} right={<Mark on={code === i18n.language} />} height={52} onPress={() => { void chooseLanguage(code); close(); }} />)}</Group>
      </Sheet>
    </Screen>
  );
}

/** `08:00` as it is written where the person lives. */
const clock = (time: string, language: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(language, { hour: "numeric", minute: "2-digit" });
};

/** What the widgets and a locked phone show. */
function OnPhone() {
  const { t, i18n } = useTranslation();
  const { data, isError } = useQuery(queries.settings());
  const update = useAction(mutations.updateSettings());
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<TimeOfDay | null>(null);
  // Its failure is told by the reminders above, which read the same settings.
  if (!data) return isError ? null : <Skeleton part><OnPhone /></Skeleton>;
  const { momentTimes = defaultMomentTimes, hideNames } = { ...data, ...(update.isPending ? update.variables : null) };
  return (
    <>
      <Label>{t("widgets.settings")}</Label>
      <Group>
        <Row title={t("widgets.times")} right={<Value>{`${clock(momentTimes.morning, i18n.language)} – ${clock(momentTimes.bedtime, i18n.language)}`}</Value>} height={52} onPress={() => setOpen(true)} />
        <Row title={t("widgets.hide_names")} text={t("widgets.hide_names_text")} height={52} right={<Toggle label={t("widgets.hide_names")} on={hideNames} disabled={update.isPending} onChange={(on) => update.mutate({ hideNames: on })} />} />
      </Group>
      <Sheet title={t("widgets.times")} text={t("widgets.times_text")} visible={open} onClose={() => setOpen(false)}>
        <Group>{moments.map(({ id }) => <Row key={id} title={t(id)} right={<Value>{clock(momentTimes[id], i18n.language)}</Value>} height={52} onPress={() => setPicked(id)} />)}</Group>
        <TimePicker title={picked ? t(picked) : ""} value={picked ? momentTimes[picked] : "08:00"} visible={picked !== null} onClose={() => setPicked(null)} onPick={(time) => { if (picked && time !== momentTimes[picked]) update.mutate({ momentTimes: { ...momentTimes, [picked]: time } }); }} />
      </Sheet>
    </>
  );
}

function Reminders() {
  const { t, i18n } = useTranslation();
  const settings = useQuery(queries.settings());
  const { data: devices = [] } = useQuery(queries.devices());
  const update = useAction(mutations.updateSettings());
  const [open, setOpen] = useState<"time" | "repeat" | "day" | null>(null);
  const format = useFormat();
  if (settings.isError && !settings.data) return <Failure error={settings.error} onRetry={() => void settings.refetch()} />;
  if (!settings.data) return <Skeleton part><Reminders /></Skeleton>;
  // Shown as asked while it is being saved.
  const current = { ...settings.data, ...(update.isPending ? update.variables : null) };
  const toggle = (key: "pushEnabled" | "emailEnabled", label: string) => <Toggle label={label} on={current[key]} disabled={update.isPending} onChange={(on) => update.mutate({ [key]: on })} />;
  const names = devices.map((device) => device.name ?? t(device.platform === "ios" ? "preferences.iphone" : "preferences.android"));
  const time = current.notificationTime.slice(0, 5);
  const close = () => setOpen(null);
  const day = (number: number | null) => (number ? format.longWeekday(addDays(aMonday, number - 1)) : t("preferences.no_reminder"));
  const saveTime = (next: string) => {
    if (next !== time) update.mutate({ notificationTime: next, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, { onSuccess: () => toast(t("preferences.saved")) });
  };
  return (
    <>
      <Label>{t("preferences.how")}</Label>
      <Group>
        <Row title={t("preferences.phones")} text={names.length ? names.join(", ") : t("preferences.no_phone")} height={52} right={toggle("pushEnabled", t("preferences.phones"))} />
        <Row title={t("preferences.by_email")} height={52} right={toggle("emailEnabled", t("preferences.by_email"))} />
      </Group>
      <Note>{t("preferences.how_text")}</Note>
      <Label>{t("preferences.when")}</Label>
      <Group>
        <Row title={t("preferences.time")} right={<Value>{clock(time, i18n.language)}</Value>} height={52} onPress={() => setOpen("time")} />
        <Row title={t("preferences.low_stock")} right={<Value>{t(`preferences.repeat_${current.lowStockRepeat}`)}</Value>} height={52} onPress={() => setOpen("repeat")} />
        <Row title={t("preferences.pillbox_day")} right={<Value>{day(current.pillboxDay)}</Value>} height={52} onPress={() => setOpen("day")} />
      </Group>
      <Sheet title={t("preferences.low_stock")} text={t("preferences.low_stock_text")} visible={open === "repeat"} onClose={close}>
        <Group>{lowStockRepeats.map((id) => <Row key={id} title={t(`preferences.repeat_${id}`)} selected={id === current.lowStockRepeat} right={<Mark on={id === current.lowStockRepeat} />} height={52} onPress={() => { if (id !== current.lowStockRepeat) update.mutate({ lowStockRepeat: id }); close(); }} />)}</Group>
      </Sheet>
      <Sheet title={t("preferences.pillbox_day")} text={t("preferences.pillbox_day_text")} visible={open === "day"} onClose={close}>
        <Group>{[...weekDayNumbers, null].map((id) => <Row key={id ?? 0} title={day(id)} selected={id === current.pillboxDay} right={<Mark on={id === current.pillboxDay} />} height={48} onPress={() => { if (id !== current.pillboxDay) update.mutate({ pillboxDay: id }); close(); }} />)}</Group>
      </Sheet>
      <TimePicker title={t("preferences.time")} text={t("preferences.time_text")} value={time} visible={open === "time"} onClose={() => setOpen(null)} onPick={saveTime} />
    </>
  );
}
