// The worker of pdf.js (Apache-2.0), as a module of the app's own, so the bundler serves it beside the page that draws
// a PDF's thumbnail (./pdf-thumb.tsx) and nowhere else.
import "pdfjs-dist/build/pdf.worker.min.mjs";
