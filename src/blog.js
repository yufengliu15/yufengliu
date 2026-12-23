// Posts are the .md files in assets/blogcontent, read by vite.config.js.
import { marked, Renderer } from "marked";
import { $, el } from "./dom.js";

const posts = Object.values(import.meta.glob("./assets/blogcontent/*.md", { eager: true, import: "default" }))
  .filter(Boolean) // drafts are null in the published site
  .sort((a, b) => b.time - a.time);
$("#posts").append(...posts.map((p) => el("li", {}, el("a", { href: `/blog/${p.title}` },
  el("span", { textContent: p.published }), el("h3", { textContent: p.user_title }), el("span", { textContent: `${p.readTime} min` })))));

export const findPost = (title) => posts.find((p) => p.title === title);

const YOUTUBE = /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]+)/;
function figure({ href, text, title }) { // ![alt](file or YouTube link "caption")
  const video = href.match(YOUTUBE);
  const fig = el("figure", {}, video
    ? el("iframe", { className: href.includes("/shorts/") ? "tall" : "", loading: "lazy", title: text, allowFullscreen: true,
        referrerPolicy: "strict-origin-when-cross-origin", src: `https://www.youtube-nocookie.com/embed/${video[1]}` })
    : el("img", { loading: "lazy", alt: text, src: href }));
  if (title) fig.append(el("figcaption", { innerHTML: marked.parseInline(title) }));
  return fig.outerHTML;
}
marked.use({ renderer: {
  // a paragraph holding only images: one becomes a figure, several sit side by side
  paragraph({ tokens }) {
    const images = tokens.filter((t) => t.type === "image");
    if (!images.length || tokens.some((t) => t.type !== "image" && t.raw.trim())) return false;
    const figures = images.map(figure).join("");
    return images.length > 1 ? `<div class="pair">${figures}</div>` : figures;
  },
  // Obsidian callouts: > [!note] Title
  blockquote({ text }) {
    const head = text.match(/^\[!(\w+)\][ \t]*(.*)(?:\n|$)/);
    if (!head) return false;
    return `<aside class="callout"><strong>${marked.parseInline(head[2] || head[1])}</strong>${marked.parse(text.slice(head[0].length))}</aside>`;
  },
  table(token) { return `<div class="scroll">${Renderer.prototype.table.call(this, token)}</div>`; },
} });
let math; // loaded the first time a post contains a formula
const loadMath = () => (math ??= Promise.all([import("marked-katex-extension"), import("katex/dist/katex.min.css")])
  .then(([m]) => marked.use(m.default({ throwOnError: false }))));

/* ---------- contents list ---------- */
let reading = null, headings = [], pinned = null;
function contents(p, body) {
  const seen = {};
  headings = [...body.querySelectorAll("h1, h2, h3, h4, h5, h6")];
  const levels = [...new Set(headings.map((h) => h.tagName))].sort();
  const list = el("ul", {}, ...headings.map((h) => {
    const name = h.textContent.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    seen[name] = (seen[name] ?? 0) + 1;
    h.id = `s-${name}${seen[name] > 1 ? `-${seen[name]}` : ""}`; // the prefix avoids clashes with ids in index.html
    const a = el("a", { href: `#${h.id}`, textContent: h.textContent });
    const indent = `${levels.indexOf(h.tagName) * 16}px`;
    a.style.setProperty("--in", indent);
    a.style.marginLeft = indent;
    return el("li", {}, a);
  }));
  const aside = el("aside", { id: "toc", ariaLabel: "On this page" }, el("p", { textContent: `${p.readTime} min read` }));
  if (headings.length) aside.prepend(list);
  return aside;
}
function markHeading() {
  if (!reading || !headings.length) return;
  const top = (h) => h.getBoundingClientRect().top;
  let now = pinned?.heading;
  if (!pinned || Math.abs(top(now) - pinned.top) > 4) {
    pinned = null;
    // Over the last screen the reading line slides down, so short final sections get their turn.
    const max = document.documentElement.scrollHeight - innerHeight;
    const end = max > 0 ? Math.max(0, 1 - (max - scrollY) / Math.min(max, innerHeight)) : 0;
    now = headings.findLast((h) => top(h) <= 120 + end * (innerHeight - 120));
  }
  const old = $("#toc [aria-current]"), link = now && $("#toc ul").children[headings.indexOf(now)].firstChild;
  if (link === old) return;
  old?.removeAttribute("aria-current");
  if (!link) return;
  link.setAttribute("aria-current", "true");
  const list = $("#toc ul");
  list.scrollTop = link.offsetTop - list.clientHeight / 2;
}
const linked = () => document.getElementById(decodeURIComponent(location.hash.slice(1)));
// After a jump, keep the chosen heading marked until the reader scrolls away from it.
function pinHeading() {
  if (!reading) return;
  const heading = linked();
  pinned = heading && { heading, top: heading.getBoundingClientRect().top };
  markHeading();
}
addEventListener("hashchange", pinHeading);
addEventListener("scroll", markHeading, { passive: true });
addEventListener("resize", markHeading);

export function closePost() {
  reading = null;
}
export async function showPost(p) {
  reading = p;
  headings = [];
  $("#post").replaceChildren();
  if (p.content.includes("$")) await loadMath();
  if (reading !== p) return; // left while math was loading
  const body = el("div", { innerHTML: marked.parse(p.content) });
  $("#post").replaceChildren(
    el("header", {},
      el("a", { href: "/blog", textContent: "All posts" }),
      el("h1", { textContent: p.user_title }),
      el("p", { className: "date", textContent: p.published })),
    contents(p, body),
    body);
  if (location.hash) linked()?.scrollIntoView();
  pinHeading();
}
