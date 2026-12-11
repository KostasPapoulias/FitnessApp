import { router } from 'expo-router'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { FocusChoices } from '../../../components/profile/FocusChoices'
import { useT } from '../../../i18n'
import { apiErrorMessage } from '../../../lib/apiError'
import { TrainingFocus, useTrainingFocus } from '../../../lib/trainingFocus'
import { useProfileStore } from '../../../store/useProfileStore'

/**
 * Change your training focus (a sheet from Profile). A tap saves and closes:
 * one choice, nothing else to confirm. saveProfile refreshes the signed-in
 * user, so the Plan tab, Home and the coach follow at once.
 */
export default function FocusSheet() {
  const { t } = useT()
  const current = useTrainingFocus()
  const [picked, setPicked] = useState<TrainingFocus>(current)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const choose = async (focus: TrainingFocus) => {
    setPicked(focus)
    if (focus === current) return router.back()
    setSaving(true)
    setError('')
    try {
      await useProfileStore.getState().saveProfile({ trainingFocus: focus })
      router.back()
    } catch (err) {
      setError(apiErrorMessage(err, t('common.saveError'), t('common.offline')))
      setPicked(current)
      setSaving(false)
    }
  }

  return (
    <View className="px-5 pb-8 pt-6">
      <Text className="text-lg font-bold text-dark-100">{t('onboarding.focusTitle')}</Text>
      <Text className="mb-4 mt-1 text-sm leading-relaxed text-dark-300">{t('focus.sheetBody')}</Text>
      <FocusChoices value={picked} onChange={choose} disabled={saving} />
      {error ? <Text className="mt-3 text-xs text-brand-red">{error}</Text> : null}
    </View>
  )
}
