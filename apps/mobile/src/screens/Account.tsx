import { useRouter } from "expo-router";
import { Camera, Image, LogOut, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import * as Linking from "expo-linking";
import { failureOf, useAccounts, useSignOut, useTellFailure } from "../accounts";
import { auth, mutations, queryClient, returnTo, useAction } from "../client";
import { DocumentError, forget, pickImage, shrink } from "../document";
import { useColors } from "../theme";
import { useAfterClose } from "../ui/afterClose";
import { Button } from "../ui/Button";
import { confirm } from "../ui/confirm";
import { Field, Fields } from "../ui/Field";
import { Avatar, Card, Group, Label, nameOf, Note, Row, Tile, Value } from "../ui/Group";
import { providers } from "../ui/provider-logos";
import { Screen } from "../ui/Screen";
import { Sheet } from "../ui/Sheet";
import { Text } from "../ui/Text";
import { toast } from "../ui/Toasts";

/** Side of the stored picture: it is never shown larger than a third of this. */
const photoSide = 512;

type User = { name: string; email: string; image?: string | null };

export default function Account() {
  const { data } = auth.useSession();
  return data && <Profile user={data.user} />;
}

function Profile({ user }: { user: User }) {
  const { t } = useTranslation();
  const router = useRouter();
  const signOut = useSignOut();
  const tell = useTellFailure();
  const { refetch } = auth.useSession();
  const accounts = useAccounts();
  const [name, setName] = useState(user.name);
  const [busy, setBusy] = useState(false);
  const next = name.trim();
  // The other members of a calendar are shown with their name and picture, this person included.
  const changed = async () => { await Promise.all([refetch(), queryClient.invalidateQueries()]); };
  const rename = async () => {
    setBusy(true);
    const failed = await failureOf(auth.updateUser({ name: next }));
    if (failed) tell(failed);
    else {
      await changed();
      toast(t("preferences.saved"));
    }
    setBusy(false);
  };
  const linked = providers.filter(({ id }) => accounts.linked(id)).map((provider) => provider.name);
  return (
    <Screen title={t("preferences.my_account")} leave="back" tabs>
      <Photo user={user} onChanged={changed} />
      <Fields><Field label={t("preferences.name")} placeholder={nameOf(user)} maxLength={100} autoComplete="name" textContentType="name" value={name} onChangeText={setName} returnKeyType="done" /></Fields>
      <Note>{t("preferences.name_text")}</Note>
      {!!next && next !== user.name && <Button busy={busy} onPress={() => void rename()}>{t("calendar_week.save")}</Button>}
      <Label>{t("preferences.sign_in")}</Label>
      <Group>
        <Row title={t("sharing.email_short")} right={<Value arrow={false}>{user.email}</Value>} height={52} />
        <Row title={t(accounts.data && !accounts.linked("credential") ? "preferences.choose_password" : "preferences.change_password")} right={<Value />} height={52} onPress={() => router.push("/settings/password")} />
        <Row title={t("preferences.linked")} right={<Value>{linked.join(", ") || undefined}</Value>} height={52} onPress={() => router.push("/settings/linked")} />
      </Group>
      <Button kind="danger" icon={LogOut} onPress={() => void signOut()}>{t("shell.sign_out")}</Button>
      <Note>{t("preferences.sign_out_text")}</Note>
      <DeleteAccount email={user.email} />
    </Screen>
  );
}

/** The address is confirmed first: a link received by e-mail leads to the page that deletes. */
function DeleteAccount({ email }: { email: string }) {
  const { t } = useTranslation();
  const tell = useTellFailure();
  const [state, setState] = useState<"ready" | "busy" | "sent">("ready");
  const send = async () => {
    setState("busy");
    const failed = await failureOf(returnTo("delete-account").then((callbackURL) => auth.deleteUser({ callbackURL })));
    setState(failed ? "ready" : "sent");
    if (failed) tell(failed);
  };
  if (state === "sent") return <Card soft><Text accessibilityLiveRegion="polite" size={15}>{t("preferences.delete_sent", { email })}</Text></Card>;
  return <Button kind="text" busy={state === "busy"} onPress={() => confirm({ title: t("preferences.delete_title"), text: t("preferences.delete_text"), yes: t("preferences.delete_send"), no: t("preferences.delete_keep"), onYes: () => void send() })}>{t("preferences.delete")}</Button>;
}

function Photo({ user, onChanged }: { user: User; onChanged: () => Promise<void> }) {
  const { t } = useTranslation();
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const { choose, onDismiss } = useAfterClose(() => setOpen(false));
  const send = useAction(mutations.setPhoto());
  const remove = useAction(mutations.deletePhoto());
  const take = async (from: "camera" | "library") => {
    setReading(true);
    try {
      const picked = await pickImage(from, true);
      if (!picked) return;
      const { uri, data } = await shrink(picked, photoSide);
      forget(uri);
      send.mutate(data, { onSuccess: () => void onChanged() });
    } catch (error) {
      if (error instanceof DocumentError && error.reason === "no_camera") confirm({ title: t("prescription.take_photo"), text: t("preferences.need_camera"), yes: t("scan.open_settings"), no: t("cancel"), danger: false, onYes: () => void Linking.openSettings() });
      else toast(t("preferences.photo_unreadable"));
    } finally { setReading(false); }
  };
  const title = t(user.image ? "preferences.change_photo" : "preferences.add_photo");
  return (
    <View style={styles.photo}>
      <Avatar person={user} size={92} />
      <Button kind="text" small busy={reading || send.isPending || remove.isPending} onPress={() => setOpen(true)}>{title}</Button>
      <Sheet title={title} visible={open} onClose={() => setOpen(false)} onDismiss={onDismiss}>
        <Group>
          <Row title={t("prescription.take_photo")} left={<Tile icon={Camera} />} onPress={() => choose(() => void take("camera"))} />
          <Row title={t("preferences.pick_photo")} left={<Tile icon={Image} />} onPress={() => choose(() => void take("library"))} />
          {user.image && <Row title={t("preferences.remove_photo")} color={colors.danger.text} left={<Tile icon={Trash2} tone="danger" />} onPress={() => choose(() => remove.mutate(undefined, { onSuccess: () => void onChanged() }))} />}
        </Group>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({ photo: { alignItems: "center", gap: 6 } });
