import { router } from 'expo-router'
import { Alert, Linking } from 'react-native'
import type { MessageKey, Params } from '../../i18n'
import { pickBoardPhoto, type PhotoSource } from '../../lib/boardPhoto'
import { useWodStore } from '../../store/useWodStore'

type T = (key: MessageKey, params?: Params) => string

/**
 * "Photo of the board": camera or library → the wod-scan screen, which
 * reads it. Used by the hub, and by wod-scan's "Try another photo"
 * (`replace`, so Back still goes to the hub).
 *
 * The photo is passed as route params (a file uri and its size), not kept in
 * the store: it's only needed until it has been read.
 */
export function startBoardScan(t: T, { replace = false } = {}) {
  const pick = async (source: PhotoSource) => {
    const photo = await pickBoardPhoto(source)
    if (photo === 'denied') {
      Alert.alert(t('wod.cameraOffTitle'), t('wod.cameraOffBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('wod.scanChoose'), onPress: () => void pick('library') },
        { text: t('wod.openSettings'), onPress: () => void Linking.openSettings() },
      ])
      return
    }
    if (!photo) return
    const to = {
      pathname: '/workout/wod-scan' as const,
      params: { uri: photo.uri, width: String(photo.width), height: String(photo.height) },
    }
    if (replace) router.replace(to)
    else router.push(to)
  }

  const ask = () =>
    Alert.alert(t('wod.scanTitle'), t('wod.scanTips'), [
      { text: t('wod.scanTake'), onPress: () => void pick('camera') },
      { text: t('wod.scanChoose'), onPress: () => void pick('library') },
      { text: t('common.cancel'), style: 'cancel' },
    ])

  // The WOD read from it replaces the draft, and with it a clock that's running
  const live = useWodStore.getState().live
  if (live && !live.endedAt) {
    Alert.alert(t('wodCard.runningTitle'), t('wodCard.runningBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('wodCard.replace'), style: 'destructive', onPress: ask },
    ])
  } else ask()
}
