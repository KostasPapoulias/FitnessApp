import { NativeTabs } from "expo-router/native-tabs";
import { useT } from "../../i18n";
import { useThemeColors } from "../../theme/useThemeColors";

/**
 * The signed-in app: native bottom tabs (UITabBar on iOS, Material on Android).
 * Icons: `sf` = SF Symbols (iOS), `md` = Material Symbols (Android).
 * Same five destinations as the web BottomNav; "Plan" is the workout tab.
 */
export default function AppLayout() {
  const { t } = useT();
  const colors = useThemeColors();
  return (
    <NativeTabs backgroundColor={colors.neutral[800]} tintColor={colors.teal} iconColor={colors.neutral[300]}>
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Label>{t("nav.home")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} md="home" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="calendar">
        <NativeTabs.Trigger.Label>{t("nav.calendar")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="workout">
        <NativeTabs.Trigger.Label>{t("nav.plan")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="dumbbell.fill" md="fitness_center" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="ai">
        <NativeTabs.Trigger.Label>{t("nav.ai")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "sparkles", selected: "sparkles" }} md="chat" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>{t("nav.profile")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "person", selected: "person.fill" }} md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
