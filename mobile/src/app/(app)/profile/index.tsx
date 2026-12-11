import { router } from "expo-router";
import { Text, View } from "react-native";
import { Button } from "../../components/Button";
import { GlobeIcon, HistoryListIcon, MoonIcon, TrendingUpIcon, UserIcon } from "../../components/icons";
import { LanguageSwitch } from "../../components/LanguageSwitch";
import { RowDivider, SettingsCard, SettingsRow } from "../../components/SettingsRow";
import { SexPicker } from "../../components/SexPicker";
import { ThemePicker } from "../../components/ThemePicker";
import { Screen } from "../../components/Screen";
import { useT } from "../../i18n";
import { settingsService } from "../../services/settings.service";
import { useAuthStore } from "../../store/useAuthStore";
import { useLocaleStore } from "../../store/useLocaleStore";

/** Icons in rows: grey, like the web's SettingsRow */
const ROW_ICON = "h-5 w-5 text-dark-300";

/**
 * Profile. For now: who is signed in, training links, and settings: theme
 * (saved on the device), language and sex (saved to the account). Sign out.
 */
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
      <Text className="text-3xl font-bold text-dark-100">{t("nav.profile")}</Text>

      <View className="mt-8 rounded-card border border-dark-600 bg-dark-800 p-4">
        <Text className="text-lg font-semibold text-dark-100">{user?.profile?.name ?? "—"}</Text>
        <Text className="mt-1 text-dark-300">{user?.email}</Text>
      </View>

      <SettingsCard title={t("profile.yourTraining")}>
        {/* Progress and History live in the Home tab's stack; these switch tab and open them */}
        <SettingsRow
          icon={<TrendingUpIcon className={ROW_ICON} />}
          label={t("profile.progress")}
          sublabel={t("profile.progressSub")}
          onPress={() => router.push("/progress")}
        />
        <RowDivider />
        <SettingsRow
          icon={<HistoryListIcon className={ROW_ICON} />}
          label={t("profile.history")}
          sublabel={t("profile.historySub")}
          onPress={() => router.push("/history")}
        />
      </SettingsCard>

      <SettingsCard title={t("profile.settings")}>
        <SettingsRow icon={<MoonIcon className={ROW_ICON} />} label={t("profile.appearance")}>
          <ThemePicker />
        </SettingsRow>
        <RowDivider />
        <SettingsRow
          icon={<GlobeIcon className={ROW_ICON} />}
          label={t("common.language")}
          right={
            <View onTouchEnd={onLanguagePicked}>
              <LanguageSwitch pending={false} />
            </View>
          }
        />
        <RowDivider />
        <SettingsRow icon={<UserIcon className={ROW_ICON} />} label={t("profile.gender")}>
          <SexPicker />
        </SettingsRow>
      </SettingsCard>

      {/* Right after the settings (like iOS Settings), not pinned to the screen bottom */}
      <View className="mt-8">
        <Button label={t("profile.signOut")} variant="secondary" onPress={() => void logout()} />
      </View>
    </Screen>
  );
}
