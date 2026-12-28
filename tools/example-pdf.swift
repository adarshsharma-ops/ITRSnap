// Run on macOS with swift tools/example-pdf.swift to build a fictional locked PDF for tests/readers.cjs.
import PDFKit
import AppKit
let text = """
Form No. 16
Assessment Year 2026-27
PART B (Annexure-I)
1. Gross Salary
(a) Salary as per provisions contained in section 17(1) Rs. 15,00,000.00
(b) Value of perquisites under section 17(2) Rs. 35,000.00
(c) Profits in lieu of salary under section 17(3) Rs. 0.00
(d) Total Rs. 15,35,000.00
"""
let data = NSMutableData()
let context = CGContext(consumer: CGDataConsumer(data:data)!, mediaBox: nil, nil)!
context.beginPDFPage(nil)
let paragraph = NSAttributedString(string:text, attributes:[.font: NSFont.systemFont(ofSize:12)])
let range = CFRangeMake(0,paragraph.length)
let frame = CTFramesetterCreateFrame(CTFramesetterCreateWithAttributedString(paragraph),range,CGPath(rect:CGRect(x:50,y:50,width:520,height:680),transform:nil),nil)
CTFrameDraw(frame,context)
context.endPDFPage()
context.closePDF()
let file = PDFDocument(data:data as Data)!
let tempDir = FileManager.default.temporaryDirectory.appendingPathComponent("taxfold-synthetic",isDirectory:true)
try FileManager.default.createDirectory(at:tempDir,withIntermediateDirectories:true)
let path = tempDir.appendingPathComponent("Example-Form16.pdf")
let options:[PDFDocumentWriteOption:Any] = [.userPasswordOption:"example2026",.ownerPasswordOption:"example2026-owner"]
guard file.write(to:path, withOptions:options) else {fatalError("Synthetic PDF could not be created")}
print(path.lastPathComponent)
