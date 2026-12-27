// Cuts the pictures of the 3D keys into their pieces on a thread of its own, so the page keeps moving meanwhile.
// setupKeys in script.js sends { id, src, cuts: [[x, y, width, height, newWidth, newHeight], …] } and gets { id, pieces } back,
// or { id } alone when this browser can't do it here.
const files = new Map();
function file(src) {
  if (!files.has(src)) {
    files.set(src, fetch(src).then((answer) => {
      if (!answer.ok) throw new Error(`${src} answered ${answer.status}`);
      return answer.blob();
    }));
  }
  return files.get(src);
}

async function cut(src, cuts) {
  const whole = await createImageBitmap(await file(src));
  const pieces = [];
  for (const [x, y, w, h, resizeWidth, resizeHeight] of cuts) {
    const piece = await createImageBitmap(whole, x, y, w, h, { resizeWidth, resizeHeight, resizeQuality: "high" });
    if (piece.width !== resizeWidth || piece.height !== resizeHeight) throw new Error("This browser can't resize here");
    pieces.push(piece);
  }
  whole.close();
  return pieces;
}

let turn = Promise.resolve(); // one picture at a time, as they're big. The files themselves load side by side
self.onmessage = ({ data: { id, src, cuts } }) => {
  file(src).catch(() => {});
  turn = turn.then(() => cut(src, cuts)).then((pieces) => self.postMessage({ id, pieces }, pieces), () => { files.delete(src); self.postMessage({ id }); });
};
