import { type Role, roles } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { mutations, queries, useAction } from "../client";
import { Button } from "../ui/Button";
import { Mark } from "../ui/controls";
import { Field, Fields } from "../ui/Field";
import { Group, Label, Row } from "../ui/Group";
import { Screen } from "../ui/Screen";
import { toast } from "../ui/Toasts";

export default function Invite() {
  const { calendarId } = useLocalSearchParams<{ calendarId: string }>();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const calendar = useQuery(queries.calendar(calendarId));
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("viewer");
  const invite = useAction(mutations.inviteMember(calendarId));
  const to = email.trim();
  const ready = /^\S+@\S+\.\S+$/.test(to);
  // Written in the language of the person who invites: the closest guess for someone they know.
  const send = () => invite.mutate({ email: to, role, language: i18n.language as "fr" }, {
    onSuccess: (member) => {
      toast(t(member.emailed ? "sharing.sent" : "sharing.not_emailed", { email: member.email }));
      router.back();
    },
  });
  return (
    <Screen title={t("sharing.invite")} over={calendar.data?.name ?? " "} leave="close" footer={<Button busy={invite.isPending} disabled={!ready} onPress={send}>{t("sharing.send")}</Button>}>
      <Fields>
        <Field label={t("sharing.email_short")} autoFocus maxLength={254} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="off" value={email} onChangeText={setEmail} returnKeyType="done" />
      </Fields>
      <Label>{t("sharing.role")}</Label>
      <Group>
        {roles.map((id) => <Row key={id} height={64} title={t(`sharing.${id}`)} text={t(`sharing.${id}_text`)} selected={role === id} right={<Mark on={role === id} />} onPress={() => setRole(id)} />)}
      </Group>
    </Screen>
  );
}
