/* Screens, HUD and the frame loop. */
(function () {
  "use strict";
  var PH = window.PH;
  var save = PH.save.data;

  function $(id) {
    return document.getElementById(id);
  }

  var stage = $("stage");
  var root = $("game");
  var view = new PH.View(stage);
  var fx = new PH.Fx();
  var sound = new PH.Sound();
  var input = new PH.Input(stage);
  var pilot = new PH.Pilot({ bombs: false });

  /* title, play, pause, over, ad */
  var mode = "title";
  var world = null;
  var clock = 0;
  var last = 0;
  var lullaby = 1;
  var overTimer = 0;
  var infoFrom = "title";
  var shown = {};
  var coarse = window.matchMedia("(pointer: coarse)").matches;
  var prefersCalm = window.matchMedia("(prefers-reduced-motion: reduce)");

  function calm() {
    return save.calm === null ? prefersCalm.matches : save.calm;
  }

  /* ---------- small DOM helpers ---------- */

  function show(id, on) {
    $(id).classList.toggle("hidden", !on);
  }

  function put(id, value) {
    if (shown[id] === value) return;
    shown[id] = value;
    $(id).textContent = value;
  }

  function fill(id, k) {
    var v = Math.round(PH.clamp(k, 0, 1) * 200) / 200;
    if (shown[id] === v) return;
    shown[id] = v;
    $(id).style.transform = "scaleX(" + v + ")";
  }

  /* Browsers reject focus calls from a frame the player is not using. */
  function mayFocus() {
    return document.hasFocus() || Boolean(navigator.userActivation && navigator.userActivation.isActive);
  }

  function focusOn(id) {
    if (!mayFocus()) return;
    try {
      $(id).focus({ preventScroll: true });
    } catch (err) {
      $(id).focus();
    }
  }

  function banner(title, text, tone) {
    var b = $("banner");
    $("bannerTitle").textContent = title;
    $("bannerText").textContent = text || "";
    b.className = "banner" + (tone ? " " + tone : "");
    void b.offsetWidth;
    b.classList.add("show");
  }

  /* ---------- settings ---------- */

  function applySettings() {
    sound.muted = save.muted;
    sound.music = save.music;
    sound.apply();
    fx.calm = calm();
    var state = { sound: !save.muted, music: save.music, autoFire: save.autoFire, assist: save.assist, calm: calm() };
    document.querySelectorAll(".toggle").forEach(function (b) {
      b.setAttribute("aria-pressed", String(state[b.dataset.set]));
    });
    document.querySelectorAll(".mute").forEach(function (b) {
      b.setAttribute("aria-pressed", String(save.muted));
      b.setAttribute("aria-label", save.muted ? "Turn sound on" : "Turn sound off");
    });
  }

  function change(name) {
    if (name === "sound") save.muted = !save.muted;
    else if (name === "calm") save.calm = !calm();
    else save[name] = !save[name];
    PH.save.store();
    applySettings();
    sound.react({ k: "ui" });
  }

  /* ---------- title ---------- */

  var DEMO_WAVES = [8, 12, 13, 16];

  function demoWorld() {
    var w = new PH.World({ seed: Math.floor(Math.random() * 1e6), startWave: DEMO_WAVES[Math.floor(Math.random() * DEMO_WAVES.length)], demo: true });
    w.breakT = 0.1;
    w.player.level = 3;
    w.player.weapon = PH.SPECIALS[Math.floor(Math.random() * PH.SPECIALS.length)];
    w.player.weaponT = 15;
    return w;
  }

  function drawTitle() {
    var list = $("starts");
    list.textContent = "";
    var open = PH.CHECKPOINTS.filter(function (n) { return n <= save.unlocked; });
    list.classList.toggle("hidden", open.length < 2);
    open.forEach(function (n) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = "Wave " + n;
      b.setAttribute("aria-pressed", String(n === save.startWave));
      b.addEventListener("click", function () {
        save.startWave = n;
        PH.save.store();
        sound.react({ k: "ui" });
        drawTitle();
      });
      list.appendChild(b);
    });
    $("record").textContent = save.best > 0 ? "Best " + PH.formatScore(save.best) + "  ·  Wave " + save.bestWave : "";
    var hint = $("keysHint");
    hint.textContent = "";
    if (coarse) {
      hint.textContent = "Left thumb flies. Right thumb aims and fires.";
      return;
    }
    [["W", "A", "S", "D"], " fly   ", "Mouse", " or ", "arrow keys", " aim and fire   ", ["Space"], " bomb"].forEach(function (part) {
      if (typeof part === "string") {
        hint.appendChild(document.createTextNode(part.replace(/ {3}/g, "\u2003")));
        return;
      }
      part.forEach(function (k) {
        var el = document.createElement("kbd");
        el.textContent = k;
        hint.appendChild(el);
      });
    });
  }

  function toTitle() {
    mode = "title";
    input.enabled = false;
    root.classList.remove("aiming");
    ["pause", "over", "info", "adwait", "hud"].forEach(function (id) { show(id, false); });
    $("banner").className = "banner";
    var t = $("title");
    t.classList.remove("hidden");
    void t.offsetWidth;
    t.classList.remove("leaving");
    world = demoWorld();
    fx.clear();
    view.follow(world, 0, true);
    sound.hold(false);
    sound.setPlaying(false);
    drawTitle();
    focusOn("btnPlay");
  }

  /* ---------- runs ---------- */

  function begin() {
    world = new PH.World({ seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, startWave: save.startWave });
    fx.clear();
    shown = {};
    overTimer = 0;
    save.runs += 1;
    PH.save.store();
    view.follow(world, 0, true);
    input.release();
    input.aim = -Math.PI / 2;
    ["pause", "over", "info", "adwait"].forEach(function (id) { show(id, false); });
    var t = $("title");
    t.classList.add("leaving");
    window.setTimeout(function () {
      if (mode !== "title") t.classList.add("hidden");
    }, 380);
    show("hud", true);
    enterPlay();
  }

  function enterPlay() {
    mode = "play";
    input.enabled = true;
    root.classList.add("aiming");
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    sound.hold(false);
    sound.setPlaying(true);
    layout();
  }

  /* After an ad the host page may hold keyboard focus. Wait for the player then. */
  function settleIn(mustWait) {
    if (mayFocus()) window.focus();
    if (mustWait || (PH.ads.embedded && !document.hasFocus())) {
      pause();
      $("pauseTitle").textContent = "Ready?";
    }
  }

  function pause() {
    if (mode !== "play" || overTimer > 0) return;
    mode = "pause";
    input.enabled = false;
    input.release();
    root.classList.remove("aiming");
    sound.hold(true);
    $("pauseTitle").textContent = "Paused";
    applySettings();
    show("pause", true);
    focusOn("btnResume");
  }

  function resume() {
    if (mode !== "pause") return;
    show("pause", false);
    show("info", false);
    enterPlay();
  }

  function record() {
    var fresh = world.score > save.best;
    if (fresh) save.best = Math.floor(world.score);
    if (world.waveNo > save.bestWave) save.bestWave = world.waveNo;
    if (world.bestMult > save.bestMult) save.bestMult = world.bestMult;
    save.kills += world.kills - (world.banked || 0);
    world.banked = world.kills;
    PH.save.store();
    return fresh;
  }

  function finish(won) {
    var fresh = record();
    mode = "over";
    input.enabled = false;
    input.release();
    root.classList.remove("aiming");
    sound.setPlaying(false);
    show("hud", false);
    $("overTitle").textContent = won ? "The hive is broken" : "Swarmed";
    $("overText").textContent = won ? "All " + PH.FINAL_WAVE + " waves cleared. The survivors are regrouping." : world.wave ? "Stopped by " + world.wave.name : "";
    $("overScore").textContent = PH.formatScore(world.score);
    $("overBest").textContent = fresh ? "New best score" : "Best " + PH.formatScore(save.best);
    $("overWave").textContent = String(world.waveNo);
    $("overMult").textContent = "\u00d7" + world.bestMult;
    $("overKills").textContent = PH.formatScore(world.kills);
    $("overNote").textContent = "";
    var c = $("btnContinue");
    c.disabled = false;
    c.classList.toggle("hidden", !won && world.continued);
    c.textContent = won ? "Keep going: endless" : PH.ads.embedded ? "Watch ad: +2 ships" : "Continue: +2 ships";
    show("over", true);
    focusOn(won ? "btnContinue" : "btnAgain");
  }

  function carryOn() {
    show("over", false);
    show("hud", true);
    shown = {};
    enterPlay();
  }

  function onContinue() {
    if (mode !== "over" || PH.ads.busy()) return;
    if (world.state === "won") {
      world.state = "play";
      carryOn();
      return;
    }
    var run = world;
    var button = $("btnContinue");
    button.disabled = true;
    $("btnAgain").disabled = true;
    $("btnMenu").disabled = true;
    $("overNote").textContent = "";
    sound.hold(true);

    function grant() {
      if (world !== run || mode !== "over" || run.continued) return;
      run.revive();
      carryOn();
      settleIn(false);
    }

    PH.ads.request("rewarded", "extra ships", function (status) {
      sound.hold(false);
      button.disabled = false;
      $("btnAgain").disabled = false;
      $("btnMenu").disabled = false;
      if (status === "completed" || status === "standalone") {
        grant();
        return;
      }
      $("overNote").textContent = status === "skipped" ? "Watch the whole ad to earn the ships." : "No ad is available right now.";
      focusOn("btnAgain");
    }, grant);
  }

  /* A new run after the first goes through one interstitial. */
  function rematch(reason) {
    if (PH.ads.busy()) return;
    mode = "ad";
    input.enabled = false;
    sound.hold(true);
    show("pause", false);
    show("over", false);
    var skip = 0;
    if (PH.ads.embedded) {
      show("adwait", true);
      show("btnSkipAd", false);
      /* A visible host ad covers this button; it only helps if no ad came up. */
      skip = window.setTimeout(function () {
        show("btnSkipAd", true);
        focusOn("btnSkipAd");
      }, 5000);
    }
    PH.ads.request("interstitial", reason, function (status) {
      window.clearTimeout(skip);
      show("adwait", false);
      begin();
      /* After a timeout an ad may still be on screen, so do not start yet. */
      settleIn(status === "timeout");
    });
  }

  /* ---------- events from the simulation ---------- */

  function handle(e) {
    if (mode === "title") {
      fx.react(e);
      return;
    }
    fx.react(e);
    sound.react(e);
    switch (e.k) {
      case "wave":
        if (e.boss) banner(e.name, "Boss wave " + e.n, "boss-tone");
        else banner("Wave " + e.n, e.tip ? e.name + ". " + e.tip : e.name);
        put("waveLabel", "Wave " + e.n + (e.n <= PH.FINAL_WAVE ? " of " + PH.FINAL_WAVE : ", endless"));
        if (PH.CHECKPOINTS.indexOf(e.n) >= 0 && e.n > save.unlocked) {
          save.unlocked = e.n;
          PH.save.store();
        }
        break;
      case "clear":
        if (e.n !== PH.FINAL_WAVE) {
          banner(e.clean ? "Untouched" : "Wave clear", "+" + PH.formatScore(e.bonus) + (PH.CHECKPOINTS.indexOf(e.n + 1) > 0 ? ". You can now start from wave " + (e.n + 1) : ""), "good");
        }
        break;
      case "bossShift":
        banner("The comb regrows", "Break the cells again", "boss-tone");
        break;
      case "mult":
        $("chain").classList.remove("pop");
        void $("chain").offsetWidth;
        $("chain").classList.add("pop");
        window.setTimeout(function () { $("chain").classList.remove("pop"); }, 40);
        break;
      case "bossDown":
        lullaby = calm() ? 1 : 0.25;
        break;
      case "die":
        lullaby = calm() ? 1 : 0.35;
        break;
      case "won":
        save.wins += 1;
        overTimer = 2.2;
        break;
      case "over":
        overTimer = 0.5;
        break;
      default:
        break;
    }
  }

  function hud() {
    var p = world.player;
    put("score", PH.formatScore(world.score));
    put("mult", "\u00d7" + world.mult);
    var max = world.mult >= PH.World.MULT_MAX;
    if (shown.max !== max) {
      shown.max = max;
      $("chain").classList.toggle("max", max);
    }
    fill("heat", max ? 1 : world.heat / world.heatNeed());
    fill("chainTime", world.mult > 1 || world.heat > 0 ? world.chainT / PH.World.CHAIN_TIME : 0);
    put("lives", String(Math.max(0, p.lives)));
    put("bombs", String(p.bombs));
    put("bombCount", String(p.bombs));
    if (shown.empty !== (p.bombs === 0)) {
      shown.empty = p.bombs === 0;
      $("btnBomb").classList.toggle("empty", shown.empty);
    }
    var gun = PH.WEAPON[p.weapon || "pulse"];
    if (shown.gun !== gun) {
      shown.gun = gun;
      put("gunName", gun.name);
      $("gun").style.setProperty("--gun", gun.col);
      $("gun").classList.toggle("timed", Boolean(gun.time));
    }
    if (gun.time) fill("gunTime", p.weaponT / gun.time);
    if (shown.level !== p.level) {
      shown.level = p.level;
      var pips = $("gunPips").children;
      for (var i = 0; i < pips.length; i += 1) pips[i].classList.toggle("on", i < p.level);
    }
    var hp = 0;
    var full = 0;
    if (world.bosses.length) {
      var kin = world.wave.groups.filter(function (g) { return g[3] === "boss"; }).length;
      for (var b = 0; b < world.bosses.length; b += 1) {
        hp += Math.max(0, world.bosses[b].hp);
        full = world.bosses[b].max * kin;
      }
      put("bossName", world.bosses[0].def.boss);
    }
    var on = full > 0;
    if (shown.boss !== on) {
      shown.boss = on;
      show("bossBar", on);
    }
    if (on) fill("bossFill", hp / full);
    var touch = input.mode === "touch" || (coarse && input.mode !== "keys" && input.mode !== "pad" && !input.mouse.seen);
    if (shown.touch !== touch) {
      shown.touch = touch;
      show("btnBomb", touch);
      document.querySelector(".bombs").classList.toggle("hidden", touch);
    }
  }

  /* The gamepad Start button does the main action of the current screen. */
  function padStart() {
    if (mode === "play") pause();
    else if (mode === "pause") resume();
    else if (mode === "title") begin();
    else if (mode === "over") rematch("play again");
  }

  /* ---------- the loop ---------- */

  function frame(now) {
    window.requestAnimationFrame(frame);
    var raw = last ? now - last : 16;
    last = now;
    var dt = PH.clamp(raw / 1000, 0, 0.1);
    if (document.hidden) return;
    if (input.startPressed()) padStart();
    if (mode === "play") {
      view.watch(raw);
      fx.density = view.quality;
    }

    var running = mode === "play" || mode === "title" || (mode === "over" && !PH.ads.busy());
    if (running) {
      lullaby = Math.min(1, lullaby + dt * 1.1);
      var step = dt * lullaby;
      clock += step;
      if (mode === "title") {
        world.player.shield = 2;
        world.player.lives = 3;
        world.advance(step, pilot.fly(world, step));
        if (world.time > 70 || (world.inBreak && world.time > 5)) world = demoWorld();
      } else if (mode === "play") {
        world.advance(step, input.read(world, view, step, save));
      }
      for (var i = 0; i < world.ev.length; i += 1) handle(world.ev[i]);
      world.ev.length = 0;
      fx.update(step);
      view.follow(world, step, false);
      if (overTimer > 0) {
        overTimer -= dt;
        if (overTimer <= 0) finish(world.state === "won");
      }
    }
    if (mode === "play") hud();
    sound.score(Math.min(1, world.enemies.length / 90), world.bosses.length > 0);

    var extra = {};
    if (mode === "play") {
      if (input.mode === "mouse" && input.mouse.seen) extra.cross = input.mouse;
      if (shown.touch) extra.sticks = [input.left, input.right];
    }
    view.draw(world, fx, clock, extra);
  }

  function layout() {
    var w = window.innerWidth;
    var h = window.innerHeight;
    input.layout(w, h);
    var rem = parseFloat(window.getComputedStyle(document.documentElement).fontSize);
    var size = 4.1 * rem;
    var b = $("btnBomb");
    b.style.right = Math.max(10, w - input.home[1].x - size / 2) + "px";
    b.style.bottom = h - input.home[1].y + input.right.r + Math.max(10, h * 0.03) + "px";
  }

  var resizeTimer = 0;
  function onResize() {
    layout();
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      view.resize(window.innerWidth, window.innerHeight);
    }, 60);
  }

  /* ---------- wiring ---------- */

  function press(id, fn) {
    $(id).addEventListener("click", function () {
      sound.unlock();
      sound.react({ k: "ui" });
      fn();
    });
  }

  function openInfo(from) {
    infoFrom = from;
    show("info", true);
    if (from === "pause") show("pause", false);
    document.querySelector(".scroll").scrollTop = 0;
    focusOn("btnInfoClose");
  }

  function closeInfo() {
    show("info", false);
    if (infoFrom === "pause") {
      show("pause", true);
      focusOn("btnResume");
    } else {
      focusOn("btnInfo");
    }
  }

  function buildGuide() {
    var notes = {
      fan: ["Fan", "wide blast, short range"],
      lance: ["Lance", "pierces everything"],
      seeker: ["Seeker", "shots curve to targets"],
      arc: ["Arc", "lightning that hops"],
      disc: ["Disc", "bounces off the wall"],
      core: ["Power", "stronger guns, up to 5"],
      bomb: ["Bomb", "one more smart bomb"],
      cell: ["Shield", "refills your shield"]
    };
    Object.keys(notes).forEach(function (type) {
      var li = document.createElement("li");
      var c = PH.makeCanvas(96, 96);
      var g = c.getContext("2d");
      g.translate(48, 48);
      g.scale(3, 3);
      g.strokeStyle = PH.pickupColor(type);
      PH.drawIcon(g, type);
      var text = document.createElement("span");
      var name = document.createElement("b");
      name.textContent = notes[type][0];
      text.appendChild(name);
      text.appendChild(document.createTextNode(": " + notes[type][1]));
      li.appendChild(c);
      li.appendChild(text);
      $("guide").appendChild(li);
    });
  }

  press("btnPlay", function () { if (mode === "title") begin(); });
  press("btnInfo", function () { openInfo("title"); });
  press("btnHelp", function () { openInfo("pause"); });
  press("btnInfoClose", closeInfo);
  press("btnPause", pause);
  press("btnResume", resume);
  press("btnRestart", function () {
    record();
    rematch("restart");
  });
  press("btnQuit", function () {
    record();
    toTitle();
  });
  press("btnContinue", onContinue);
  press("btnAgain", function () { if (mode === "over") rematch("play again"); });
  press("btnMenu", function () { if (mode === "over") toTitle(); });
  press("btnSkipAd", function () { PH.ads.cancel(); });
  document.querySelectorAll(".toggle").forEach(function (b) {
    b.addEventListener("click", function () {
      sound.unlock();
      change(b.dataset.set);
    });
  });
  document.querySelectorAll(".mute").forEach(function (b) {
    b.addEventListener("click", function () {
      sound.unlock();
      change("sound");
    });
  });
  $("btnBomb").addEventListener("pointerdown", function (e) {
    e.preventDefault();
    if (mode === "play") input.bomb = true;
  });

  input.onGesture = function () { sound.unlock(); };

  window.addEventListener("keydown", function (e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "KeyM") {
      change("sound");
    } else if (e.code === "KeyF" && mode === "play") {
      change("autoFire");
      fx.text(world.player.x, world.player.y - 44, save.autoFire ? "Auto-fire on" : "Auto-fire off", "#ffffff", 16);
    } else if (e.code === "Escape" || e.code === "KeyP") {
      if (!$("info").classList.contains("hidden")) closeInfo();
      else if (mode === "play") pause();
      else if (mode === "pause") resume();
    }
  });
  window.addEventListener("pointerdown", function () { sound.unlock(); });
  window.addEventListener("blur", pause);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      pause();
      sound.hold(true);
    } else {
      last = 0;
      if (mode !== "pause" && mode !== "ad" && !PH.ads.busy()) sound.hold(false);
    }
  });
  window.addEventListener("resize", onResize);
  if (prefersCalm.addEventListener) prefersCalm.addEventListener("change", applySettings);

  PH.app = {
    view: view,
    fx: fx,
    sound: sound,
    input: input,
    get mode() { return mode; },
    get world() { return world; }
  };

  view.resize(window.innerWidth, window.innerHeight);
  layout();
  buildGuide();
  applySettings();
  toTitle();
  window.requestAnimationFrame(frame);
})();
