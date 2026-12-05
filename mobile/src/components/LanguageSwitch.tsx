import { Pressable, Text, View } from 'react-native'
import { LANGUAGE_NAMES, LOCALES, useT } from '../i18n'
import { useLocaleStore } from '../store/useLocaleStore'

/**
 * EN / ΕΛ pill. Signed out (`pending`), the choice is saved to whichever
 * account signs in next. Signed in, pass `pending={false}` and save it to the
 * account yourself (settingsService.updateSettings).
 */
export function LanguageSwitch({ pending = true }: { pending?: boolean }) {
  const { locale, t } = useT()
  const setLocale = useLocaleStore((s) => s.setLocale)

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('common.language')}
      className="flex-row rounded-full border border-dark-600 bg-dark-800 p-0.5"
    >
      {LOCALES.map((option) => {
        const selected = locale === option
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={LANGUAGE_NAMES[option].name}
            onPress={() => setLocale(option, { pending })}
            className={`rounded-full px-3 py-1 ${selected ? 'bg-brand-teal' : ''}`}
          >
            <Text className={`text-xs font-semibold ${selected ? 'text-black' : 'text-dark-300'}`}>
              {LANGUAGE_NAMES[option].short}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}
