import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, RefreshControl, Switch, Text, View } from 'react-native'
import { Button } from '../../../components/Button'
import {
  DownloadIcon, GlobeIcon, ModalityIcon, HistoryListIcon, LockIcon, MoonIcon, RulerIcon, SparkleIcon,
  TrainingSetupIcon, TrashIcon, TrendingUpIcon, UserIcon,
} from '../../../components/icons'
import { BodyweightCard } from '../../../components/profile/BodyweightCard'
import { Card, PillSwitch, StatCard } from '../../../components/profile/bits'
import { TrainingLoadCard } from '../../../components/profile/TrainingLoadCard'
import { Screen } from '../../../components/Screen'
import { RowDivider, SettingsCard, SettingsRow } from '../../../components/SettingsRow'
import { ThemePicker } from '../../../components/ThemePicker'
import { LANGUAGE_NAMES, LOCALES, MessageKey, useT } from '../../../i18n'
import { readinessTone } from '../../../lib/fatigueColors'
import { FOCUS_LABEL, FOCUS_MODALITY, useTrainingFocus } from '../../../lib/trainingFocus'
import { apiErrorMessage } from '../../../lib/apiError'
import { shareExportPdf } from '../../../lib/exportReport'
import { cmToFeetInches, kgToLb } from '../../../services/onboarding.service'
import { profileService } from '../../../services/profile.service'
import { useAuthStore } from '../../../store/useAuthStore'
import { useFatigueStore } from '../../../store/useFatigueStore'
import { useProfileStore } from '../../../store/useProfileStore'
import { useThemeColors } from '../../../theme/useThemeColors'

const ROW_ICON = 'h-5 w-5 text-dark-300'

const SEXES = ['male', 'female', 'other', 'prefer_not_to_say'] as const
const LEVELS = ['beginner', 'intermediate', 'advanced'] as const

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (list as readonly string[]).includes(value)

/** Whole years since the birth date */
const ageFrom = (birthDate: string | null | undefined, fallback?: number) => {
  if (!birthDate) return fallback ?? null
  const born = new Date(birthDate)
  if (Number.isNaN(born.getTime())) return fallback ?? null
  const now = new Date()
  let age = now.getFullYear() - born.getFullYear()
  if (now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())) age--
  return age
}

/**
 * Profile, ported from frontend/src/pages/Profile.tsx: who you are, today's
 * readiness, the weeks-long load, bodyweight, totals and settings.
 *
 * Wiring:
 * - Data lives in useProfileStore, loaded when the tab comes into view (and on
 *   pull-to-refresh). Readiness and training load come from useFatigueStore,
 *   which Home shares.
 * - Edit, Training setup and Security are screens of this tab's stack
 *   (profile/_layout.tsx). They save through the store, so this page updates
 *   the moment they close.
 * - Settings save optimistically: the switch moves at once and moves back,
 *   with a message, if the server refuses.
 *
 * Differences from the web: sex is set in Edit profile (no separate picker);
 * height and weight show in your units; the export is a PDF for the share
 * sheet. Not here yet: sleep and nutrition logging, Notifications and the PIN
 * lock (see security.tsx).
 */
