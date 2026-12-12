import { Link, router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, Text, TextInputInstance } from "react-native";
import { AuthForm } from "../../components/AuthForm";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { useNow } from "../../hooks/useNow";
import { useT } from "../../i18n";
import { apiErrorMessage } from "../../lib/apiError";
import { authService } from "../../services/auth.service";

/** The same rule as Register; the server checks it too (and refuses common passwords) */
const MIN_PASSWORD_LENGTH = 10;
/** Wait before another code can be asked for, so a double tap doesn't send two */
const RESEND_SECONDS = 30;

type Step = "email" | "code" | "done";

/**
 * Forgotten password, all inside the app:
 *   email → the server emails a 6-digit code
 *   code + new password → the server checks the code and sets it
 *   done → back to Login, with the email filled in
 *
 * A code rather than the web's emailed link: a link needs a page to open, and
 * the app has none. Every session is signed out on success, so the user signs
 * in again (no token comes back).
 */
export default function ForgotPassword() {
  const { t } = useT();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const now = useNow(1000);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  const resendIn = Math.max(0, Math.ceil((sentAt + RESEND_SECONDS * 1000 - now) / 1000));

  const sendCode = async () => {
    if (!email.trim()) {
      setError(t("common.fillAllFields"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await authService.forgotPassword(email.trim());
      setSentAt(Date.now());
      setStep("code");
    } catch (err) {
      setError(apiErrorMessage(err, t("forgot.failed"), t("common.offline")));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (code.length !== 6) return setError(t("forgot.codeInvalid"));
    if (password.length < MIN_PASSWORD_LENGTH) return setError(t("register.passwordTooShort", { min: MIN_PASSWORD_LENGTH }));
    if (password !== confirm) return setError(t("reset.mismatch"));
    setBusy(true);
    setError("");
    try {
      await authService.resetPassword(email.trim(), code, password);
      setStep("done");
    } catch (err) {
      // The server's own words (wrong or expired code, too common a password), in the app's language
      setError(apiErrorMessage(err, t("reset.failed"), t("common.offline")));
    } finally {
      setBusy(false);
    }
  };

  const backToLogin = (
    <Link href={{ pathname: "/login", params: step === "done" ? { email: email.trim() } : {} }} replace className="text-sm font-semibold text-brand-teal">
      {t("forgot.backToLogin")}
    </Link>
  );

  if (step === "done") {
    return (
      <AuthForm subtitle={t("reset.doneTitle")} footer={null}>
        <Text className="text-sm leading-relaxed text-dark-300">{t("reset.doneBody")}</Text>
        <Button
          label={t("reset.signIn")}
          onPress={() => router.replace({ pathname: "/login", params: { email: email.trim() } })}
        />
      </AuthForm>
    );
  }

  if (step === "email") {
    return (
      <AuthForm subtitle={t("forgot.subtitle")} footer={backToLogin}>
        <TextField
          label={t("auth.email")}
          value={email}
          onChangeText={setEmail}
          placeholder={t("auth.emailPlaceholder")}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={sendCode}
          autoFocus
        />
        {error ? <Text className="text-sm text-brand-red">{error}</Text> : null}
        <Button label={busy ? t("forgot.sending") : t("forgot.send")} onPress={sendCode} loading={busy} />
      </AuthForm>
    );
  }

  return (
    <AuthForm subtitle={t("forgot.sentBody", { email: email.trim() })} footer={backToLogin}>
      <TextField
        label={t("forgot.code")}
        value={code}
        // Digits only, six at most: a pasted "123 456" still works
        onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
        placeholder="000000"
        keyboardType="number-pad"
        // iOS offers the code from Mail above the keyboard; Android from SMS/Gmail where it can
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        autoFocus
        style={{ letterSpacing: 6, fontVariant: ["tabular-nums"] }}
      />
      <TextField
        ref={passwordRef}
        label={t("reset.newPassword")}
        hint={t("register.passwordHint", { min: MIN_PASSWORD_LENGTH })}
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <TextField
        ref={confirmRef}
        label={t("reset.confirm")}
        value={confirm}
        onChangeText={setConfirm}
        placeholder="••••••••"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={reset}
      />
      {error ? <Text className="text-sm text-brand-red">{error}</Text> : null}
      <Button label={t("reset.submit")} onPress={reset} loading={busy} />

      <Text className="text-xs leading-relaxed text-dark-400">{t("forgot.noMail")}</Text>
      <Pressable onPress={sendCode} disabled={busy || resendIn > 0} accessibilityRole="button" hitSlop={8}>
        <Text className={`text-sm font-semibold text-brand-teal ${resendIn > 0 ? "opacity-40" : ""}`}>
          {resendIn > 0 ? t("forgot.resendIn", { s: resendIn }) : t("forgot.resend")}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => {
          setStep("email");
          setCode("");
          setError("");
        }}
        accessibilityRole="button"
        hitSlop={8}
      >
        <Text className="text-sm text-dark-300">{t("forgot.otherEmail")}</Text>
      </Pressable>
    </AuthForm>
  );
}
