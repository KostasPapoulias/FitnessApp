import { useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { useT } from '../i18n'
import { profileService } from '../services/profile.service'
import { useAuthStore } from '../store/useAuthStore'
import { useThemeColors } from '../theme/useThemeColors'

const SEXES = ['male', 'female', 'other', 'prefer_not_to_say'] as const

/**
 * The account's sex, saved on tap. It picks the body drawn on Home
 * (female → female figure, anything else → the default).
 *
 * After saving, fetchMe() reloads the user, and every screen that reads
 * `user.profile.gender` from the auth store (Home's map) updates by itself.
 */
export function SexPicker() {
  const { t } = useT()
  const current = useAuthStore((s) => s.user?.profile?.gender ?? null)
  const fetchMe = useAuthStore((s) => s.fetchMe)
  const { teal } = useThemeColors()
  const [saving, setSaving] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  const pick = async (sex: string) => {
    if (sex === current || saving) return
    setSaving(sex)
    setFailed(false)
    try {
      await profileService.updateProfile({ gender: sex })
      await fetchMe()
    } catch {
      setFailed(true)
    } finally {
      setSaving(null)
    }
  }

  return (
    <View>
      {/* flex-wrap: four chips wrap onto two lines on narrow phones */}
      <View className="flex-row flex-wrap gap-2">
        {SEXES.map((sex) => {
          const selected = current === sex
          return (
            <Pressable
              key={sex}
              onPress={() => void pick(sex)}
              className={`min-w-[72px] items-center rounded-full px-3 py-1.5 active:opacity-70 ${
                selected ? 'bg-brand-teal' : 'border border-dark-600 bg-dark-700'
              }`}
            >
              {saving === sex ? (
                <ActivityIndicator size="small" color={teal} className="h-4" />
              ) : (
                <Text className={`text-xs font-semibold ${selected ? 'text-black' : 'text-dark-300'}`}>
                  {t(`sex.${sex}`)}
                </Text>
              )}
            </Pressable>
          )
        })}
      </View>
      {failed && <Text className="mt-2 text-xs text-brand-red">{t('common.saveError')}</Text>}
    </View>
  )
}
