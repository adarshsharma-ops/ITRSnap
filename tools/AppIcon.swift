// Usage: swift AppIcon.swift /path/to/AppIcon.icns
import AppKit
import Foundation

let files = FileManager.default
guard CommandLine.arguments.count == 2 else {fatalError("Specify an output .icns file")}
let output = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
let scratch = files.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".iconset")
try files.createDirectory(at: scratch, withIntermediateDirectories: true)
defer {try? files.removeItem(at: scratch)}
func color(_ rgb: Int, alpha: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat((rgb >> 16) & 255)/255, green: CGFloat((rgb >> 8) & 255)/255, blue: CGFloat(rgb & 255)/255, alpha: alpha)
}
func path(_ pts: [CGPoint]) -> NSBezierPath {
    let p = NSBezierPath()
    p.move(to:pts[0])
    for pt in pts.dropFirst(){p.line(to:pt)}
    p.close()
    return p
}
func disc(_ r: CGFloat) -> NSBezierPath {
    NSBezierPath(ovalIn: CGRect(x:512-r, y:512-r, width:2*r, height:2*r))
}
func shadow(_ size: CGFloat, dy: CGFloat, alpha: CGFloat, action: () -> Void){
    NSGraphicsContext.saveGraphicsState()
    let sh = NSShadow()
    sh.shadowOffset = NSSize(width:0,height:dy)
    sh.shadowBlurRadius = size
    sh.shadowColor = color(0x052521,alpha:alpha)
    sh.set()
    action()
    NSGraphicsContext.restoreGraphicsState()
}
func render(_ n: Int) -> Data {
    let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.saveGraphicsState()
    let g = NSGraphicsContext(bitmapImageRep:bitmap)!
    NSGraphicsContext.current = g
    let cg = g.cgContext
    let scale = CGFloat(n)/1024
    cg.scaleBy(x:scale,y:scale)
    cg.clear(CGRect(x:0,y:0,width:1024,height:1024))
    let box = NSBezierPath(roundedRect:NSRect(x:100,y:100,width:824,height:824),xRadius:186,yRadius:186)
    shadow(18*scale,dy:-12*scale,alpha:0.29) {
        color(0x07483E).setFill()
        box.fill()
    }
    NSGradient(colors:[color(0x0D8169),color(0x07584E),color(0x073637)])!.draw(in:box,angle:-65)
    color(0xCFEDD7,alpha:0.3).setStroke()
    box.lineWidth = 2
    box.stroke()
    // Enamel face with a thin brushed mint rim.
    let face = disc(310)
    shadow(22*scale,dy:-15*scale,alpha:0.48) {
        color(0x71BAA0).setFill()
        face.fill()
    }
    NSGradient(starting:color(0xEEFDE4),ending:color(0x89C4AA))!.draw(in:face,angle:-58)
    NSGradient(starting:color(0xFFFFF5),ending:color(0xF5F0D6))!.draw(in:disc(296),angle:-64)
    if n >= 64 {
        let inner = disc(277)
        color(0xBCCEBE).setStroke()
        inner.lineWidth = 2.5
        inner.stroke()
    }
    // The fine subdivisions vanish at small sizes to keep the needle legible.
    for i in 0..<32 {
        let main = i % 8 == 0
        if !main && (n < 48 || (n < 128 && i % 2 != 0)){continue}
        let angle = CGFloat(i) * .pi / 16
        let outer: CGFloat = 260
        let inner: CGFloat = main ? (n < 48 ? 206 : 214) : i % 4 == 0 ? 235 : 245
        let tick = NSBezierPath()
        tick.move(to: CGPoint(x:512+inner*cos(angle),y:512+inner*sin(angle)))
        tick.line(to: CGPoint(x:512+outer*cos(angle),y:512+outer*sin(angle)))
        tick.lineWidth = main ? (n < 48 ? 29 : 16) : i % 4 == 0 ? 9 : 5
        tick.lineCapStyle = .round
        color(main ? 0x07584E : 0x77A695).setStroke()
        tick.stroke()
    }
    let center = CGPoint(x:512,y:512)
    let tip = CGPoint(x:666,y:687), tail = CGPoint(x:358,y:337)
    let upper = CGPoint(x:448,y:568), lower = CGPoint(x:576,y:456)
    shadow(10*scale,dy:-8*scale,alpha:0.24) {
        color(0x0F6958).setFill()
        path([upper,tip,lower,tail]).fill()
    }
    color(0x075449).setFill()
    path([upper,lower,tail]).fill()
    color(0x10937A).setFill()
    path([upper,center,tail]).fill()
    color(0xD77726).setFill()
    path([upper,tip,lower]).fill()
    color(0xFFB431).setFill()
    path([upper,tip,center]).fill()
    color(0xFEFFEE).setFill()
    disc(n < 48 ? 48 : 40).fill()
    if n >= 32 {
        color(0x074D42).setFill()
        disc(n < 48 ? 23 : 21).fill()
    }
    NSGraphicsContext.restoreGraphicsState()
    return bitmap.representation(using:.png,properties:[:])!
}
for size in [16,32,128,256,512] {
    for scale in [1,2] {
        let suffix = scale == 1 ? "" : "@2x"
        let name = "icon_\(size)x\(size)\(suffix).png"
        try render(size * scale).write(to:scratch.appendingPathComponent(name))
    }
}
let convert = Process()
convert.executableURL = URL(fileURLWithPath:"/usr/bin/iconutil")
convert.arguments = ["--convert","icns","--output",output.path,scratch.path]
try convert.run()
convert.waitUntilExit()
guard convert.terminationStatus == 0 else {fatalError("iconutil failed")}
print(output.lastPathComponent)
