import { Text, View } from "react-native";
import { Button } from "../../components/Button";
import { LanguageSwitch } from "../../components/LanguageSwitch";
import { Screen } from "../../components/Screen";
import { useT } from "../../i18n";
import { settingsService } from "../../services/settings.service";
import { useAuthStore } from "../../store/useAuthStore";
import { useLocaleStore } from "../../store/useLocaleStore";

/** Profile. For now: who is signed in, the language (saved to the account), sign out. */
export default function Profile() {
  const { t } = useT();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  // Signed in, a language change is saved to the account straight away
  const locale = useLocaleStore((s) => s.locale);
  const onLanguagePicked = () => {
    const picked = useLocaleStore.getState().locale;
    if (picked !== locale) settingsService.updateSettings({ language: picked }).catch(() => {});
  };

  return (
    <Screen scroll>
      <Text className="text-3xl font-bold text-white">{t("nav.profile")}</Text>

      <View className="mt-8 rounded-card border border-dark-600 bg-dark-800 p-4">
        <Text className="text-lg font-semibold text-white">{user?.profile?.name ?? "—"}</Text>
        <Text className="mt-1 text-dark-300">{user?.email}</Text>
      </View>

      <View className="mt-4 flex-row items-center justify-between rounded-card border border-dark-600 bg-dark-800 p-4">
        <Text className="text-white">{t("common.language")}</Text>
        <View onTouchEnd={onLanguagePicked}>
          <LanguageSwitch pending={false} />
        </View>
      </View>

      {/* Right after the settings (like iOS Settings), not pinned to the screen bottom */}
      <View className="mt-8">
        <Button label={t("profile.signOut")} variant="secondary" onPress={() => void logout()} />
      </View>
    </Screen>
  );
}
