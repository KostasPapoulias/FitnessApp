import { memo, useEffect } from 'react'
import { Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated'
import { Message } from '../../types'
import { CoachAvatar } from './CoachAvatar'

/**
 * The coach writes light Markdown. Only **bold** and `code` are rendered, as
 * nested <Text> (never markup: a model reply is untrusted text). Single-star
 * italics are left alone, because the model also writes "* item" bullets.
 * An unmatched delimiter stays as the character the model typed.
 */
const INLINE_MARKDOWN = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g

const renderInline = (text: string) =>
  text.split(INLINE_MARKDOWN).map((part, i) => {
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return <Text key={i} className="font-bold text-dark-100">{part.slice(2, -2)}</Text>
    }
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
      return <Text key={i} className="bg-dark-700 text-[13px]" style={{ fontFamily: 'Menlo' }}>{part.slice(1, -1)}</Text>
    }
    return part
  })

/**
 * One message. Yours: teal, on the right. The coach's: a card with its
 * avatar, on the left. Text is selectable, so a plan can be copied out.
 * memo: the list re-renders on every keystroke in the input otherwise.
 */
export const MessageBubble = memo(function MessageBubble({ message, intl }: { message: Message; intl: string }) {
  const time = new Date(message.dateTime).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' })

  if (message.sender === 'user') {
    return (
      <View className="items-end">
        <View className="max-w-[80%] rounded-2xl rounded-tr-none bg-brand-teal px-4 py-3">
          <Text selectable className="text-[15px] leading-relaxed text-dark-900">{message.messageText}</Text>
        </View>
        <Text className="mt-1 text-[11px] text-dark-500">{time}</Text>
      </View>
    )
  }

  return (
    <View className="flex-row gap-2.5">
      <View className="mt-1"><CoachAvatar size={30} /></View>
      <View className="max-w-[85%] shrink">
        <View className="rounded-2xl rounded-tl-none border border-dark-600 bg-dark-800 px-4 py-3">
          <Text selectable className="text-[15px] leading-relaxed text-dark-100">{renderInline(message.messageText)}</Text>
        </View>
        <Text className="mt-1 text-[11px] text-dark-500">{time}</Text>
      </View>
    </View>
  )
})

/** Three dots bouncing in turn while the coach answers (on the UI thread, Reanimated) */
export function TypingBubble() {
  return (
    <View className="flex-row gap-2.5" accessibilityLabel="…">
      <CoachAvatar size={30} />
      <View className="flex-row items-center gap-1 rounded-2xl rounded-tl-none border border-dark-600 bg-dark-800 px-4 py-4">
        {[0, 150, 300].map((delay) => <Dot key={delay} delay={delay} />)}
      </View>
    </View>
  )
}

function Dot({ delay }: { delay: number }) {
  const y = useSharedValue(0)
  useEffect(() => {
    y.set(withDelay(delay, withRepeat(withSequence(withTiming(-4, { duration: 250 }), withTiming(0, { duration: 250 }), withTiming(0, { duration: 300 })), -1)))
  }, [delay, y])
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))
  return <Animated.View style={style} className="h-2 w-2 rounded-full bg-dark-400" />
}
