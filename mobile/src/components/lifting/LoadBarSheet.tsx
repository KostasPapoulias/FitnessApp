import { useState } from 'react'
import { Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useT } from '../../i18n'
import {
  addPair, BARS, COLLAR_KG, fits, loadedTotal, Loadout, perSide, PLATES, platesFor,
} from '../../lib/plates'
import { Barbell } from './Barbell'

/** Kilos as people write them: 25, 2.5 (2,5 in Greek) */
function useKg() {
  const { num } = useT()
  return (kg: number) => (Number.isInteger(kg) ? String(kg) : num(kg))
}

/**
 * The bar's setup: men's 20 kg or women's 15 kg, and collars on or off.
 * Used by the mock meet's setup and by the load-bar sheet.
 */
export function BarOptions({ loadout, onChange }: { loadout: Loadout; onChange: (next: Loadout) => void }) {
  const { t } = useT()
  return (
    <View className="flex-row items-center gap-2">
      <View className="h-9 flex-1 flex-row rounded-[9px] bg-dark-700 p-0.5" accessibilityRole="radiogroup">
        {BARS.map((bar) => {
          const on = loadout.bar === bar
          return (
            <Pressable
              key={bar}
              onPress={() => onChange({ ...loadout, bar })}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              className={`flex-1 items-center justify-center rounded-[7px] ${on ? 'bg-dark-500' : ''}`}
            >
              <Text className={`text-sm ${on ? 'font-semibold text-dark-100' : 'text-dark-300'}`}>{t('bar.bar', { kg: bar })}</Text>
            </Pressable>
          )
        })}
      </View>
      <Pressable
        onPress={() => onChange({ ...loadout, collars: !loadout.collars })}
        accessibilityRole="switch"
        accessibilityState={{ checked: loadout.collars }}
        className={`h-9 justify-center rounded-[9px] border px-3 ${loadout.collars ? 'border-brand-teal bg-brand-teal/10' : 'border-dark-500'}`}
      >
        <Text className={`text-sm font-semibold ${loadout.collars ? 'text-brand-teal' : 'text-dark-300'}`}>{t('bar.collars')}</Text>
      </Pressable>
    </View>
  )
}

/**
 * Load the bar plate by plate, as on the platform, and use what's on it as
 * the attempt's weight. A native sheet (pageSheet on iOS) over the meet, so it
 * can hand the weight straight back through `onUse`.
 *
 * It opens loaded with `weight` (the fewest, biggest plates, like a meet's
 * loading chart). The bar and collars are the meet's setting (`loadout`), so a
 * change here sticks for the next attempts too.
 */