export default function Profile() {
  const { t, tn, num, locale } = useT()
  const { teal, neutral } = useThemeColors()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const { data, weight, setup, status, settingsError } = useProfileStore()
  const readiness = useFatigueStore((s) => s.readinessScore)
  const load = useFatigueStore((s) => s.trainingLoad)
  const systemic = useFatigueStore((s) => s.systemicFatigue)
  const [refreshing, setRefreshing] = useState(false)
  const [exporting, setExporting] = useState(false)

  const refresh = useCallback(async () => {
    const fatigue = useFatigueStore.getState()
    await Promise.all([useProfileStore.getState().load(), fatigue.fetchTrainingLoad(), fatigue.fetchFatigue()])
  }, [])

  useFocusEffect(
    useCallback(() => {
      void refresh()
    }, [refresh]),
  )

  const profile = data?.profile ?? user?.profile ?? null
  const settings = data?.settings ?? null
  const imperial = settings?.preferredUnit === 'imperial'
  const today = data?.today

  const focus = useTrainingFocus()
  const levelLabel = isOneOf(LEVELS, profile?.fitnessLevel) ? t(`level.${profile.fitnessLevel}` as MessageKey) : profile?.fitnessLevel
  const sexLabel = isOneOf(SEXES, profile?.gender) ? t(`sex.${profile.gender}` as MessageKey) : profile?.gender
  const age = ageFrom(profile?.birthDate, profile?.age)
  const initial = (profile?.name || user?.email || 'U')[0].toUpperCase()

  const heightText = profile?.height
    ? imperial ? `${cmToFeetInches(profile.height).feet}′ ${cmToFeetInches(profile.height).inches}″` : `${Math.round(profile.height)} cm`
    : '—'
  const weightText = profile?.weight ? (imperial ? `${num(kgToLb(profile.weight))} lb` : `${num(profile.weight)} kg`) : '—'
  const volume = data?.stats.totalVolume ?? 0
  const volumeText = volume >= 1000 ? `${num(volume / 1000)}t` : `${Math.round(volume)}kg`

  const saveSettings = useProfileStore.getState().saveSettings

  const onExport = async () => {
    if (exporting) return
    setExporting(true)
    try {
      await shareExportPdf(locale, profile?.gender ?? null)
    } catch (err) {
      Alert.alert(t('profile.export'), apiErrorMessage(err, t('profile.exportFailed'), t('common.offline')))
    } finally {
      setExporting(false)
    }
  }

  const onDelete = () =>
    Alert.alert(t('profile.deleteConfirmTitle'), t('profile.deleteConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profile.deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          try {
            await profileService.deleteAccount()
            // Signing out sends the app back to the login screen by itself
            await logout()
          } catch (err) {
            Alert.alert(t('profile.delete'), apiErrorMessage(err, t('profile.deleteFailed'), t('common.offline')))
          }
        },
      },
    ])

  if (status === 'loading' && !data) {
    return (
      <Screen>
        <ActivityIndicator className="mt-24" color={teal} />
      </Screen>
    )
  }

  return (
    <Screen
      scroll
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={neutral[300]}
          onRefresh={async () => {
            setRefreshing(true)
            await refresh()
            setRefreshing(false)
          }}
        />
      }
    >
      <Text className="text-3xl font-bold text-dark-100">{t('profile.title')}</Text>
      {status === 'error' && <Text className="mt-2 text-sm text-brand-red">{t('profile.loadError')}</Text>}

      {/* Avatar and name */}
      <View className="mt-5 flex-row items-center gap-4">
        <Pressable onPress={() => router.push('/profile/edit')} accessibilityRole="button" accessibilityLabel={t('profile.editProfile')}>
          <View className="h-16 w-16 items-center justify-center rounded-full bg-brand-orange">
            <Text className="text-2xl font-bold text-black">{initial}</Text>
          </View>
          <View className="absolute -bottom-0.5 -right-0.5 h-6 w-6 items-center justify-center rounded-full border-2 border-dark-900 bg-brand-teal">
            <Text className="text-xs font-bold text-black">+</Text>
          </View>
        </Pressable>
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-xl font-bold text-dark-100">{profile?.name || t('common.athlete')}</Text>
          <Text className="text-sm text-dark-400">
            {levelLabel ?? t('common.athlete')} · {t(FOCUS_LABEL[focus])}
          </Text>
          <Text numberOfLines={1} className="mt-0.5 text-xs text-dark-400">{user?.email}</Text>
        </View>
      </View>

      {/* Today's readiness */}
      <Card title={t('profile.todaysReadiness')}>
        <View className="flex-row gap-2">
          <StatCard value={`${readiness}%`} label={t('profile.statReadiness')} tone={readinessTone(readiness)} />
          <StatCard value={today?.hrv ? String(Math.round(today.hrv)) : '—'} label={t('profile.statHrv')} tone="text-brand-orange" />
        </View>
      </Card>

      <SettingsCard title={t('profile.yourTraining')}>
        {/* Progress and History live in the Home tab's stack */}
        <SettingsRow
          icon={<TrendingUpIcon className={ROW_ICON} />}
          label={t('profile.progress')}
          sublabel={t('profile.progressSub')}
          onPress={() => router.push('/progress')}
        />
        <RowDivider />
        <SettingsRow
          icon={<HistoryListIcon className={ROW_ICON} />}
          label={t('profile.history')}
          sublabel={t('profile.historySub')}
          onPress={() => router.push('/history')}
        />
      </SettingsCard>

      <TrainingLoadCard load={load} systemicFatigue={systemic} />

      <BodyweightCard points={weight} heightCm={profile?.height ?? null} imperial={imperial} />

      <Card
        title={t('profile.bodyStats')}
        action={
          <Pressable onPress={() => router.push('/profile/edit')} hitSlop={8} accessibilityRole="button">
            <Text className="text-xs text-brand-teal">{t('profile.edit')}</Text>
          </Pressable>
        }
      >
        <View className="flex-row flex-wrap gap-y-3">
          {[
            [t('profile.height'), heightText],
            [t('profile.weight'), weightText],
            [t('profile.age'), age != null ? `${age} ${t('unit.years')}` : '—'],
            [t('profile.gender'), sexLabel ?? '—'],
          ].map(([label, value]) => (
            <View key={label} className="w-1/2 flex-row items-center justify-between pr-4">
              <Text className="text-sm text-dark-400">{label}</Text>
              <Text className="text-sm font-medium text-dark-100">{value}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card title={t('profile.summary')}>
        <View className="flex-row items-center">
          {[
            [String(data?.stats.totalWorkouts ?? 0), t('profile.workouts')],
            [volumeText, t('profile.totalVolume')],
            [data?.stats.avgRpe ? num(data.stats.avgRpe) : '—', t('profile.avgRpe')],
          ].map(([value, label], i) => (
            <View key={label} className={`flex-1 items-center ${i > 0 ? 'border-l border-dark-600' : ''}`}>
              <Text className="text-2xl font-bold text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>{value}</Text>
              <Text className="mt-1 text-xs text-dark-400">{label}</Text>
            </View>
          ))}
        </View>
      </Card>

      <SettingsCard title={t('profile.settings')}>
        <SettingsRow
          icon={<UserIcon className={ROW_ICON} />}
          label={t('profile.editProfile')}
          sublabel={t('profile.editProfileSub')}
          onPress={() => router.push('/profile/edit')}
        />
        <RowDivider />
        <SettingsRow
          icon={<ModalityIcon modality={FOCUS_MODALITY[focus]} className={ROW_ICON} />}
          label={t('field.focus')}
          sublabel={t(FOCUS_LABEL[focus])}
          onPress={() => router.push('/profile/focus')}
        />
        <RowDivider />
        <SettingsRow
          icon={<TrainingSetupIcon className={ROW_ICON} />}
          label={t('profile.trainingSetup')}
          sublabel={
            setup && (setup.equipmentIds.length > 0 || setup.injuries.length > 0)
              ? `${tn('profile.trainingSetupEquipment', setup.equipmentIds.length)} · ${tn('profile.trainingSetupInjuries', setup.injuries.length)}`
              : t('profile.trainingSetupNone')
          }
          onPress={() => router.push('/profile/setup')}
        />

        <RowDivider />
        <SettingsRow
          icon={<RulerIcon className={ROW_ICON} />}
          label={t('profile.units')}
          sublabel={imperial ? t('profile.unitsImperial') : t('profile.unitsMetric')}
          right={
            <PillSwitch
              label={t('profile.units')}
              value={imperial ? 'imperial' : 'metric'}
              options={[{ value: 'metric', label: 'kg/cm' }, { value: 'imperial', label: 'lb/ft' }] as const}
              onChange={(preferredUnit) => void saveSettings({ preferredUnit })}
            />
          }
        />
        <RowDivider />
        <SettingsRow icon={<MoonIcon className={ROW_ICON} />} label={t('profile.appearance')}>
          <ThemePicker />
        </SettingsRow>
        <RowDivider />
        <SettingsRow
          icon={<GlobeIcon className={ROW_ICON} />}
          label={t('common.language')}
          right={
            <PillSwitch
              label={t('common.language')}
              value={locale}
              options={LOCALES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l].short }))}
              onChange={(language) => void saveSettings({ language })}
            />
          }
        />
        <RowDivider />
        <SettingsRow
          icon={<SparkleIcon className={ROW_ICON} />}
          label={t('profile.aiConsent')}
          sublabel={settings?.aiConsentEnabled === false ? t('profile.aiConsentOff') : t('profile.aiConsentOn')}
          right={
            <Switch
              value={settings?.aiConsentEnabled ?? true}
              disabled={!settings}
              onValueChange={(aiConsentEnabled) => void saveSettings({ aiConsentEnabled })}
              trackColor={{ true: teal, false: neutral[600] }}
              accessibilityLabel={t('profile.aiConsent')}
            />
          }
        />
        {settingsError && <Text className="px-4 pb-3 text-xs text-brand-red">{t('profile.saveFailed')}</Text>}
      </SettingsCard>

      <SettingsCard title={t('profile.account')}>
        <SettingsRow
          icon={<LockIcon className={ROW_ICON} />}
          label={t('profile.security')}
          sublabel={t('profile.securitySubMobile')}
          onPress={() => router.push('/profile/security')}
        />
        <RowDivider />
        <SettingsRow
          icon={<DownloadIcon className={ROW_ICON} />}
          label={t('profile.export')}
          sublabel={exporting ? t('profile.exporting') : t('profile.exportPdfSub')}
          right={exporting ? <ActivityIndicator color={teal} /> : undefined}
          onPress={onExport}
        />
        <RowDivider />
        <Pressable onPress={onDelete} accessibilityRole="button" className="flex-row items-center gap-3 px-4 py-3 active:bg-dark-700">
          <View className="w-5 items-center">
            <TrashIcon className="h-5 w-5 text-brand-red" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-medium text-brand-red">{t('profile.delete')}</Text>
            <Text className="mt-0.5 text-xs text-dark-400">{t('profile.deleteSub')}</Text>
          </View>
        </Pressable>
      </SettingsCard>

      {/* Right after the settings (like iOS Settings), not pinned to the screen bottom */}
      <View className="mb-4 mt-8">
        <Button label={t('profile.signOut')} variant="secondary" onPress={() => void logout()} />
      </View>
    </Screen>
  )
}
