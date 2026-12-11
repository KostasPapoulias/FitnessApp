import { Image } from 'expo-image'

/** The coach's face, wherever the chat shows one. Decorative: hidden from screen readers. */
export function CoachAvatar({ size = 36 }: { size?: number }) {
  return (
    <Image
      source={require('../../../assets/images/coach-avatar.png')}
      accessible={false}
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className="border border-brand-teal/40"
    />
  )
}
