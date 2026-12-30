/* Tuning tables: enemies, weapons and the authored waves. */
(function () {
  "use strict";
  var PH = window.PH;

  PH.ARENA = 900;
  PH.FINAL_WAVE = 20;
  PH.CHECKPOINTS = [1, 6, 11, 16];

  /* hp: health, r: body radius, score: base points, heat: chain charge, lift: drop charge */
  PH.ENEMY = {
    mite: { hp: 10, r: 11, score: 10, heat: 1, lift: 1, col: "#ffb43b" },
    darter: { hp: 46, r: 15, score: 40, heat: 2, lift: 3, col: "#b7f34a" },
    puffer: { hp: 80, r: 21, score: 60, heat: 3, lift: 4, col: "#ff6fb5" },
    weaver: { hp: 84, r: 17, score: 70, heat: 3, lift: 4, col: "#a77bff" },
    carapace: { hp: 210, r: 25, score: 120, heat: 4, lift: 6, col: "#ff8a4a" },
    worm: { hp: 330, r: 16, score: 160, heat: 5, lift: 7, col: "#35e0a1" },
    siphon: { hp: 190, r: 22, score: 130, heat: 4, lift: 6, col: "#5b8cff" },
    brood: { hp: 420, r: 32, score: 200, heat: 6, lift: 8, col: "#ffd257" },
    mirage: { hp: 96, r: 18, score: 110, heat: 4, lift: 5, col: "#d9c8ff" },
    lancer: { hp: 130, r: 17, score: 120, heat: 4, lift: 5, col: "#ff4d5e" },
    cell: { hp: 560, r: 30, score: 300, heat: 5, lift: 6, col: "#ffcf4a" },
    matron: { hp: 5400, r: 62, score: 5000, heat: 20, lift: 0, col: "#ffb43b", boss: "THE MATRON" },
    loom: { hp: 10500, r: 58, score: 9000, heat: 20, lift: 0, col: "#a77bff", boss: "THE LOOM" },
    duskwing: { hp: 6000, r: 44, score: 7000, heat: 20, lift: 0, col: "#ff6fb5", boss: "DUSK & DAWN" },
    dawnwing: { hp: 6000, r: 44, score: 7000, heat: 20, lift: 0, col: "#5fd6ff", boss: "DUSK & DAWN" },
    crown: { hp: 20000, r: 72, score: 25000, heat: 20, lift: 0, col: "#ffd257", boss: "THE PERIHIVE" }
  };

  PH.WEAPON = {
    pulse: { name: "Pulse", col: "#7fe9ff" },
    fan: { name: "Fan", col: "#ffcf5a", time: 15 },
    lance: { name: "Lance", col: "#ff8df0", time: 15 },
    seeker: { name: "Seeker", col: "#9dff7a", time: 15 },
    arc: { name: "Arc", col: "#9ab4ff", time: 15 },
    disc: { name: "Disc", col: "#6bffd8", time: 15 }
  };
  PH.SPECIALS = ["fan", "lance", "seeker", "arc", "disc"];

  /*
   * A wave is a list of groups: [delay, type, count, formation].
   * The delay counts from the previous group. A nearly empty arena skips the wait.
   * Formations: arc (one side), pincer (two sides), ring (all round),
   * stream (one after another from a point), scatter (anywhere).
   */
  PH.WAVES = [
    { name: "First Contact", tip: "Aim, fire and keep moving", groups: [
      [0, "mite", 12, "arc"], [4, "mite", 15, "pincer"], [6, "mite", 20, "stream"], [6, "mite", 24, "ring"],
      [5, "mite", 18, "pincer"]] },
    { name: "Dart School", tip: "Darters flash before they lunge. Sidestep.", groups: [
      [0, "mite", 20, "stream"], [4, "darter", 3, "arc"], [7, "mite", 24, "pincer"], [5, "darter", 4, "pincer"], [5, "mite", 20, "arc"],
      [5, "darter", 5, "ring"], [4, "mite", 24, "ring"]] },
    { name: "Spore Drift", tip: "Pop a spore pod to blast everything near it", groups: [
      [0, "puffer", 3, "arc"], [3, "mite", 31, "arc"], [7, "darter", 4, "ring"], [5, "puffer", 4, "ring"], [3, "mite", 34, "ring"],
      [6, "darter", 5, "pincer"], [3, "puffer", 5, "scatter"], [3, "mite", 32, "pincer"]] },
    { name: "Crossfire", tip: "Skim past bullets for bonus points", groups: [
      [0, "weaver", 3, "arc"], [5, "mite", 34, "stream"], [6, "weaver", 4, "pincer"], [4, "puffer", 4, "arc"], [5, "darter", 6, "ring"],
      [5, "weaver", 5, "ring"], [4, "mite", 36, "ring"]] },
    { name: "The Matron", boss: true, groups: [[1.5, "matron", 1, "boss"]] },
    { name: "Shellbacks", tip: "Their shells deflect shots. Hit the glowing back.", groups: [
      [0, "carapace", 2, "arc"], [6, "mite", 44, "pincer"], [6, "carapace", 3, "pincer"], [5, "weaver", 4, "arc"], [5, "mite", 44, "ring"],
      [6, "carapace", 4, "ring"], [3, "puffer", 5, "scatter"], [4, "mite", 40, "stream"]] },
    { name: "Long Threads", tip: "Threadworms lose segments as you hurt them", groups: [
      [0, "worm", 2, "pincer"], [6, "mite", 48, "stream"], [6, "darter", 6, "ring"], [5, "worm", 3, "arc"], [6, "puffer", 5, "ring"],
      [5, "mite", 50, "ring"], [5, "worm", 4, "ring"], [4, "darter", 7, "arc"]] },
    { name: "Undertow", tip: "Siphons drag you in. Break the tether first.", groups: [
      [0, "siphon", 2, "pincer"], [4, "mite", 58, "arc"], [7, "weaver", 5, "ring"], [5, "siphon", 3, "arc"], [3, "puffer", 6, "scatter"], [4, "mite", 51, "stream"],
      [6, "siphon", 3, "ring"], [3, "darter", 8, "pincer"], [4, "mite", 56, "ring"]] },
    { name: "Nurseries", tip: "Broods never stop hatching. Burst them early.", groups: [
      [0, "brood", 2, "pincer"], [7, "darter", 7, "arc"], [6, "brood", 2, "arc"], [4, "carapace", 3, "pincer"], [6, "mite", 68, "ring"],
      [5, "brood", 3, "ring"], [5, "weaver", 6, "pincer"], [5, "puffer", 7, "scatter"]] },
    { name: "The Loom", boss: true, groups: [[1.5, "loom", 1, "boss"]] },
    { name: "Sightlines", tip: "A thin red line means a beam is coming", groups: [
      [0, "lancer", 3, "arc"], [5, "mite", 75, "pincer"], [7, "worm", 2, "arc"], [5, "lancer", 4, "ring"], [5, "puffer", 7, "scatter"], [3, "mite", 68, "arc"],
      [6, "lancer", 5, "pincer"], [4, "darter", 9, "ring"], [4, "mite", 80, "ring"]] },
    { name: "Mirage", tip: "They blink to your flank, then fan their shots", groups: [
      [0, "mirage", 4, "ring"], [6, "mite", 82, "stream"], [6, "carapace", 4, "pincer"], [6, "mirage", 5, "ring"], [6, "darter", 9, "arc"],
      [5, "puffer", 7, "scatter"], [3, "mite", 84, "ring"], [6, "mirage", 6, "ring"], [5, "worm", 3, "arc"]] },
    { name: "Hailstorm", tip: "Spore pods are your best friend here", groups: [
      [0, "mite", 102, "ring"], [1.5, "puffer", 6, "ring"], [7, "mite", 119, "pincer"], [1.5, "puffer", 7, "scatter"], [8, "mite", 153, "ring"], [1, "puffer", 8, "ring"],
      [8, "mite", 130, "pincer"], [2, "puffer", 9, "scatter"], [7, "mite", 150, "ring"], [1, "puffer", 9, "ring"]] },
    { name: "Iron Season", tip: "Circle wide to reach the soft side", groups: [
      [0, "carapace", 5, "arc"], [6, "siphon", 3, "ring"], [5, "mite", 85, "stream"], [6, "worm", 4, "pincer"], [6, "carapace", 5, "ring"], [5, "darter", 10, "pincer"],
      [5, "mite", 90, "ring"], [6, "siphon", 3, "pincer"], [4, "carapace", 6, "ring"]] },
    { name: "Dusk & Dawn", boss: true, groups: [[1.5, "duskwing", 1, "boss"], [0, "dawnwing", 1, "boss"]] },
    { name: "Crosswinds", tip: "Clear the shooters before the swarm closes in", groups: [
      [0, "weaver", 7, "ring"], [6, "mite", 102, "pincer"], [6, "mirage", 5, "ring"], [6, "lancer", 4, "arc"], [6, "weaver", 7, "pincer"], [4, "mite", 102, "ring"],
      [5, "lancer", 5, "ring"], [4, "darter", 12, "pincer"], [5, "mirage", 6, "ring"]] },
    { name: "Honeycomb", tip: "Smart bombs hit every hatchling at once", groups: [
      [0, "brood", 4, "ring"], [8, "carapace", 4, "arc"], [6, "mite", 119, "ring"], [7, "brood", 3, "arc"], [6, "puffer", 10, "scatter"], [4, "darter", 10, "ring"],
      [6, "brood", 4, "pincer"], [5, "weaver", 7, "ring"], [5, "mite", 130, "ring"]] },
    { name: "Nettle Rain", tip: "Never fly in a straight line", groups: [
      [0, "darter", 12, "ring"], [6, "worm", 4, "ring"], [6, "mite", 136, "stream"], [7, "siphon", 4, "ring"], [4, "darter", 14, "pincer"], [6, "lancer", 5, "ring"],
      [5, "mite", 130, "ring"], [6, "darter", 16, "ring"], [4, "worm", 5, "pincer"], [5, "puffer", 9, "scatter"]] },
    { name: "Last Light", tip: "Everything they have left", groups: [
      [0, "mite", 153, "ring"], [3, "puffer", 9, "scatter"], [7, "weaver", 6, "ring"], [6, "carapace", 5, "pincer"], [6, "mirage", 6, "ring"],
      [6, "brood", 3, "arc"], [5, "mite", 187, "pincer"], [3, "puffer", 9, "ring"], [8, "lancer", 5, "arc"], [5, "worm", 5, "pincer"]] },
    { name: "The Perihive", boss: true, groups: [[1.5, "crown", 1, "boss"]] }
  ];

  var ENDLESS_NAMES = ["Afterglow", "Ember Tide", "Night Bloom", "Hollow Sky", "Red Shift", "Static Rain", "Long Dark", "Sunspot"];
  var ENDLESS_POOL = ["darter", "puffer", "weaver", "carapace", "worm", "siphon", "brood", "mirage", "lancer"];
  var ENDLESS_COST = { darter: 3, puffer: 3, weaver: 5, carapace: 7, worm: 8, siphon: 8, brood: 11, mirage: 7, lancer: 7 };
  var ENDLESS_MAX = { darter: 14, puffer: 10, weaver: 9, carapace: 7, worm: 6, siphon: 4, brood: 5, mirage: 7, lancer: 6 };
  var FORMS = ["ring", "arc", "pincer", "ring"];

  /* Waves past the campaign are assembled from a budget. Every fifth one is a boss. */
  PH.buildWave = function (n, rand) {
    if (n <= PH.WAVES.length) return PH.WAVES[n - 1];
    if (n % 5 === 0) {
      var source = PH.WAVES[[4, 9, 14, 19][(n / 5 - 1) % 4]];
      var mites = Math.min(40, 10 + (n - 20) * 2);
      return { name: source.name, boss: true, groups: source.groups.concat([[14, "mite", mites, "ring"]]) };
    }
    var groups = [];
    var budget = 220 + (n - 20) * 13;
    var delay = 0;
    while (budget > 0 && groups.length < 20) {
      var type = ENDLESS_POOL[Math.floor(rand() * ENDLESS_POOL.length)];
      var count = Math.min(ENDLESS_MAX[type], 2 + Math.floor((rand() * budget) / 3 / ENDLESS_COST[type]));
      groups.push([delay, type, count, FORMS[Math.floor(rand() * FORMS.length)]]);
      budget -= count * ENDLESS_COST[type];
      var swarm = Math.min(100, 40 + (n - 20) * 3);
      groups.push([3, "mite", swarm, FORMS[Math.floor(rand() * FORMS.length)]]);
      budget -= swarm * 0.35;
      delay = Math.max(4, 7 - (n - 20) * 0.1);
    }
    return { name: ENDLESS_NAMES[n % ENDLESS_NAMES.length], groups: groups };
  };
})();
