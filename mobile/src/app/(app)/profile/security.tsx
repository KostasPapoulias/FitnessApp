import { useState } from 'react'
import { Alert, Text, TextInput, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { Button } from '../../../components/Button'
import { FieldLabel } from '../../../components/profile/bits'
import { useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { securityService } from '../../../services/security.service'
import { useAuthStore } from '../../../store/useAuthStore'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * Password and sessions, ported from frontend/src/pages/SecuritySettings.tsx.
 *
 * Both actions revoke every token on the account, this phone's included, so
 * each ends by signing out here; the root layout then shows the login screen.
 * A wrong current password answers 401, which api.ts treats as "wrong
 * credential", not "signed out" (it's in CREDENTIAL_ENDPOINTS).
 *
 * Not ported: the web's PIN lock. On a phone the natural version is Face ID /
 * fingerprint (expo-local-authentication is installed), which is its own piece
 * of work: a lock gate at launch, not a settings row.
 */
export default function Security() {
  const { t } = useT()
  const colors = useThemeColors()
  const logout = useAuthStore((s) => s.logout)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const changePassword = async () => {
    setBusy(true)
    setError('')
    try {
      await securityService.changePassword(current, next)
      Alert.alert(t('security.changedTitle'), t('security.changedBody'), [{ text: 'OK', onPress: () => void logout() }])
    } catch (err) {
      // The server's reason: too short, too common, or the current one is wrong
      setError(apiErrorMessage(err, t('security.changeFailed'), t('common.offline')))
      setBusy(false)
    }
  }

  const signOutEverywhere = () =>
    Alert.alert(t('security.everywhereTitle'), t('security.everywhereBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('security.everywhereConfirm'),
        style: 'destructive',
        onPress: async () => {
          try {
            await securityService.signOutEverywhere()
            await logout()
          } catch (err) {
            Alert.alert(t('security.everywhere'), apiErrorMessage(err, t('security.everywhereFailed'), t('common.offline')))
          }
        },
      },
    ])

  const input = 'rounded-btn border border-dark-600 bg-dark-700 px-4 py-3 text-base text-dark-100'

  return (
    <KeyboardAwareScrollView className="flex-1 bg-dark-900" contentContainerClassName="px-4 pb-16 pt-3" keyboardShouldPersistTaps="handled">
      <Text className="mb-2 px-1 text-xs uppercase tracking-wider text-dark-300">{t('security.passwordTitle')}</Text>
      <View className="gap-4 rounded-card border border-dark-600 bg-dark-800 p-4">
        <View>
          <FieldLabel>{t('security.current')}</FieldLabel>
          <TextInput
            value={current}
            onChangeText={setCurrent}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            placeholderTextColor={colors.neutral[500]}
            className={input}
          />
        </View>
        <View>
          <FieldLabel>{t('security.new')}</FieldLabel>
          <TextInput
            value={next}
            onChangeText={setNext}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            placeholderTextColor={colors.neutral[500]}
            className={input}
          />
          <Text className="mt-1.5 text-xs text-dark-400">{t('security.newHint')}</Text>
        </View>
        {error ? <Text className="text-sm text-brand-red">{error}</Text> : null}
        <Button
          label={busy ? t('common.saving') : t('security.change')}
          onPress={changePassword}
          disabled={busy || current === '' || next.length < 10}
        />
      </View>

      <Text className="mb-2 mt-8 px-1 text-xs uppercase tracking-wider text-dark-300">{t('security.sessionsTitle')}</Text>
      <View className="rounded-card border border-dark-600 bg-dark-800 p-4">
        <Text className="text-sm leading-relaxed text-dark-300">{t('security.everywhereSub')}</Text>
        <View className="mt-4">
          <Button label={t('security.everywhere')} variant="secondary" onPress={signOutEverywhere} />
        </View>
      </View>
    </KeyboardAwareScrollView>
  )
}
