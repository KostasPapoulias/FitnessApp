import { Link, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, Text, TextInputInstance } from "react-native";
import { AuthForm } from "../../components/AuthForm";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { useT } from "../../i18n";
import { apiErrorMessage, apiStatus } from "../../lib/apiError";
import { useAuthStore } from "../../store/useAuthStore";

/** Ported from frontend/src/pages/Login.tsx. */
export default function Login() {
  const { t } = useT();
  const login = useAuthStore((s) => s.login);
  const isLoading = useAuthStore((s) => s.isLoading);
  // After a password reset, the email arrives filled in (?email=)
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const passwordRef = useRef<TextInputInstance>(null);

  const handleSubmit = async () => {
    if (!email || !password) {
      setError(t("common.fillAllFields"));
      return;
    }
    try {
      setError("");
      await login(email.trim(), password);
      // No navigate() here: isAuthenticated flips and the root layout switches to the tabs
    } catch (err) {
      // A 429 (rate limit) must not be shown as wrong credentials
      setError(
        apiStatus(err) === 401
          ? t("login.invalid")
          : apiErrorMessage(err, t("login.failed"), t("common.offline"))
      );
    }
  };

  return (
    <AuthForm
      subtitle={t("login.tagline")}
      footer={
        <Text className="text-sm text-dark-300">
          {t("login.noAccount")}{" "}
          <Link href="/register" replace className="font-semibold text-brand-teal">
            {t("login.register")}
          </Link>
        </Text>
      }
    >
      <TextField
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
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={handleSubmit}
      />

      <Link href="/forgot-password" asChild>
        <Pressable className="self-end active:opacity-70">
          <Text className="text-sm font-semibold text-brand-teal">{t("login.forgot")}</Text>
        </Pressable>
      </Link>

      {error ? <Text className="text-sm text-brand-red">{error}</Text> : null}

      <Button
        label={isLoading ? t("login.submitting") : t("login.submit")}
        onPress={handleSubmit}
        loading={isLoading}
      />
    </AuthForm>
  );
}
