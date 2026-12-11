import { Pressable, Text, View } from 'react-native'
import { useT } from '../../i18n'
import { FOCUS_BLURB, FOCUS_LABEL, FOCUS_MODALITY, TRAINING_FOCUSES, TrainingFocus } from '../../lib/trainingFocus'
import { ModalityIcon } from '../icons'

/**
 * The training focus as a list of choices, each with its icon and a line of
 * description. Shared by onboarding and the Profile sheet, so both offer the
 * same thing. A radio group: one is selected at a time.
 */
export function FocusChoices({ value, onChange, disabled = false }: {
  value: TrainingFocus | null
  onChange: (focus: TrainingFocus) => void
  disabled?: boolean
}) {
  const { t } = useT()
  return (
    <View className="gap-2" accessibilityRole="radiogroup">
      {TRAINING_FOCUSES.map((f) => {
        const on = value === f
        return (
          <Pressable
            key={f}
            onPress={() => onChange(f)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled }}
            className={`flex-row items-center gap-3 rounded-btn border px-4 py-3.5 active:opacity-80 ${on ? 'border-brand-teal bg-brand-teal/10' : 'border-dark-600 bg-dark-800'}`}
          >
            <View className="h-9 w-9 items-center justify-center rounded-[10px] bg-brand-teal/10">
              {/* "mixed" has no modality of its own; the strength icon stands in */}
              <ModalityIcon modality={FOCUS_MODALITY[f]} className="h-5 w-5 text-brand-teal" />
            </View>
            <View className="flex-1">
              <Text className={`font-semibold ${on ? 'text-brand-teal' : 'text-dark-100'}`}>{t(FOCUS_LABEL[f])}</Text>
              <Text className="mt-0.5 text-sm text-dark-300">{t(FOCUS_BLURB[f])}</Text>
            </View>
          </Pressable>
        )
      })}
    </View>
  )
}
