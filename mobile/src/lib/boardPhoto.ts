import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

/**
 * Getting a photo of the WOD board off the phone, small enough to upload.
 *
 *   pickBoardPhoto('camera' | 'library')  → the photo (a local file), or null if cancelled
 *   boardPhotoBase64(photo)               → the same photo, at most 1600 px, as JPEG base64
 *
 * The camera needs the user's permission first (the text is in app.json and
 * locales/el.json). The library doesn't: iOS and Android show their own photo
 * picker, and the app only gets the one photo chosen.
 */

export type PhotoSource = 'camera' | 'library'

/** A picked photo: a file on the phone. Width / height are 0 when the system didn't say */
export interface BoardPhoto {
  uri: string
  width: number
  height: number
}

/** 'denied' when the camera permission was refused, so the screen can point to Settings */
export async function pickBoardPhoto(source: PhotoSource): Promise<BoardPhoto | null | 'denied'> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false }
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) return 'denied'
  }
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options)
  const asset = result.canceled ? undefined : result.assets[0]
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null
}

/** Long side the board is read at: marker text stays sharp, the upload stays ~300 KB */
const LONG_SIDE = 1600

/**
 * A 12 MP photo is ~4 MB; the model reads a 1600 px one just as well, and
 * it uploads in a second on mobile data.
 */
export async function boardPhotoBase64({ uri, width, height }: BoardPhoto): Promise<string> {
  const context = ImageManipulator.manipulate(uri)
  // Only ever shrink, along the long side, so a portrait photo isn't squeezed
  // (unknown size: assume a big landscape photo, the usual case)
  if (!width || !height || Math.max(width, height) > LONG_SIDE) {
    context.resize(!height || width >= height ? { width: LONG_SIDE } : { height: LONG_SIDE })
  }
  const image = await context.renderAsync()
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75, base64: true })
  if (!saved.base64) throw new Error('No image data')
  return saved.base64
}
