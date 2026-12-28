/* First-party, anonymous episode metrics. No account, payment, URL or fingerprint fields. */
(function () {
  "use strict";
  const endpoint = "https://bb-promptkami-events.tingwenliao.chatgpt.site/event";
  const sessionKey = "pk:measurement:v1", preference = "pk:measurement:off";
  const timeout = 30 * 60 * 1000;
  const channels = ["youtube", "tiktok", "instagram", "facebook", "x", "threads", "google",
    "bing", "direct", "other", "wechat", "xiaohongshu"];
  const hosts = {
    youtube: ["youtube.com", "youtu.be"], tiktok: ["tiktok.com"], instagram: ["instagram.com"],
    facebook: ["facebook.com", "fb.com"], x: ["x.com", "twitter.com", "t.co"],
    threads: ["threads.com", "threads.net"], google: ["google.com", "google.co.jp", "google.co.uk", "google.ca"],
    bing: ["bing.com"], wechat: ["weixin.qq.com", "wechat.com"],
    xiaohongshu: ["xiaohongshu.com", "xhslink.com", "rednote.com"]
  };
  if (!["https://promptkami.com", "https://www.promptkami.com"].includes(location.origin) ||
      !endpoint.startsWith("https://") || !window.crypto || !window.fetch) return;
  const params = new URLSearchParams(location.search);
  const optedOut = params.get("bb_analytics") === "off";
  function read(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function write(key, value) {
    try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch (_) {}
  }
  if (optedOut) write(preference, "1");
  if (params.get("bb_analytics") === "on") write(preference, null);
  function blocked() {
    return optedOut || navigator.globalPrivacyControl || navigator.doNotTrack === "1" ||
      window.doNotTrack === "1" || read(preference) === "1";
  }
  if (blocked()) { write(sessionKey, null); return; }
  function channel() {
    const source = (params.get("utm_source") || "").toLowerCase();
    if (channels.includes(source)) return source;
    if (source) {
      const aliases = new Map([["yt","youtube"], ["ig","instagram"], ["fb","facebook"],
        ["twitter","x"], ["xhs","xiaohongshu"], ["rednote","xiaohongshu"], ["wx","wechat"]]);
      return aliases.get(source) || "other";
    }
    if (!document.referrer) return "direct";
    try {
      const host = new URL(document.referrer).hostname;
      if (host === location.hostname) return "direct";
      for (const [name, domains] of Object.entries(hosts)) {
        if (domains.some(domain => host === domain || host.endsWith("." + domain))) return name;
      }
    } catch (_) {}
    return "other";
  }
  function id() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,"0")).join("");
  }
  function deliver(body, retry) {
    if (blocked()) return;
    function again() { if (!retry) setTimeout(() => deliver(body, true), 1800); }
    try {
      fetch(endpoint, {method:"POST", mode:"cors", credentials:"omit", cache:"no-store",
        keepalive:true, redirect:"error", referrerPolicy:"no-referrer",
        headers:{"Content-Type":"text/plain;charset=UTF-8"}, body
      }).then(r => { if (r.status >= 500 || r.status === 408) again(); }, again);
    } catch (_) {}
  }
  let memory, lastTouch = 0;
  function emit(type, video = "") {
    if (blocked()) return;
    const now = Date.now();
    let session;
    try { session = JSON.parse(read(sessionKey)) || memory; } catch (_) {}
    function send(name, episode) {
      deliver(JSON.stringify({sid:session.sid, eid:id(), type:name, video:episode, source:session.source}));
    }
    if (!session || !/^[a-f0-9]{32}$/.test(session.sid) || !channels.includes(session.source) ||
        !Number.isFinite(session.ts) || now < session.ts || now - session.ts >= timeout) {
      session = {sid:id(), source:channel()};
      send("session", "");
    }
    session.ts = lastTouch = now;
    memory = session;
    write(sessionKey, JSON.stringify(session));
    if (type) send(type, video);
  }

  // One play per visit to this episode. Swiping away and back counts a new visit.
  let video = "", playing = false, started = false, engaged = false, ended = false, failed = false;
  let visibleMs = 0, since = null, timer;
  function pauseClock() {
    clearTimeout(timer);
    if (since === null) return;
    visibleMs += Math.max(0, performance.now() - since);
    since = null;
    if (visibleMs >= 10000 && !engaged) { engaged = true; emit("engaged", video); }
  }
  function watch() {
    if (!playing || document.hidden || ended || !video) return;
    if (!started) { started = true; emit("play", video); }
    if (!engaged && since === null) {
      since = performance.now();
      timer = setTimeout(() => { pauseClock(); watch(); }, Math.ceil(10000 - visibleMs));
    }
  }
  function report(type, episode, value, duration) {
    if (blocked()) return;
    if (type === "login") { emit("login"); return; }
    if (type === "load") {
      if (episode === video) return;
      pauseClock();
      video = /^[\w-]{11}$/.test(episode) ? episode : "";
      visibleMs = 0;
      playing = started = engaged = ended = failed = false;
      return;
    }
    if (typeof episode !== "string" || !/^[\w-]{11}$/.test(episode)) return;
    if (video !== episode || ended) return;
    if (type === "error") {
      pauseClock(); playing = false;
      if (!failed) { failed = true; emit("error", video); }
      return;
    }
    if (type !== "state" || ![-1,0,1,2,3,5].includes(value)) return;
    playing = value === 1;
    if (playing) { watch(); return; }
    pauseClock();
    if (value === 0 && started) {
      ended = true;
      if (document.hidden) return;
      if (!engaged && duration > 0 && duration <= 10) { engaged = true; emit("engaged", video); }
      emit("complete", video);
    }
  }
  function touch() { if (!document.hidden && Date.now() - lastTouch >= 60000) emit(); }
  function visibility() {
    if (document.hidden) pauseClock();
    else { touch(); watch(); }
  }
  function init() {
    if (!document.hidden) emit();
    window.bbReport = report;
    (window.bbQueue || []).splice(0).forEach(args => report(...args));
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pauseClock);
    window.addEventListener("pageshow", visibility);
    ["pointerdown", "wheel", "keydown"].forEach(name =>
      document.addEventListener(name, touch, {passive:true, capture:true}));
    setInterval(() => { if (playing && started) touch(); }, 60000);
  }
  // Serialize first-load session creation when several tabs launch simultaneously.
  if (navigator.locks && navigator.locks.request) navigator.locks.request(sessionKey, init).catch(() => {
    if (!window.bbReport) init();
  });
  else init();
})();
