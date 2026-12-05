import { Link } from "expo-router";
import { useRef, useState } from "react";
import { Text, TextInputInstance } from "react-native";
import { AuthForm } from "../../components/AuthForm";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { useT } from "../../i18n";
import { apiErrorMessage } from "../../lib/apiError";
import { useAuthStore } from "../../store/useAuthStore";

// Must match the server (backend/src/services/credentials.service.ts)
const MIN_PASSWORD_LENGTH = 10;

/** Ported from frontend/src/pages/Register.tsx. */
export default function Register() {
  const { t } = useT();
  const register = useAuthStore((s) => s.register);
  const isLoading = useAuthStore((s) => s.isLoading);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const handleSubmit = async () => {
    if (!name || !email || !password) {
      setError(t("common.fillAllFields"));
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t("register.passwordTooShort", { min: MIN_PASSWORD_LENGTH }));
      return;
    }
    try {
      setError("");
      await register(email.trim(), password, name.trim());
    } catch (err) {
      setError(apiErrorMessage(err, t("register.failed"), t("common.offline")));
    }
  };

  return (
    <AuthForm
      subtitle={t("register.subtitle")}
      footer={
        <Text className="text-sm text-dark-300">
          {t("register.haveAccount")}{" "}
          <Link href="/login" replace className="font-semibold text-brand-teal">
            {t("register.signIn")}
          </Link>
        </Text>
      }
    >
      <TextField
        label={t("register.name")}
        value={name}
        onChangeText={setName}
        placeholder={t("register.name")}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <TextField
        ref={emailRef}
        label={t("auth.email")}
        value={email}
        onChangeText={setEmail}
        placeholder={t("auth.emailPlaceholder")}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        ref={passwordRef}
        label={t("auth.password")}
        hint={t("register.passwordHint", { min: MIN_PASSWORD_LENGTH })}
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={handleSubmit}
      />

      {error ? <Text className="text-sm text-brand-red">{error}</Text> : null}

      <Button
        label={isLoading ? t("register.submitting") : t("register.submit")}
        onPress={handleSubmit}
        loading={isLoading}
      />
    </AuthForm>
  );
}
