// Читання PDF підручника без сторонніх програм (macOS PDFKit через JXA).
// Текст:    osascript -l JavaScript tools/pdf.js text   <pdf> <від> <до>
// Картинки: osascript -l JavaScript tools/pdf.js render <pdf> <папка> <від> <до> [масштаб]
// Номери — сторінки PDF, не підручника (зсув див. у CLAUDE.md).
ObjC.import('Foundation');
ObjC.import('PDFKit');
ObjC.import('AppKit');

function run(argv) {
  var mode = argv[0];
  var doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[1]));
  if (doc.isNil()) return 'cannot open';
  var n = doc.pageCount;
  var out = [];
  if (mode === 'text') {
    var from = parseInt(argv[2] || '1'), to = Math.min(parseInt(argv[3] || n), n);
    for (var i = from; i <= to; i++) {
      var s = doc.pageAtIndex(i - 1).string;
      s = s.isNil() ? '' : s.js;
      out.push('=== PAGE ' + i + ' ===\n' + s.replace(/\s+/g, ' ').slice(0, 700));
    }
    return out.join('\n');
  }
  if (mode === 'render') {
    var dir = argv[2], f = parseInt(argv[3]), t = Math.min(parseInt(argv[4]), n), scale = parseFloat(argv[5] || '1.5');
    for (var p = f; p <= t; p++) {
      var page = doc.pageAtIndex(p - 1);
      var box = page.boundsForBox($.kPDFDisplayBoxMediaBox);
      var img = page.thumbnailOfSizeForBox($.NSMakeSize(box.size.width * scale, box.size.height * scale), $.kPDFDisplayBoxMediaBox);
      var rep = $.NSBitmapImageRep.imageRepWithData(img.TIFFRepresentation);
      var props = $.NSDictionary.dictionaryWithObjectForKey($.NSNumber.numberWithDouble(0.8), $.NSImageCompressionFactor);
      var data = rep.representationUsingTypeProperties($.NSBitmapImageFileTypeJPEG, props);
      data.writeToFileAtomically(dir + '/p' + p + '.jpg', true);
      out.push('p' + p + '.jpg');
    }
    return out.join(' ');
  }
  return 'mode?';
}
