// Photos come from public/gallery/manifest.json, written by `npm run photos`.
import { $, el } from "./dom.js";
import { buildRows, manifestToItems } from "./galleryLayout.js";

let photos = [];
const light = $("#light");
let shown = 0;
function show(i) {
  shown = (i + photos.length) % photos.length;
  light.firstChild.src = photos[shown].lightboxUrl;
  if (!light.open) light.showModal();
}
light.onclick = () => light.close();
light.onkeydown = (e) => {
  if (e.key === "ArrowRight") show(shown + 1);
  if (e.key === "ArrowLeft") show(shown - 1);
};

function lay(width) {
  let i = 0;
  $("#rows").replaceChildren(...buildRows(photos, width).map(({ items, height }) => {
    const row = el("div", { className: "row" }, ...items.map((item) => {
      const n = i++;
      const button = el("button", { ariaLabel: `Open photo ${n + 1}`, onclick: () => show(n) },
        el("img", { loading: "lazy", alt: "", src: item.thumbnailUrl }));
      button.style.width = `${Math.min(width, item.ar * height)}px`;
      return button;
    }));
    row.style.height = `${height}px`;
    return row;
  }));
}
let lastWidth = 0;
const observer = new ResizeObserver(([entry]) => {
  const width = Math.floor(entry.contentRect.width);
  if (width && width !== lastWidth) lay((lastWidth = width));
});
fetch("/gallery/manifest.json").then((r) => r.json()).then((manifest) => {
  photos = manifestToItems(manifest);
  observer.observe($("#rows"));
});
