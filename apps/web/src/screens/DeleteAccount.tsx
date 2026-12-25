import { Clock, UserX } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/client";
import { Notice } from "@/shell/states";

/** Opened from the confirmation e-mail: the account is deleted by the button, never by the link itself. */
export default function DeleteAccount() {
  const { t } = useTranslation();
  const { lng } = useParams();
  const [params] = useSearchParams();
  const token = params.get("token");
  const [state, setState] = useState<"ready" | "busy" | "offline" | "refused">("ready");
  const settings = <Button variant="outline" asChild><Link to={`/${lng}/settings/account`}>{t("preferences.delete_keep")}</Link></Button>;

  const remove = async () => {
    setState("busy");
    const error = await auth.deleteUser({ token: token! }).then((r) => r.error, () => ({ status: 0 }));
    // A whole new page: nothing of the account stays in memory.
    if (!error) return window.location.replace(`/${lng}/login?deleted`);
    setState(error.status === 0 || error.status >= 500 ? "offline" : "refused");
  };

  if (!token || state === "refused") return <Notice icon={Clock} tone="warning" title={t("new_password.expired_title")} actions={settings}>{t("preferences.delete_expired")}</Notice>;
  return (
    <Notice icon={UserX} tone="warning" title={t("preferences.delete_title")} actions={<>
      {state === "offline" && <p role="alert" className="text-sm text-destructive">{t("errors.network_error")}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {settings}
        <Button variant="destructive" disabled={state === "busy"} onClick={() => void remove()}>{t("preferences.delete_final")}</Button>
      </div>
    </>}>
      {t("preferences.delete_text")}
    </Notice>
  );
}
