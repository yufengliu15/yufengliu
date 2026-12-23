// Human check. The Worker in /worker does the timing and holds the contact details.
// This page only reports clicks and shows what comes back.
import { $, el } from "./dom.js";

const onLocalhost = location.hostname === "localhost";
const CHECK_URL = onLocalhost ? "ws://localhost:8787/check" : "wss://check.yufengliu.tech/check";
const SITE_KEY = onLocalhost ? "1x00000000000000000000AA" : "0x4AAAAAAG9Zw7kYKyUqPqtd"; // local: Cloudflare's test key

const pad = $("#pad");
let state = "off", socket = null, widget = null, visit = 0, unlocked = false;
function setPad(next, text) {
  state = next;
  pad.classList.toggle("go", next === "go");
  $("#pad-text").textContent = text;
}

let turnstileReady;
const loadTurnstile = () => (turnstileReady ??= new Promise((resolve, reject) => {
  const script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.onload = resolve;
  script.onerror = () => { turnstileReady = null; script.remove(); reject(); };
  document.head.append(script);
}));

function disconnect() {
  visit++; // anything still in flight belongs to an old visit
  socket?.close();
  socket = null;
  if (widget !== null) turnstile.remove(widget);
  widget = null;
  setPad("off", "");
}
async function connect() {
  disconnect();
  const mine = visit;
  const lost = () => { if (mine === visit) setPad("off", "Couldn't connect. Click to try again."); };
  setPad("busy", "Checking your browser");
  try { await loadTurnstile(); } catch { return lost(); }
  if (mine !== visit) return;
  widget = turnstile.render("#turnstile", {
    sitekey: SITE_KEY,
    theme: "dark",
    appearance: "interaction-only",
    callback: (token) => mine === visit && !socket && open(token, mine),
    "error-callback": () => { lost(); return true; },
  });
}
function open(token, mine) {
  const ws = (socket = new WebSocket(CHECK_URL));
  const send = (message) => ws.send(JSON.stringify(message));
  ws.onopen = () => send({ type: "verify", token });
  ws.onmessage = ({ data }) => {
    if (mine !== visit) return;
    const m = JSON.parse(data);
    if (m.type === "ping") send({ type: "pong", id: m.id });
    if (m.type === "ready") setPad("idle", "Click to start. Click again when the dots light up.");
    if (m.type === "wait") setPad("wait", "Wait for the dots to light up");
    if (m.type === "go" && state === "wait") setPad("go", "Click!");
    if (m.type === "early") setPad("idle", "Too early. Click to try again.");
    if (m.type === "fail") setPad("idle", "That didn't pass. Click to try again.");
    if (m.type === "limit") setPad("ended", "Too many tries. Come back in 10 minutes.");
    if (m.type === "blocked") setPad("off", "Your browser didn't pass. Click to try again.");
    if (m.type === "pass") {
      unlocked = true;
      showContact(m.contact);
      paintGate();
    }
  };
  ws.onclose = () => {
    if (mine === visit && !unlocked && state !== "ended" && state !== "off") setPad("off", "Connection closed. Click to try again.");
  };
}
function press() {
  if (state === "off") connect();
  else if (state === "idle") { setPad("busy", "Wait for the dots to light up"); socket.send('{"type":"start"}'); }
  else if (state === "wait" || state === "go") { socket.send('{"type":"click"}'); setPad("busy", "Checking your time"); }
}
function showContact({ calendly, email, socials }) {
  const link = (textContent, href) => el("a", { textContent, href });
  $("#to-calendly").replaceChildren(link("Pick a time", calendly));
  $("#to-email").replaceChildren(link(email, `mailto:${email}`));
  $("#to-socials").replaceChildren(...Object.entries(socials).filter(([, href]) => href).flatMap(([name, href], i) => (i ? [", ", link(name, href)] : [link(name, href)])));
}
function paintGate() {
  $("#test").hidden = unlocked;
  $("#open").hidden = !unlocked;
  $("#gate-title").textContent = unlocked ? "Get in touch" : "Are you human?";
}
pad.onpointerdown = (e) => { if (e.button === 0) press(); };
pad.onkeydown = (e) => {
  if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); press(); }
};
$("#gate-close").onclick = () => $("#gate").close();
$("#gate").onclose = disconnect;
document.querySelectorAll("[data-gate]").forEach((b) => (b.onclick = () => {
  paintGate();
  $("#gate").showModal();
  if (!unlocked) connect();
}));
