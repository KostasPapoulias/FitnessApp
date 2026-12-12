import { router, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { Button } from '../../../components/Button'
import { ChevronRightIcon } from '../../../components/icons'
import { startBoardScan } from '../../../components/wod/boardScan'
import { FormatTag, movementLine, specLine } from '../../../components/wod/bits'
import { useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { boardPhotoBase64 } from '../../../lib/boardPhoto'
import { type ScannedWod, wodService } from '../../../services/wod.service'
import { useWodStore } from '../../../store/useWodStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * A board photo being read. Comes from startBoardScan (components/wod/boardScan.ts)
 * with the photo's file uri and size in the URL.
 *
 *   reading   shrink it, POST /wods/scan (a vision model on the server, ~5 s)
 *   one WOD   straight to the builder (replace, so Back goes to the hub)
 *   several   pick one ("Part A", "Part B"…)
 *   nothing   the server's reason, and Try another photo
 *
 * The builder is where it gets checked: nothing is saved until the athlete
 * saves it, starts it or logs it.
 */
export default function WodScan() {
  const { t } = useT()
  const colors = useThemeColors()
  const params = useLocalSearchParams<{ uri: string; width?: string; height?: string }>()
  const [wods, setWods] = useState<ScannedWod[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Runs once per screen: "Try another photo" replaces the screen, so a new
    // photo starts with fresh state. Leaving while it reads: the answer is ignored
    let current = true
    ;(async () => {
      try {
        const image = await boardPhotoBase64({
          uri: params.uri,
          width: Number(params.width) || 0,
          height: Number(params.height) || 0,
        })
        const found = await wodService.scanBoard(image)
        if (!current) return
        if (found.length === 1) openWod(found[0])
        else setWods(found)
      } catch (err) {
        if (current) setError(apiErrorMessage(err, t('wod.scanFailed'), t('common.offline')))
      }
    })()
    return () => {
      current = false
    }
    // Only a new photo starts a new read
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.uri])

  const reading = !wods && !error

  return (
    <ScrollView className="flex-1 bg-dark-900" contentContainerClassName="px-5 pb-10 pt-4">
      <View className="overflow-hidden rounded-card border border-dark-600 bg-dark-800">
        <Image source={{ uri: params.uri }} style={{ width: '100%', aspectRatio: 4 / 3 }} contentFit="contain" />
        {reading && (
          <View className="absolute inset-0 items-center justify-center gap-3 bg-dark-900/60">
            <ActivityIndicator color={colors.teal} size="large" />
            <Text className="text-sm font-semibold text-dark-100">{t('wod.scanReading')}</Text>
          </View>
        )}
      </View>

      {error && (
        <View className="mt-5 gap-4">
          <Text className="text-center text-sm leading-relaxed text-dark-200">{error}</Text>
          <Button label={t('wod.scanAgain')} onPress={() => startBoardScan(t, { replace: true })} />
        </View>
      )}

      {wods && (
        <View className="mt-5 gap-2.5">
          <Text className="mb-1 text-sm font-semibold text-dark-200">{t('wod.scanPick', { n: wods.length })}</Text>
          {wods.map((w, i) => (
            <Pressable
              key={i}
              onPress={() => openWod(w)}
              accessibilityRole="button"
              className="flex-row items-center gap-3 rounded-card border border-dark-600 bg-dark-800 px-4 py-3.5 active:opacity-70"
            >
              <View className="flex-1 gap-1">
                <View className="flex-row items-center gap-2">
                  <FormatTag format={w.spec.format} />
                  <Text className="flex-1 text-base font-bold text-dark-100" numberOfLines={1}>
                    {w.name ?? specLine(w.spec, t)}
                  </Text>
                </View>
                {w.name && <Text className="text-xs text-dark-300">{specLine(w.spec, t)}</Text>}
                <Text className="text-xs leading-relaxed text-dark-200" numberOfLines={4}>
                  {w.spec.movements.map((m) => movementLine(m, w.spec, t)).join('\n')}
                </Text>
              </View>
              <ChevronRightIcon className="h-4 w-4 text-dark-400" />
            </Pressable>
          ))}
          <Button variant="secondary" label={t('wod.scanAgain')} onPress={() => startBoardScan(t, { replace: true })} />
        </View>
      )}
    </ScrollView>
  )
}

/** Into the builder to be checked; this screen is replaced, so Back is the hub */
function openWod(w: ScannedWod) {
  useWodStore.getState().open({ name: w.name ?? '', spec: w.spec, source: 'photo' })
  router.replace('/workout/wod-build')
}
