import { Text, View } from 'react-native'
import { useT } from '../i18n'
import { Screen } from './Screen'

/** Placeholder for tabs whose screens haven't been ported yet. */
export function ComingSoon({ title }: { title: string }) {
  const { t } = useT()
  return (
    <Screen scroll>
      <Text className="text-3xl font-bold text-white">{title}</Text>
      <View className="flex-1 items-center justify-center">
        <Text className="text-dark-300">{t('common.comingSoon')}</Text>
      </View>
    </Screen>
  )
}
