import { router } from 'expo-router'
import { ReactNode, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { Button } from '../../../components/Button'
import { BuildingIcon, DumbbellIcon, HouseIcon, ModalityIcon, TreeIcon } from '../../../components/icons'
import { MessageKey, useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { EquipmentOption, InjuryInput, MuscleOption, onboardingService } from '../../../services/onboarding.service'
import { useProfileStore } from '../../../store/useProfileStore'
import { useThemeColors } from '../../../theme/useThemeColors'

const PRESET_ICON = 'h-6 w-6 text-dark-100'

/** Training places as presets: picking one ticks its equipment, then items can be adjusted */
const PRESETS: { id: string; icon: ReactNode; label: MessageKey; blurb: MessageKey; items: string[] }[] = [
  {
    id: 'gym', icon: <BuildingIcon className={PRESET_ICON} />, label: 'setup.gym', blurb: 'setup.gymBlurb',
    items: ['Barbell', 'Dumbbell', 'Kettlebell', 'EZ Bar', 'Trap Bar', 'Machine', 'Cable Machine', 'Smith Machine',
      'Bench', 'Pull-up Bar', 'Dip Bars', 'Treadmill', 'Rower', 'Bike', 'Elliptical', 'Stair Climber', 'Plyo Box',
      'Medicine Ball', 'Resistance Band', 'Jump Rope', 'Ab Wheel', 'Foam Roller', 'Yoga Mat', 'Bodyweight'],
  },
  {
    id: 'home', icon: <HouseIcon className={PRESET_ICON} />, label: 'setup.home', blurb: 'setup.homeBlurb',
    items: ['Dumbbell', 'Kettlebell', 'Resistance Band', 'Yoga Mat', 'Jump Rope', 'Ab Wheel', 'Foam Roller', 'Bench', 'Bodyweight'],
  },
  {
    id: 'park', icon: <TreeIcon className={PRESET_ICON} />, label: 'setup.park', blurb: 'setup.parkBlurb',
    items: ['Pull-up Bar', 'Dip Bars', 'Gymnastic Rings', 'Bodyweight', 'Resistance Band', 'Jump Rope'],
  },
  {
    id: 'box', icon: <DumbbellIcon className={PRESET_ICON} />, label: 'setup.box', blurb: 'setup.boxBlurb',
    items: ['Barbell', 'Dumbbell', 'Kettlebell', 'Bench', 'Pull-up Bar', 'Gymnastic Rings', 'Plyo Box', 'Medicine Ball',
      'Rower', 'Bike', 'Jump Rope', 'Sled', 'Battle Ropes', 'Ab Wheel', 'Bodyweight'],
  },
  {
    id: 'bodyweight', icon: <ModalityIcon modality="Calisthenics" className={PRESET_ICON} />, label: 'setup.bodyweight', blurb: 'setup.bodyweightBlurb',
    items: ['Bodyweight'],
  },
]

/** Equipment groups; names must match Equipment.name in the seed. Anything else goes under "Other" */
const GROUPS: { title: MessageKey; items: string[] }[] = [
  { title: 'setup.groupFree', items: ['Barbell', 'Dumbbell', 'Kettlebell', 'EZ Bar', 'Trap Bar', 'Medicine Ball'] },
  { title: 'setup.groupMachines', items: ['Machine', 'Cable Machine', 'Smith Machine', 'Treadmill', 'Rower', 'Bike', 'Elliptical', 'Stair Climber'] },
  { title: 'setup.groupRigs', items: ['Bodyweight', 'Pull-up Bar', 'Dip Bars', 'Gymnastic Rings', 'Bench', 'Plyo Box'] },
  { title: 'setup.groupAccessories', items: ['Resistance Band', 'Jump Rope', 'Ab Wheel', 'Sled', 'Battle Ropes', 'Foam Roller', 'Yoga Mat'] },
]

const SEVERITIES: { value: 'avoid' | 'caution'; label: MessageKey; blurb: MessageKey }[] = [
  { value: 'caution', label: 'setup.caution', blurb: 'setup.cautionBlurb' },
  { value: 'avoid', label: 'setup.avoid', blurb: 'setup.avoidBlurb' },
]

/**
 * Training setup, ported from frontend/src/pages/TrainingSetup.tsx: where you
 * train (equipment) and what to train around (injuries). Optional and never
 * gating: equipment only re-orders the exercise lists, and only injuries
 * marked "avoid" hide anything.
 *
 * The web page was English only; every string here is in both dictionaries.
 * Equipment and muscle names come from the server as they are.
 */
export default function TrainingSetup() {
  const { t, tn } = useT()
  const { teal } = useThemeColors()
  const [equipment, setEquipment] = useState<EquipmentOption[]>([])
  const [muscles, setMuscles] = useState<MuscleOption[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [injuries, setInjuries] = useState<InjuryInput[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    Promise.all([onboardingService.getOptions(), onboardingService.getState()])
      .then(([options, state]) => {
        if (!live) return
        setEquipment(options.equipment)
        setMuscles(options.muscles)
        setSelected(new Set(state.equipmentIds))
        setInjuries(state.injuries.map((i) => ({ muscleId: i.muscleId ?? null, label: i.label, severity: i.severity ?? 'caution' })))
      })
      .catch(() => live && setError(t('setup.loadError')))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [t])

  const byName = useMemo(() => new Map(equipment.map((e) => [e.name, e])), [equipment])
  const idsOf = (names: string[]) => names.map((n) => byName.get(n)?.id).filter((id): id is string => !!id)

  // A preset is on when all its items are ticked
  const activePreset = useMemo(() => {
    if (selected.size === 0) return null
    return PRESETS.find((p) => {
      const ids = p.items.map((n) => byName.get(n)?.id).filter(Boolean) as string[]
      return ids.length > 0 && ids.every((id) => selected.has(id))
    })?.id ?? null
  }, [selected, byName])

  const applyPreset = (items: string[]) => {
    const ids = idsOf(items)
    // Tapping the active preset clears it
    setSelected((prev) => (ids.every((id) => prev.has(id)) ? new Set() : new Set(ids)))
  }

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const hasInjury = (muscleId: string) => injuries.some((i) => i.muscleId === muscleId)
  const toggleInjury = (m: MuscleOption) =>
    setInjuries((prev) =>
      prev.some((i) => i.muscleId === m.id)
        ? prev.filter((i) => i.muscleId !== m.id)
        : [...prev, { muscleId: m.id, label: m.name, severity: 'caution' }],
    )
  const setSeverity = (muscleId: string | null | undefined, severity: 'avoid' | 'caution') =>
    setInjuries((prev) => prev.map((i) => (i.muscleId === muscleId ? { ...i, severity } : i)))

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      // Injuries last: that call marks the stage done, so an equipment failure leaves it open
      await onboardingService.setEquipment([...selected])
      await onboardingService.setInjuries(injuries)
      await useProfileStore.getState().reloadSetup()
      router.back()
    } catch (err) {
      setError(apiErrorMessage(err, t('common.saveError'), t('common.offline')))
      setSaving(false)
    }
  }

  if (loading) return <ActivityIndicator className="mt-16" color={teal} />

  const grouped = new Set(GROUPS.flatMap((g) => g.items))
  const ungrouped = equipment.filter((e) => !grouped.has(e.name))

  return (
    <ScrollView className="flex-1 bg-dark-900" contentContainerClassName="px-4 pb-16 pt-3">
      <Text className="text-sm leading-relaxed text-dark-300">{t('setup.intro')}</Text>

      <Text className="mt-7 font-semibold text-dark-100">{t('setup.whereTitle')}</Text>
      <Text className="mb-3 mt-1 text-xs text-dark-400">{t('setup.whereHint')}</Text>
      <View className="flex-row flex-wrap gap-2">
        {PRESETS.map((p) => {
          const on = activePreset === p.id
          return (
            <Pressable
              key={p.id}
              onPress={() => applyPreset(p.items)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ width: '48.8%' }}
              className={`rounded-card border p-3 ${on ? 'border-brand-teal bg-brand-teal/10' : 'border-dark-600 bg-dark-800'}`}
            >
              {p.icon}
              <Text className={`mt-1.5 text-sm font-semibold ${on ? 'text-brand-teal' : 'text-dark-100'}`}>{t(p.label)}</Text>
              <Text className="mt-0.5 text-[11px] leading-snug text-dark-400">{t(p.blurb)}</Text>
            </Pressable>
          )
        })}
      </View>

      <Text className="mt-8 font-semibold text-dark-100">{t('setup.equipment')}</Text>
      <Text className="mb-4 mt-1 text-xs text-dark-400">
        {selected.size === 0 ? t('setup.noneSelected') : tn('setup.selected', selected.size)}
      </Text>
      {[...GROUPS.map((g) => ({ title: t(g.title), items: g.items.map((n) => byName.get(n)).filter((e): e is EquipmentOption => !!e) })),
        { title: t('setup.groupOther'), items: ungrouped }]
        .filter((g) => g.items.length > 0)
        .map((g) => (
          <View key={g.title} className="mb-5">
            <Text className="mb-2 text-[11px] uppercase tracking-wide text-dark-400">{g.title}</Text>
            <View className="flex-row flex-wrap gap-2">
              {g.items.map((e) => (
                <Pill key={e.id} label={e.name} selected={selected.has(e.id)} onPress={() => toggle(e.id)} />
              ))}
            </View>
          </View>
        ))}

      <Text className="mt-6 font-semibold text-dark-100">{t('setup.injuriesTitle')}</Text>
      <Text className="mb-4 mt-1 text-xs leading-relaxed text-dark-400">{t('setup.injuriesHint')}</Text>
      <View className="mb-4 flex-row flex-wrap gap-2">
        {muscles.map((m) => (
          <Pill key={m.id} label={m.name} tone="warn" selected={hasInjury(m.id)} onPress={() => toggleInjury(m)} />
        ))}
      </View>

      {injuries.map((injury) => (
        <View key={injury.muscleId ?? injury.label} className="mb-2.5 rounded-card border border-dark-600 bg-dark-800 p-3.5">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-sm font-semibold text-dark-100">{injury.label}</Text>
            <Pressable
              onPress={() => setInjuries((prev) => prev.filter((i) => i.muscleId !== injury.muscleId))}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text className="text-xs text-dark-400">{t('common.remove')}</Text>
            </Pressable>
          </View>
          <View className="flex-row gap-2">
            {SEVERITIES.map((s) => {
              const on = injury.severity === s.value
              return (
                <Pressable
                  key={s.value}
                  onPress={() => setSeverity(injury.muscleId, s.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  className={`flex-1 rounded-btn border px-3 py-2.5 ${on ? 'border-brand-yellow bg-brand-yellow/10' : 'border-dark-600 bg-dark-900'}`}
                >
                  <Text className={`text-xs font-semibold ${on ? 'text-brand-yellow' : 'text-dark-100'}`}>{t(s.label)}</Text>
                  <Text className="mt-0.5 text-[10px] text-dark-400">{t(s.blurb)}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>
      ))}

      {error ? <Text className="mt-4 text-sm text-brand-red">{error}</Text> : null}
      <View className="mt-8">
        <Button label={saving ? t('common.saving') : t('common.save')} onPress={save} disabled={saving || equipment.length === 0} />
      </View>
    </ScrollView>
  )
}

function Pill({ label, selected, onPress, tone = 'teal' }: {
  label: string
  selected: boolean
  onPress: () => void
  tone?: 'teal' | 'warn'
}) {
  const on = tone === 'warn' ? 'border-brand-yellow bg-brand-yellow/10' : 'border-brand-teal bg-brand-teal/10'
  const onText = tone === 'warn' ? 'text-brand-yellow' : 'text-brand-teal'
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      className={`rounded-full border px-3.5 py-2 ${selected ? on : 'border-dark-600 bg-dark-800'}`}
    >
      <Text className={`text-[13px] font-medium ${selected ? onText : 'text-dark-300'}`}>{label}</Text>
    </Pressable>
  )
}
