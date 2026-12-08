import { ReactNode, useEffect, useMemo, useState } from "react";
import { BackHandler, Platform, Pressable, ScrollView, Text, View } from "react-native";
// Drop-in for RN's KeyboardAvoidingView that moves in sync with the keyboard
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BirthDateField, DateParts, LIMITS, MIN_AGE, NumberField, num, resolveBirthDate, within,
} from "../../components/forms/Fields";
import { useT } from "../../i18n";
import { apiErrorMessage } from "../../lib/apiError";
import {
  OnboardingAnswers, feetInchesToCm, lbToKg, onboardingService,
} from "../../services/onboarding.service";
import { CakeIcon, ScaleIcon, TargetIcon } from "../../components/icons";
import { useAuthStore } from "../../store/useAuthStore";
import { useThemeColors } from "../../theme/useThemeColors";

/**
 * The gated onboarding stage, ported from frontend/src/pages/Onboarding.tsx:
 * one question per step, submitted only at the end. Numeric fields hold
 * strings (Number('') is 0); parsing happens on validate and submit.
 *
 * No navigate() at the end: submit refreshes the user, `onboardingCompletedAt`
 * appears, and the root layout's Stack.Protected switches to the tabs.
 */

type Sex = OnboardingAnswers["sex"];
type Level = OnboardingAnswers["fitnessLevel"];
type Goal = OnboardingAnswers["goal"];

// Values only; labels are dictionary keys built from them.
const SEXES: Sex[] = ["male", "female", "other", "prefer_not_to_say"];
const LEVELS: Level[] = ["beginner", "intermediate", "advanced"];
const GOALS: Goal[] = ["hypertrophy", "strength", "endurance", "weight_loss"];
const TOTAL_STEPS = 5;

