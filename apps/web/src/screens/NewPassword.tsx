import { Clock } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/client";
import { Plain } from "@/screens/SignIn";
import { Field } from "@/shell/Field";
import { Notice } from "@/shell/states";

/** Opened from the reset e-mail, with a token that works once and for a limited time. */
export default function NewPassword() {
  const { t } = useTranslation();
  const { lng } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"ready" | "busy" | "offline" | "refused">("ready");

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setState("busy");
    const error = await auth.resetPassword({ newPassword: password, token: token! }).then((r) => r.error, () => ({ status: 0 }));
    if (!error) return void navigate(`/${lng}/login?reset`, { replace: true });
    setState(error.status === 400 ? "refused" : "offline");
  };

  if (!token || state === "refused") {
    return (
      <Plain>
        <Notice icon={Clock} tone="warning" title={t("new_password.expired_title")} actions={<Button asChild><Link to={`/${lng}/login`}>{t("sign_in.submit")}</Link></Button>}>
          {t("new_password.expired_text")}
        </Notice>
      </Plain>
    );
  }
  return (
    <Plain>
      <form onSubmit={(e) => void save(e)} className="mx-auto mt-[12vh] flex w-full max-w-sm flex-col gap-4 px-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{t("new_password.title")}</h1>
          <p className="mt-1 text-muted-foreground">{t("new_password.rule")}</p>
        </div>
        <Field label={t("new_password.title")} type="password" autoComplete="new-password" required minLength={8} maxLength={128} autoFocus value={password} onChange={(e) => setPassword(e.target.value)} error={state === "offline" ? t("errors.network_error") : null} />
        <Button size="lg" disabled={state === "busy"}>{t("new_password.save")}</Button>
      </form>
    </Plain>
  );
}
