// Projects come from projects.json, newest first. The first one is shown large.
import { $, el } from "./dom.js";
import projects from "./projects.json";

const images = import.meta.glob("./assets/images/*", { eager: true, query: "?url", import: "default" });

const thumb = (p) => el("img", { className: p.fit ? "thumb fit" : "thumb", src: images[`./assets/images/${p.image}`], alt: "", loading: "lazy" });

const [newest, ...rest] = projects;
$("#lead").href = newest.link;
$("#lead").append(thumb(newest), el("div", {},
  el("h2", { textContent: newest.title }),
  el("p", { textContent: newest.description }),
  el("p", { textContent: newest.date })));
$("#cards").append(...rest.map((p) => el("a", { className: "card", href: p.link, target: "_blank", rel: "noreferrer" },
  thumb(p),
  el("h3", {}, el("span", { textContent: p.title }), el("span", { textContent: p.date })),
  el("p", { textContent: p.description }))));