export function LoadBarSheet({
  visible, weight, minimum, max, liftLabel, loadout, onLoadout, onUse, onClose,
}: {
  visible: boolean
  /** The attempt's weight when the sheet opens */
  weight: number
  /** The lightest this attempt may be (meet rules) */
  minimum: number
  /** The athlete's max for the lift, for the "% of max" line */
  max: number | null
  liftLabel: string
  loadout: Loadout
  onLoadout: (next: Loadout) => void
  onUse: (kg: number) => void
  onClose: () => void
}) {
  const { t } = useT()
  const kg = useKg()
  const insets = useSafeAreaInsets()
  const [side, setSide] = useState<number[]>(() => platesFor(weight, loadout))
  const [full, setFull] = useState(false)

  // Each time it opens, start from the attempt's weight. Adjusting state
  // while rendering (React's pattern for state that follows a prop) instead
  // of an effect, so the first frame is already right.
  const [wasVisible, setWasVisible] = useState(visible)
  if (visible !== wasVisible) {
    setWasVisible(visible)
    if (visible) {
      setSide(platesFor(weight, loadout))
      setFull(false)
    }
  }

  const total = loadedTotal(side, loadout)
  const tooLight = total < minimum
  const edit = (next: number[]) => {
    setSide(next)
    setFull(false)
  }
  const add = (plateKg: number) => {
    if (!fits(side, plateKg, loadout.collars)) {
      setFull(true)
      return
    }
    edit(addPair(side, plateKg))
  }

  const note = full
    ? t('bar.full')
    : tooLight
      ? t('bar.minimum', { kg: minimum })
      : loadout.collars
        ? t('bar.breakdownCollars', { bar: loadout.bar, collars: kg(2 * COLLAR_KG), side: kg(perSide(side)) })
        : t('bar.breakdown', { bar: loadout.bar, side: kg(perSide(side)) })

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View className="flex-1 bg-dark-900">
        <View className="h-14 flex-row items-center justify-between px-4">
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" className="w-20">
            <Text className="text-[17px] text-brand-teal">{t('common.cancel')}</Text>
          </Pressable>
          <Text className="text-[17px] font-semibold text-dark-100">{t('bar.title')}</Text>
          <Pressable onPress={() => edit([])} hitSlop={8} accessibilityRole="button" className="w-20 items-end">
            <Text className="text-[17px] text-brand-teal">{t('bar.clear')}</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerClassName="px-4 pb-4">
          <View className="items-center pt-1">
            <Text className="text-[13px] tracking-[0.6px] text-dark-300">{t('bar.onTheBar')}</Text>
            <Text className="mt-0.5 text-dark-100" style={{ fontVariant: ['tabular-nums'] }}>
              <Text className="text-[56px] font-bold">{kg(total)}</Text>
              <Text className="text-xl text-dark-300"> kg</Text>
            </Text>
            {max ? (
              <Text className="mt-1 text-[15px] text-dark-300">
                <Text className="font-semibold text-brand-teal">{Math.round((total / max) * 100)}%</Text>
                {' '}{t('bar.ofMax', { lift: liftLabel, kg: kg(max) })}
              </Text>
            ) : null}
          </View>

          <View
            className="mt-4 rounded-card bg-dark-800 pb-3 pt-2"
            accessible
            accessibilityLabel={t('bar.a11y', { kg: kg(total), side: side.length ? side.map(kg).join(', ') : '—' })}
          >
            <Barbell
              side={side}
              collars={loadout.collars}
              height={176}
              onPressPair={(i) => edit(side.filter((_, j) => j !== i))}
              onPressCollars={() => onLoadout({ ...loadout, collars: false })}
            />
            {side.length === 0 && (
              <Text className="absolute bottom-10 left-0 right-0 text-center text-[13px] text-dark-300">{t('bar.empty')}</Text>
            )}
            <Text className={`px-3 text-center text-[13px] ${full || tooLight ? 'text-brand-orange' : 'text-dark-300'}`}>{note}</Text>
          </View>

          <View className="mt-3">
            <BarOptions loadout={loadout} onChange={(next) => { onLoadout(next); setFull(false) }} />
          </View>

          <View className="mb-2 mt-5 flex-row items-baseline justify-between">
            <Text className="text-[17px] font-semibold text-dark-100">
              {t('bar.plates')} <Text className="text-[13px] font-normal text-dark-300">· {t('bar.platesHint')}</Text>
            </Text>
            <Pressable onPress={() => edit(side.slice(0, -1))} disabled={!side.length} hitSlop={8} accessibilityRole="button">
              <Text className={`text-[15px] text-brand-teal ${side.length ? '' : 'opacity-40'}`}>{t('bar.removeLast')}</Text>
            </Pressable>
          </View>

          <View className="flex-row flex-wrap" style={{ marginHorizontal: -4 }}>
            {PLATES.map((p) => {
              const count = side.filter((x) => x === p.kg).length
              const room = fits(side, p.kg, loadout.collars)
              const disc = p.kg >= 10 ? 38 : p.kg >= 5 ? 30 : 24
              return (
                <View key={p.kg} style={{ width: '20%', padding: 4 }}>
                  <Pressable
                    onPress={() => add(p.kg)}
                    accessibilityRole="button"
                    accessibilityLabel={t('bar.addPair', { kg: kg(p.kg) }) + (count ? `, ${t('bar.perSide', { n: count })}` : '')}
                    className={`h-[72px] items-center justify-center gap-1 rounded-xl border bg-dark-800 active:opacity-60 ${count ? 'border-brand-teal' : 'border-dark-600'} ${room ? '' : 'opacity-40'}`}
                  >
                    <View
                      style={{ width: disc, height: disc, borderRadius: disc / 2, backgroundColor: p.color, borderWidth: 3, borderColor: 'rgba(0,0,0,0.22)' }}
                    />
                    <Text className="text-sm font-semibold text-dark-100">{kg(p.kg)}</Text>
                    {count > 0 && (
                      <View className="absolute right-1 top-1 h-[18px] min-w-[22px] items-center justify-center rounded-full bg-brand-teal px-1">
                        <Text className="text-[11px] font-bold text-black">×{count}</Text>
                      </View>
                    )}
                  </Pressable>
                </View>
              )
            })}
          </View>
          <Text className="mt-2.5 text-center text-xs text-dark-300">{t('bar.hint')}</Text>
        </ScrollView>

        <View className="px-4 pt-3" style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
          <Pressable
            onPress={() => onUse(total)}
            disabled={tooLight}
            accessibilityRole="button"
            className={`h-[52px] items-center justify-center rounded-btn bg-brand-teal active:opacity-80 ${tooLight ? 'opacity-40' : ''}`}
          >
            <Text className="text-[17px] font-bold text-black">{t('bar.use', { kg: kg(total) })}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}
