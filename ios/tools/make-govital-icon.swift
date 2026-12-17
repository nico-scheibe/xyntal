// Erzeugt das GoVital-App-Icon (1024×1024 PNG, ohne Alpha-Kanal).
// Nicht Teil eines Targets. Aufruf aus ios/:
//   swift tools/make-govital-icon.swift GoVital/Assets.xcassets/AppIcon.appiconset/AppIcon.png
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let size = 1024
let output = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "AppIcon.png"

func rgb(_ hex: UInt32, _ alpha: CGFloat = 1) -> CGColor {
    CGColor(srgbRed: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: alpha)
}

let space = CGColorSpace(name: CGColorSpace.sRGB)!
// noneSkipLast: kein Alpha-Kanal im Ergebnis.
guard let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                          space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else {
    fatalError("Kein Grafikkontext")
}
let s = CGFloat(size)

// Grund: #060807
ctx.setFillColor(rgb(0x060807))
ctx.fill(CGRect(x: 0, y: 0, width: s, height: s))

// Weicher Mint-Schein hinter dem Zeichen.
let glow = CGGradient(colorsSpace: space, colors: [rgb(0x22C38E, 0.38), rgb(0x22C38E, 0.0)] as CFArray, locations: [0, 1])!
ctx.drawRadialGradient(glow, startCenter: CGPoint(x: s * 0.5, y: s * 0.48), startRadius: 0,
                       endCenter: CGPoint(x: s * 0.5, y: s * 0.48), endRadius: s * 0.52, options: [])

// Blatt: zwei Bögen zwischen Spitze oben rechts und Stiel unten links.
let tip = CGPoint(x: s * 0.76, y: s * 0.78)
let base = CGPoint(x: s * 0.26, y: s * 0.24)
let leaf = CGMutablePath()
leaf.move(to: base)
leaf.addCurve(to: tip, control1: CGPoint(x: s * 0.16, y: s * 0.66), control2: CGPoint(x: s * 0.42, y: s * 0.86))
leaf.addCurve(to: base, control1: CGPoint(x: s * 0.86, y: s * 0.46), control2: CGPoint(x: s * 0.58, y: s * 0.16))
leaf.closeSubpath()

let mint = CGGradient(colorsSpace: space, colors: [rgb(0x7CF7C0), rgb(0x22C38E)] as CFArray, locations: [0, 1])!
ctx.saveGState()
ctx.addPath(leaf)
ctx.clip()
ctx.drawLinearGradient(mint, start: tip, end: base, options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
ctx.restoreGState()

// Mittelader und Stiel in der Grundfarbe.
ctx.setStrokeColor(rgb(0x060807))
ctx.setLineCap(.round)
ctx.setLineWidth(s * 0.03)
let vein = CGMutablePath()
vein.move(to: CGPoint(x: s * 0.20, y: s * 0.18))
vein.addQuadCurve(to: CGPoint(x: s * 0.70, y: s * 0.72), control: CGPoint(x: s * 0.44, y: s * 0.40))
ctx.addPath(vein)
ctx.strokePath()

guard let image = ctx.makeImage(),
      let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: output) as CFURL, UTType.png.identifier as CFString, 1, nil) else {
    fatalError("Bild konnte nicht geschrieben werden")
}
CGImageDestinationAddImage(dest, image, nil)
guard CGImageDestinationFinalize(dest) else { fatalError("PNG fehlgeschlagen") }
print("Geschrieben: \(output)")
