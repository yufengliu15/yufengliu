import "./style.css";
import { $ } from "./dom.js";
import { closePost, findPost, showPost } from "./blog.js";
import "./projects.js";
import "./gallery.js";
import "./contact.js";

const TITLES = { projects: "Projects", gallery: "Gallery", blog: "Blog" };

function find(pathname) {
  const path = decodeURIComponent(pathname).replace(/^\/|\/$/g, "");
  if (path === "") return { path, view: "intro" };
  if (TITLES[path]) return { path, view: path, title: TITLES[path] };
  const post = path.startsWith("blog/") && findPost(path.slice(5));
  return post ? { path, view: "post", title: post.user_title, post } : null;
}

let current = null, splat;
function route() {
  const page = find(location.pathname) ?? find("/");
  if (page.path === current) return; // only the #heading changed
  current = page.path;
  const intro = page.view === "intro";
  document.title = page.title ? `${page.title} | Yufeng Liu` : "Yufeng Liu";
  document.querySelectorAll("[data-view]").forEach((e) => (e.hidden = e.dataset.view !== page.view));
  $("main").hidden = $("footer").hidden = intro;
  $("#splat").hidden = !intro;
  if (intro) splat ??= import("./splat.js");
  document.querySelectorAll("nav div a").forEach((a) => {
    if (a.pathname.slice(1) === page.path.split("/")[0]) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (page.post) showPost(page.post);
  else closePost();
}

// Links between pages swap the view instead of reloading.
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href]");
  if (!a || a.target || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.origin !== location.origin || (a.hash && a.pathname === location.pathname) || !find(a.pathname)) return;
  e.preventDefault();
  if (a.href !== location.href) history.pushState(null, "", a.href);
  scrollTo(0, 0);
  route();
});
addEventListener("popstate", route);
route();
