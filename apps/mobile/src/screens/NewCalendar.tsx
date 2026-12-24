import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { mutations, useAction } from "../client";
import { Button } from "../ui/Button";
import { Field, Fields } from "../ui/Field";
import { Screen } from "../ui/Screen";

export default function NewCalendar() {
  const { t } = useTranslation();
  const router = useRouter();
  const [name, setName] = useState("");
  const create = useAction(mutations.createCalendar());
  const save = () => create.mutate({ name }, { onSuccess: ({ id }) => { router.dismissTo("/calendars"); router.push(`/calendar/${id}`); } });
  return (
    <Screen title={t("calendar_list.new")} leave="close" footer={<Button busy={create.isPending} disabled={!name.trim()} onPress={save}>{t("calendar_list.create")}</Button>}>
      <Fields>
        <Field label={t("calendar_list.name")} placeholder={t("calendar_list.name_example")} maxLength={100} autoFocus value={name} onChangeText={setName} returnKeyType="done" onSubmitEditing={() => name.trim() && save()} />
      </Fields>
    </Screen>
  );
}
