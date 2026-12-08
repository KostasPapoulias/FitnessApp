import { Link } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Screen } from "../../../components/Screen";
import { useHealth } from "../../../hooks/useHealth";
import { useT } from "../../../i18n";
import { useAuthStore } from "../../../store/useAuthStore";

/** Home. For now: the greeting and the backend status from the first health-check screen. */
export default function Home() {
  const { t } = useT();
  const user = useAuthStore((s) => s.user);
  const { data, error, loading, refresh } = useHealth();

  return (
    <Screen scroll>
      <Text className="text-dark-300">{t("home.hello")}</Text>
      <Text className="text-3xl font-bold text-white">{user?.profile?.name ?? user?.email}</Text>

      <View className="mt-8 rounded-card border border-dark-600 bg-dark-800 p-4">
        <Text className="mb-2 text-xs uppercase text-dark-400">API</Text>
        {loading && <ActivityIndicator color="#00D4AA" />}
        {data && <Text className="text-brand-green">{data.message}</Text>}
        {error && <Text className="text-brand-red">{error}</Text>}
        <Pressable onPress={refresh} disabled={loading} className="mt-3 self-start active:opacity-70">
          <Text className="font-semibold text-brand-teal">Retry</Text>
        </Pressable>
      </View>

      {/* Link + asChild: the Pressable becomes the link (like the web's <Link className=...>) */}
      <Link href="/history" asChild>
        <Pressable className="mt-4 flex-row items-center gap-2 rounded-btn border border-dark-600 bg-dark-800 px-3 py-3 active:opacity-80">
          <Text className="flex-1 text-sm font-semibold text-white">{t("home.history")}</Text>
          <Text className="text-dark-400">›</Text>
        </Pressable>
      </Link>
    </Screen>
  );
}
