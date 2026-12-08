import * as Haptics from 'expo-haptics'
import * as Notifications from 'expo-notifications'
import { t } from '../i18n'

/**
 * The phone side of the rest timer: haptics, plus a local notification for
 * when the app is in the background.
 *
 * Why a notification: iOS pauses JavaScript soon after the app leaves the
 * screen, so an in-app timer can't buzz a phone that's in your pocket. A
 * notification scheduled for the moment rest ends is delivered by iOS itself.
 * While the app is open the in-app timer handles it, and the handler below
 * keeps the notification from also popping up over the screen.
 *
 * Everything is best-effort: a refused permission or a haptics error must
 * never stop a workout.
 */

/** One id for the rest notification, so a new rest replaces the old one */
const REST_ID = 'somatrack-rest'

// While the app is in the foreground, the timer on screen is the alert
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
})

let permissionAsked = false

/**
 * Schedule / cancel calls are async. Run them one after another, in the order
 * they were made: otherwise a Pause right after a rest starts could cancel
 * BEFORE the start's schedule lands, leaving a notification armed while paused.
 */
let queue: Promise<void> = Promise.resolve()
const inOrder = (work: () => Promise<void>): Promise<void> => {
  queue = queue.then(work).catch(() => {}) // best-effort: one failure never blocks the next
  return queue
}

/**
 * Ask for notification permission once, when a workout starts: that's the
 * moment the reason is obvious. iOS shows the system prompt only the first
 * time; later calls just return the saved answer.
 */
export async function prepareRestAlerts(): Promise<void> {
  if (permissionAsked) return
  permissionAsked = true
  try {
    const current = await Notifications.getPermissionsAsync()
    if (!current.granted && current.canAskAgain) await Notifications.requestPermissionsAsync()
  } catch {
    // no notifications: the in-app timer still works
  }
}

/** Schedule "rest over" for `endsAt` (epoch ms), replacing any earlier one. */
export function scheduleRestAlert(endsAt: number, nextLabel: string | null): Promise<void> {
  return inOrder(async () => {
    await Notifications.cancelScheduledNotificationAsync(REST_ID)
    // iOS refuses triggers in the past; a rest that short isn't worth a notification
    if (endsAt - Date.now() < 2000) return
    await Notifications.scheduleNotificationAsync({
      identifier: REST_ID,
      content: {
        title: t('rest.notifTitle'),
        body: nextLabel ? t('rest.notifBodyNext', { next: nextLabel }) : t('rest.notifBody'),
        sound: true,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt },
    })
  })
}

/** Rest skipped, paused or finished in the app: the notification is no longer needed. */
export function cancelRestAlert(): Promise<void> {
  return inOrder(() => Notifications.cancelScheduledNotificationAsync(REST_ID))
}

// ── haptics ──
// The same three moments as the web's lib/haptics.ts

export const hapticSetLogged = () =>
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})

export const hapticCountdownTick = () =>
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})

export const hapticRestComplete = () =>
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
