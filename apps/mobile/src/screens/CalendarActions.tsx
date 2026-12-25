import { useQuery } from "@tanstack/react-query";
import { type Href, useRouter } from "expo-router";
import { CalendarPlus, ClipboardList, Clock, Download, LogOut, Pencil, Pill, Settings, Trash2, Undo2, Users } from "lucide-react-native";
import { medicinesDocument, today } from "@meditime/client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { auth, hooks, mutations, queries, useAction, useErrorText } from "../client";
import { useFormat } from "../i18n";
import { sharePdf } from "../print";
import { useColors } from "../theme";
import { Button } from "../ui/Button";
import { confirm } from "../ui/confirm";
import { Field, Fields } from "../ui/Field";
import { Toggle } from "../ui/controls";
import { Group, nameOf, Row } from "../ui/Group";
import { Menu } from "../ui/Menu";
import { Sheet } from "../ui/Sheet";
import { Text } from "../ui/Text";
import { toast } from "../ui/Toasts";

type Calendar = { id: string; name: string; role: string; stockDecrement: "daily" | "pillbox" };

/** Everything one can do with a calendar; only what this person may do is offered. */
export function CalendarActions({ calendar, visible, onClose }: { calendar: Calendar; visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);
  const [printing, setPrinting] = useState(false);
  const week = hooks.useWeekToFill(calendar);
  const remove = useDeleteCalendar(calendar);
  const leave = useLeaveCalendar(calendar);
  const owner = calendar.role === "owner";
  const manages = owner || calendar.role === "admin";
  const edits = calendar.role !== "viewer";
  const to = (page: string) => () => router.push(`/calendar/${calendar.id}/${page}` as Href);
  return (
    <>
      <Menu
        visible={visible}
        onClose={onClose}
        groups={[
          [{ icon: Pill, label: t(week ? "pillbox.fill" : "pillbox.see"), onPress: to(`pillbox${week ? `?week=${week}` : ""}`) }],
          [
            { icon: ClipboardList, label: t("calendar_menu.medicines"), onPress: to("boxes") },
            ...(calendar.stockDecrement === "pillbox" ? [{ icon: Clock, label: t("pillbox_history.title"), onPress: to("pillbox-uses") }] : []),
            ...(edits ? [{ icon: Undo2, label: t("missed.title"), onPress: to("missed-intakes") }] : []),
          ],
          [
            { icon: Users, label: t("sharing.title"), onPress: to("share") },
            { icon: Download, label: t("print.title"), onPress: () => setPrinting(true) },
            { icon: CalendarPlus, label: t("agenda.menu"), onPress: to("agenda") },
          ],
          [
            ...(manages ? [{ icon: Pencil, label: t("calendar_week.rename"), onPress: () => setRenaming(true) }, { icon: Settings, label: t("preferences.title"), onPress: to("settings") }] : []),
            ...(owner ? [{ icon: Trash2, label: t("calendar_week.delete"), danger: true, onPress: remove }] : leave ? [{ icon: LogOut, label: t("sharing.leave"), danger: true, onPress: leave }] : []),
          ],
        ]}
      />
      <RenameCalendar calendar={calendar} visible={renaming} onClose={() => setRenaming(false)} />
      <Sheet title={t("print.title")} text={t("print.phone_text")} visible={printing} onClose={() => setPrinting(false)}><PrintMedicines calendar={calendar} onClose={() => setPrinting(false)} /></Sheet>
    </>
  );
}

/** The list of medicines as a PDF, made on the phone: nothing leaves it until the person sends the file. */
function PrintMedicines({ calendar, onClose }: { calendar: { id: string; name: string }; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const format = useFormat();
  const errorText = useErrorText();
  const colors = useColors();
  const medicines = useQuery(queries.medicines(calendar.id));
  const [withIdle, setWithIdle] = useState(false);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!medicines.data) return;
    setBusy(true);
    const day = today();
    try {
      await sharePdf(medicinesDocument({ name: calendar.name, day, medicines: medicines.data, withIdle, language: i18n.language, t: (key, values) => t(key, values ?? {}), format }), `${calendar.name} ${day}`);
      onClose();
    } catch { toast(t("errors.internal_error")); }
    setBusy(false);
  };
  return (
    <>
      <Group><Row title={t("print.idle")} text={t("print.idle_text")} height={66} right={<Toggle label={t("print.idle")} on={withIdle} onChange={setWithIdle} />} /></Group>
      {medicines.isError && !medicines.data && <Text accessibilityRole="alert" size={15} color={colors.danger.text}>{errorText(medicines.error)}</Text>}
      <Button icon={Download} busy={busy} disabled={!medicines.data} onPress={() => void create()}>{t("print.create")}</Button>
    </>
  );
}

export function RenameCalendar({ calendar, visible, onClose }: { calendar: { id: string; name: string }; visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return <Sheet title={t("calendar_menu.rename_title")} visible={visible} onClose={onClose}><NameField calendar={calendar} onClose={onClose} /></Sheet>;
}

/** Mounted with the sheet: it starts again from the current name each time. */
function NameField({ calendar, onClose }: { calendar: { id: string; name: string }; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(calendar.name);
  const rename = useAction(mutations.updateCalendar(calendar.id));
  const next = name.trim();
  const save = () => { if (next && next !== calendar.name) rename.mutate({ name: next }, { onSuccess: onClose }); else onClose(); };
  return (
    <>
      <Fields><Field label={t("medicine_form.name")} autoFocus maxLength={100} value={name} onChangeText={setName} returnKeyType="done" onSubmitEditing={() => next && save()} /></Fields>
      <Button busy={rename.isPending} disabled={!next} onPress={save}>{t("calendar_week.save")}</Button>
    </>
  );
}

export function useDeleteCalendar(calendar: { id: string; name: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const remove = useAction(mutations.deleteCalendar(calendar.id));
  return () => confirm({
    title: t("calendar_week.delete_title", { name: calendar.name }), text: t("calendar_week.delete_text"), yes: t("calendar_week.delete"), no: t("cancel"),
    onYes: () => remove.mutate(undefined, { onSuccess: () => router.dismissTo("/calendars") }),
  });
}

/** Null for the owner, who cannot leave, and while the members are not known. */
export function useLeaveCalendar(calendar: { id: string; name: string; role: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: session } = auth.useSession();
  const { data: members = [] } = useQuery({ ...queries.members(calendar.id), enabled: calendar.role !== "owner" });
  const leave = useAction(mutations.leaveCalendar(calendar.id));
  const own = members.find((member) => member.userId === session?.user.id);
  const owner = members.find((member) => member.role === "owner");
  if (calendar.role === "owner" || !own || !owner) return null;
  return () => confirm({
    title: t("sharing.leave_title", { name: calendar.name }), text: t("sharing.leave_text", { owner: nameOf(owner) }), yes: t("sharing.leave_button"), no: t("cancel"),
    onYes: () => leave.mutate(own.id, { onSuccess: () => router.dismissTo("/calendars") }),
  });
}
