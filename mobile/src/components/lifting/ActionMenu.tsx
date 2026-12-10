import { ReactElement, useState } from 'react'
import { ActionSheetIOS, Modal, Platform, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useT } from '../../i18n'

export interface MenuAction {
  label: string
  onPress: () => void
  destructive?: boolean
}

/**
 * A list of actions for "⋯" buttons. iOS shows its native action sheet.
 * Android's Alert holds only three buttons, so there it's a small bottom
 * sheet drawn here.
 *
 * Usage: const [menu, openMenu] = useActionMenu()
 *        openMenu('Snatch', [{ label: 'Remove', onPress, destructive: true }])
 *        …and render {menu} once in the screen.
 */
export function useActionMenu(): [ReactElement | null, (title: string, actions: MenuAction[]) => void] {
  const { t } = useT()
  const insets = useSafeAreaInsets()
  const [open, setOpen] = useState<{ title: string; actions: MenuAction[] } | null>(null)

  const show = (title: string, actions: MenuAction[]) => {
    if (Platform.OS === 'ios') {
      const destructive = actions.findIndex((a) => a.destructive)
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title,
          options: [...actions.map((a) => a.label), t('common.cancel')],
          cancelButtonIndex: actions.length,
          destructiveButtonIndex: destructive >= 0 ? destructive : undefined,
        },
        (i) => actions[i]?.onPress(),
      )
      return
    }
    setOpen({ title, actions })
  }

  const element = open ? (
    <Modal transparent animationType="fade" visible onRequestClose={() => setOpen(null)}>
      <Pressable className="flex-1 justify-end bg-black/50" onPress={() => setOpen(null)}>
        <View className="rounded-t-2xl bg-dark-800 px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
          <Text className="py-2 text-center text-[13px] text-dark-300">{open.title}</Text>
          {open.actions.map((a) => (
            <Pressable
              key={a.label}
              onPress={() => {
                setOpen(null)
                a.onPress()
              }}
              className="border-t border-dark-600 py-3.5 active:opacity-60"
            >
              <Text className={`text-center text-[17px] ${a.destructive ? 'text-brand-red' : 'text-brand-teal'}`}>{a.label}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setOpen(null)} className="mt-2 rounded-btn bg-dark-700 py-3.5 active:opacity-60">
            <Text className="text-center text-[17px] font-semibold text-dark-100">{t('common.cancel')}</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  ) : null

  return [element, show]
}
