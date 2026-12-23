import { DurableObject } from "cloudflare:workers";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 10 * 60_000; // attempts reset this long after the first one
const SESSION_MS = 2 * 60_000;
const PINGS = 5;
const PING_GAP_MS = 200;
const MAX_NETWORK_MS = 250; // most network delay we take off a visitor's time

export default {
  fetch(request, env) {
    if (new URL(request.url).pathname !== "/check") return new Response("Not found", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    if (!env.ALLOWED_ORIGINS.split(",").includes(request.headers.get("Origin"))) return new Response("Forbidden", { status: 403 });
    const visitor = network(request.headers.get("CF-Connecting-IP") ?? "local");
    return env.CHECK.get(env.CHECK.idFromName(visitor)).fetch(request);
  },
};

/* One home connection usually owns a whole IPv6 /64, so count attempts per /64. */
function network(ip) {
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::").map((part) => part.split(":").filter(Boolean));
  const zeros = tail ? Array(Math.max(0, 8 - head.length - tail.length)).fill("0") : [];
  return [...head, ...zeros, ...(tail ?? [])].slice(0, 4).join(":");
}

const median = (list) => list.toSorted((a, b) => a - b)[list.length >> 1] ?? 0;

/* One object per visitor network. It holds the clock, so the page never reports a time. */
export class Check extends DurableObject {
  fetch(request) {
    const { 0: client, 1: ws } = new WebSocketPair();
    ws.accept();
    this.run(ws, request.headers.get("CF-Connecting-IP"));
    return new Response(null, { status: 101, webSocket: client });
  }

  run(ws, ip) {
    let state = "new", goAt = 0, delays = [], sent = new Map(), timers = [];
    const send = (message) => ws.send(JSON.stringify(message));
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    const end = (message) => {
      state = "done";
      clear();
      clearTimeout(expiry);
      if (message) send(message);
      ws.close(1000);
    };
    const expiry = setTimeout(() => end(), SESSION_MS);

    const on = {
      verify: async ({ token }) => {
        if (state !== "new") return;
        state = "verifying";
        const human = await this.verify(token, ip);
        if (state !== "verifying") return;
        if (!human) return end({ type: "blocked" });
        state = "idle";
        send({ type: "ready" });
      },
      start: async () => {
        if (state !== "idle") return;
        state = "starting";
        if (!(await this.takeAttempt())) return state === "starting" && end({ type: "limit" });
        if (state !== "starting") return;
        state = "wait";
        delays = [];
        sent = new Map();
        for (let i = 0; i < PINGS; i++) later(() => { sent.set(i, Date.now()); send({ type: "ping", id: i }); }, i * PING_GAP_MS);
        later(() => { state = "go"; goAt = Date.now(); send({ type: "go" }); }, 1500 + Math.random() * 3000);
        send({ type: "wait" });
      },
      pong: ({ id }) => {
        if (!sent.has(id)) return;
        delays.push(Date.now() - sent.get(id));
        sent.delete(id);
      },
      click: () => {
        if (state !== "wait" && state !== "go") return;
        const ms = state === "go" ? Date.now() - goAt - Math.min(median(delays), MAX_NETWORK_MS) : 0;
        clear();
        state = "idle";
        if (ms <= 0) return send({ type: "early" });
        const [min, max] = this.env.PASS_MS.split("-").map(Number);
        if (ms >= min && ms <= max) end({ type: "pass", contact: this.contact() });
        else send({ type: "fail" });
      },
    };

    ws.addEventListener("message", ({ data }) => {
      let message;
      try { message = JSON.parse(data); } catch { return ws.close(1003); }
      if (message && Object.hasOwn(on, message.type)) return on[message.type](message);
    });
    ws.addEventListener("close", () => { state = "done"; clear(); clearTimeout(expiry); });
  }

  async verify(token, ip) {
    if (typeof token !== "string" || token.length > 2048) return false;
    try {
      const reply = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: this.env.TURNSTILE_SECRET, response: token, remoteip: ip ?? undefined }),
      });
      const result = await reply.json();
      if (!result.success) console.warn("Turnstile rejected a visitor", result["error-codes"]);
      return result.success === true;
    } catch (error) {
      console.error("Turnstile is unreachable", error);
      return false;
    }
  }

  async takeAttempt() {
    const used = (await this.ctx.storage.get("used")) ?? 0;
    if (used >= MAX_ATTEMPTS) return false;
    if (used === 0) await this.ctx.storage.setAlarm(Date.now() + WINDOW_MS);
    await this.ctx.storage.put("used", used + 1);
    return true;
  }

  alarm() {
    return this.ctx.storage.deleteAll();
  }

  contact() {
    const { CALENDLY_URL, EMAIL, GITHUB_URL, LINKEDIN_URL, X_URL } = this.env;
    return { calendly: CALENDLY_URL, email: EMAIL, socials: { GitHub: GITHUB_URL, LinkedIn: LINKEDIN_URL, X: X_URL } };
  }
}
