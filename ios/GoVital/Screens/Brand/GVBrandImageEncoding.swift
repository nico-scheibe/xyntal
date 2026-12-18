import UIKit

/// Logo und Titelbild einer neuen Community: zuschneiden, verkleinern und als JPEG-data-URL so komprimieren,
/// dass die data-URL (Base64 samt Präfix) unter der Grenze des Servers bleibt.
enum GVBrandImageEncoding {
    /// Logo: quadratisch, höchstens 200 KB als data-URL.
    static let logoLimit = 200_000
    /// Titelbild: 3:1, höchstens 600 KB als data-URL.
    static let bannerLimit = 600_000

    private static let prefix = "data:image/jpeg;base64,"

    static func logo(from image: UIImage) -> (preview: UIImage, dataURL: String)? {
        encode(image, aspect: 1, sides: [512, 384, 256, 192], limit: logoLimit)
    }

    static func banner(from image: UIImage) -> (preview: UIImage, dataURL: String)? {
        encode(image, aspect: 3, sides: [1500, 1200, 900, 600], limit: bannerLimit)
    }

    /// Schneidet mittig auf das Seitenverhältnis (Breite/Höhe) zu und probiert absteigend Größe und Qualität.
    private static func encode(_ image: UIImage, aspect: CGFloat, sides: [CGFloat], limit: Int) -> (preview: UIImage, dataURL: String)? {
        let size = image.size
        guard size.width > 0, size.height > 0 else { return nil }
        // Rohbytes, die nach Base64 (4/3) samt Präfix noch passen.
        let maxBytes = (limit - prefix.utf8.count) / 4 * 3
        let crop: CGSize
        if size.width / size.height > aspect {
            crop = CGSize(width: size.height * aspect, height: size.height)
        } else {
            crop = CGSize(width: size.width, height: size.width / aspect)
        }
        for side in sides {
            let scale = min(1, side / crop.width)
            let target = CGSize(width: max(1, (crop.width * scale).rounded()), height: max(1, (crop.height * scale).rounded()))
            let format = UIGraphicsImageRendererFormat.default()
            format.scale = 1
            format.opaque = true
            let rendered = UIGraphicsImageRenderer(size: target, format: format).image { _ in
                let drawScale = target.width / crop.width
                let drawSize = CGSize(width: size.width * drawScale, height: size.height * drawScale)
                let origin = CGPoint(x: (target.width - drawSize.width) / 2, y: (target.height - drawSize.height) / 2)
                image.draw(in: CGRect(origin: origin, size: drawSize))
            }
            for quality in [0.85, 0.72, 0.6, 0.48, 0.36] {
                if let data = rendered.jpegData(compressionQuality: quality), data.count <= maxBytes {
                    return (UIImage(data: data) ?? rendered, prefix + data.base64EncodedString())
                }
            }
        }
        return nil
    }
}
