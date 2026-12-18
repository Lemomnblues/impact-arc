// The normal site reads from the relative assets folder. The optional file://
// build carries the same bytes inline and can open without a local web server.
export function mediaURL(file) {
  const inline = document.getElementById('packed-' + file)
  return inline ? inline.textContent : new URL('assets/' + file, document.baseURI).href
}