export default function Onboarding() {
  const user = useAuthStore((s) => s.user);
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const imperial = user?.settings?.preferredUnit === "imperial";

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [sex, setSex] = useState<Sex | null>(null);
  const [birthParts, setBirthParts] = useState<DateParts>({ day: "", month: "", year: "" });

  // Metric fields
  const [cm, setCm] = useState("");
  const [kg, setKg] = useState("");
  // Imperial fields held separately, so typing doesn't re-split through a conversion
  const [feet, setFeet] = useState("");
  const [inches, setInches] = useState("");
  const [lb, setLb] = useState("");

  const [level, setLevel] = useState<Level | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [daysPerWeek, setDaysPerWeek] = useState<number | null>(null);
  const [experienceYears, setExperienceYears] = useState("");

  const exampleYear = useMemo(() => new Date().getFullYear() - MIN_AGE - 12, []);
  const birth = useMemo(() => resolveBirthDate(birthParts), [birthParts]);

  // Height and weight in metric, whatever was typed
  const measurements = useMemo(() => {
    if (imperial) {
      const f = num(feet), i = num(inches), l = num(lb);
      const heightOk = within(f, LIMITS.feet) && within(i, LIMITS.inches);
      const weightOk = within(l, LIMITS.lb);
      return {
        heightCm: heightOk ? feetInchesToCm(f!, i!) : null,
        weightKg: weightOk ? lbToKg(l!) : null,
      };
    }
    const c = num(cm), k = num(kg);
    return {
      heightCm: within(c, LIMITS.cm) ? c : null,
      weightKg: within(k, LIMITS.kg) ? k : null,
    };
  }, [imperial, cm, kg, feet, inches, lb]);

  const canAdvance = (): boolean => {
    switch (step) {
      case 0: return true;
      case 1: return sex !== null && birth.date !== null;
      case 2: return measurements.heightCm !== null && measurements.weightKg !== null;
      case 3: return level !== null;
      case 4: return goal !== null;
      default: return false;
    }
  };

  const submit = async () => {
    setSaving(true);
    setError("");
    try {
      const years = num(experienceYears);
      await onboardingService.complete({
        sex: sex!,
        birthDate: birth.date!.toISOString(),
        heightCm: Math.round(measurements.heightCm! * 10) / 10,
        weightKg: Math.round(measurements.weightKg! * 10) / 10,
        fitnessLevel: level!,
        goal: goal!,
        ...(daysPerWeek != null ? { trainingDaysPerWeek: daysPerWeek } : {}),
        ...(years != null ? { experienceYears: years } : {}),
      });
      // Refresh the user: onboardingCompletedAt appears and the root layout moves on
      await fetchMe();
    } catch (err) {
      setError(apiErrorMessage(err, t("onboarding.saveFailed"), t("common.offline")));
      setSaving(false);
    }
  };

  const next = () => (step === TOTAL_STEPS - 1 ? void submit() : setStep((s) => s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));

  // Android's hardware/gesture back goes to the previous question instead of
  // closing the app. Returning true means "handled".
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (step === 0) return false;
      setStep((s) => s - 1);
      return true;
    });
    return () => sub.remove();
  }, [step]);

  return (
    <KeyboardAvoidingView
      // style, not className: NativeWind only styles React Native's own components
      style={{ flex: 1, backgroundColor: colors.neutral[900] }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View className="flex-1 px-6" style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
        {/* Progress (the intro step counts, so the bar is never empty) */}
        <View className="mb-8 flex-row gap-1.5">
          {Array.from({ length: TOTAL_STEPS }, (_, i) => (
            <View key={i} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-brand-teal" : "bg-dark-700"}`} />
          ))}
        </View>

        {/* The question scrolls; the buttons stay pinned at the bottom */}
        <ScrollView
          className="flex-1"
          contentContainerClassName="flex-grow"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step === 0 && <IntroStep name={user?.profile?.name} />}

          {step === 1 && (
            <Step title={t("onboarding.aboutTitle")} subtitle={t("onboarding.aboutSubtitle")}>
              <View className="gap-2">
                {SEXES.map((o) => (
                  <Choice key={o} selected={sex === o} onPress={() => setSex(o)} label={t(`sex.${o}`)} />
                ))}
              </View>

              <View className="mt-7">
                <BirthDateField value={birthParts} onChange={setBirthParts} error={birth.error} />
                {!birth.error && (
                  <Text className="mt-1.5 text-xs text-dark-400">
                    {t("onboarding.birthHint", { year: exampleYear })}
                  </Text>
                )}
              </View>
            </Step>
          )}

          {step === 2 && (
            <Step title={t("onboarding.bodyTitle")} subtitle={t("onboarding.bodySubtitle")}>
              {imperial ? (
                <>
                  <Label>{t("field.height")}</Label>
                  <View className="mb-6 flex-row gap-3">
                    <NumberField value={feet} onChange={setFeet} unit="ft" placeholder="5" limits={LIMITS.feet} />
                    <NumberField value={inches} onChange={setInches} unit="in" placeholder="10" limits={LIMITS.inches} />
                  </View>
                  <Label>{t("field.weight")}</Label>
                  <NumberField value={lb} onChange={setLb} unit="lb" placeholder="165" limits={LIMITS.lb} decimal />
                </>
              ) : (
                <>
                  <Label>{t("field.height")}</Label>
                  <View className="mb-6 flex-row">
                    <NumberField value={cm} onChange={setCm} unit="cm" placeholder="175" limits={LIMITS.cm} />
                  </View>
                  <Label>{t("field.weight")}</Label>
                  <View className="flex-row">
                    <NumberField value={kg} onChange={setKg} unit="kg" placeholder="75" limits={LIMITS.kg} decimal />
                  </View>
                </>
              )}
            </Step>
          )}

          {step === 3 && (
            <Step title={t("onboarding.experienceTitle")} subtitle={t("onboarding.experienceSubtitle")}>
              <View className="gap-2">
                {LEVELS.map((o) => (
                  <Choice key={o} selected={level === o} onPress={() => setLevel(o)}
                          label={t(`level.${o}`)} blurb={t(`level.${o}Blurb`)} />
                ))}
              </View>

              <View className="mt-7">
                <Label optional={t("common.optional")}>{t("field.daysPerWeek")}</Label>
              </View>
              <View className="flex-row gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                  const selected = daysPerWeek === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setDaysPerWeek(selected ? null : d)}
                      className={`flex-1 items-center rounded-btn py-3 ${selected ? "bg-brand-teal" : "border border-dark-600 bg-dark-800"}`}
                    >
                      <Text className={`font-semibold ${selected ? "text-black" : "text-dark-300"}`}>{d}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View className="mt-6">
                <Label optional={t("common.optional")}>{t("field.yearsTraining")}</Label>
              </View>
              <View className="flex-row">
                <NumberField value={experienceYears} onChange={setExperienceYears}
                             unit={t("unit.years")} placeholder="2.5" limits={{ min: 0, max: 80 }} decimal />
              </View>
            </Step>
          )}

          {step === 4 && (
            <Step title={t("onboarding.goalTitle")} subtitle={t("onboarding.goalSubtitle")}>
              <View className="gap-2">
                {GOALS.map((o) => (
                  <Choice key={o} selected={goal === o} onPress={() => setGoal(o)}
                          label={t(`goal.${o}`)} blurb={t(`goal.${o}Blurb`)} />
                ))}
              </View>
            </Step>
          )}
        </ScrollView>

        {error ? <Text className="mb-3 mt-3 text-sm text-brand-red">{error}</Text> : null}

        <View className="mt-6 flex-row gap-3">
          {step > 0 && (
            <Pressable
              onPress={back}
              disabled={saving}
              className={`items-center justify-center rounded-btn border border-dark-600 bg-dark-800 px-6 py-4 active:opacity-80 ${saving ? "opacity-50" : ""}`}
            >
              <Text className="font-semibold text-dark-300">{t("common.back")}</Text>
            </Pressable>
          )}
          <Pressable
            onPress={next}
            disabled={!canAdvance() || saving}
            className={`flex-1 items-center justify-center rounded-btn bg-brand-teal py-4 active:opacity-80 ${!canAdvance() || saving ? "opacity-40" : ""}`}
          >
            <Text className="font-bold text-black">
              {saving ? t("common.saving") : step === TOTAL_STEPS - 1 ? t("onboarding.finish") : t("common.continue")}
            </Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

//  Step scaffolding

function Step({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <View>
      <Text className="text-3xl font-bold text-dark-100">{title}</Text>
      {subtitle ? <Text className="mb-8 mt-2 leading-relaxed text-dark-300">{subtitle}</Text> : null}
      {children}
    </View>
  );
}

/** Field label; `optional` adds the greyed "(optional)" after it (nested Text = inline span). */
function Label({ children, optional }: { children: ReactNode; optional?: string }) {
  return (
    <Text className="mb-2 text-sm text-dark-300">
      {children}
      {optional ? <Text className="text-dark-400"> {optional}</Text> : null}
    </Text>
  );
}

function Choice({ selected, onPress, label, blurb }: {
  selected: boolean; onPress: () => void; label: string; blurb?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      className={`rounded-btn border px-4 py-4 ${selected ? "border-brand-teal bg-brand-teal/10" : "border-dark-600 bg-dark-800"}`}
    >
      <Text className={`font-semibold ${selected ? "text-brand-teal" : "text-dark-100"}`}>{label}</Text>
      {blurb ? <Text className="mt-0.5 text-sm text-dark-300">{blurb}</Text> : null}
    </Pressable>
  );
}

function IntroStep({ name }: { name?: string }) {
  const { t } = useT();
  return (
    <View className="flex-1 justify-center">
      <Text className="text-4xl font-bold leading-tight text-dark-100">
        {name ? t("onboarding.welcomeName", { name }) : t("onboarding.welcome")}
      </Text>
      <Text className="mt-4 leading-relaxed text-dark-300">{t("onboarding.intro1")}</Text>
      <Text className="mt-4 leading-relaxed text-dark-300">{t("onboarding.intro2")}</Text>

      <View className="mt-8 gap-3">
        <IntroPoint icon={<ScaleIcon className={INTRO_ICON} />} text={t("onboarding.pointWeight")} />
        <IntroPoint icon={<CakeIcon className={INTRO_ICON} />} text={t("onboarding.pointAge")} />
        <IntroPoint icon={<TargetIcon className={INTRO_ICON} />} text={t("onboarding.pointGoal")} />
      </View>
    </View>
  );
}

const INTRO_ICON = "h-5 w-5 text-brand-teal";

/** A bullet with an icon, as on the web. */
function IntroPoint({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <View className="flex-row items-start gap-3">
      <View className="mt-0.5">{icon}</View>
      <Text className="flex-1 text-sm leading-relaxed text-dark-300">{text}</Text>
    </View>
  );
}
