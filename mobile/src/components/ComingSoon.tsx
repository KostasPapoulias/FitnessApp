import { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { useT } from '../i18n'
import { Screen } from './Screen'

/** Placeholder for tabs whose screens haven't been ported yet. */
export function ComingSoon({ title, icon }: { title: string; icon?: ReactNode }) {
  const { t } = useT()
  return (
    <Screen scroll>
      <Text className="text-3xl font-bold text-dark-100">{title}</Text>
      <View className="mt-24 items-center gap-4">
        {icon}
        <Text className="text-dark-300">{t('common.comingSoon')}</Text>
      </View>
    </Screen>
  )
}
