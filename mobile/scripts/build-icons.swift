// Builds the app icons from assets/brand/logo-mark.png (the web's logo).
// Run from mobile/:  swift scripts/build-icons.swift
// Swift ships with Xcode, so this needs no image tools installed.
//
//   assets/images/icon.png                     1024²  iOS icon: logo on #111111, opaque (iOS rounds the corners itself)
//   assets/images/android-icon-foreground.png   512²  Android adaptive icon: logo on transparent; the
//                                                      background colour is set in app.json. The logo stays
//                                                      inside the centre safe zone, since launchers crop to circles etc.
//   assets/images/android-icon-monochrome.png   432²  Android themed icon (and the notification icon): a
//                                                      white silhouette, which Android tints itself
import AppKit

let source = NSImage(contentsOfFile: "assets/brand/logo-mark.png")!
var sourceRect = CGRect(origin: .zero, size: source.size)
let logo = source.cgImage(forProposedRect: &sourceRect, context: nil, hints: nil)!

func render(size: Int, background: CGColor?, logoWidth: Double, silhouette: Bool, to path: String) {
    let ctx = CGContext(
        data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(),
        // The iOS icon must not have an alpha channel
        bitmapInfo: (background != nil ? CGImageAlphaInfo.noneSkipLast : CGImageAlphaInfo.premultipliedLast).rawValue
    )!
    ctx.interpolationQuality = .high
    let full = CGRect(x: 0, y: 0, width: size, height: size)
    if let background {
        ctx.setFillColor(background)
        ctx.fill(full)
    }
    let height = logoWidth * Double(logo.height) / Double(logo.width)
    let rect = CGRect(x: (Double(size) - logoWidth) / 2, y: (Double(size) - height) / 2, width: logoWidth, height: height)
    ctx.draw(logo, in: rect)
    if silhouette {
        // Keep the logo's shape, paint it white
        ctx.setBlendMode(.sourceIn)
        ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
        ctx.fill(full)
    }
    let rep = NSBitmapImageRep(cgImage: ctx.makeImage()!)
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
    print("wrote \(path)")
}

let page = CGColor(red: 0x11 / 255.0, green: 0x11 / 255.0, blue: 0x11 / 255.0, alpha: 1)
render(size: 1024, background: page, logoWidth: 600, silhouette: false, to: "assets/images/icon.png")
render(size: 512, background: nil, logoWidth: 230, silhouette: false, to: "assets/images/android-icon-foreground.png")
render(size: 432, background: nil, logoWidth: 194, silhouette: true, to: "assets/images/android-icon-monochrome.png")
