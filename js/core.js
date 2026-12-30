/* Shared maths helpers. */
(function () {
  "use strict";
  var PH = (window.PH = window.PH || {});

  PH.TAU = Math.PI * 2;

  PH.clamp = function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  PH.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  /* Shortest signed angle from a to b. */
  PH.angDiff = function (a, b) {
    var d = (b - a) % PH.TAU;
    if (d > Math.PI) d -= PH.TAU;
    if (d < -Math.PI) d += PH.TAU;
    return d;
  };

  PH.turnTo = function (a, b, maxStep) {
    var d = PH.angDiff(a, b);
    return a + PH.clamp(d, -maxStep, maxStep);
  };

  /* Seedable generator, so a run can be replayed exactly. */
  PH.rng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  PH.formatScore = function (n) {
    return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  };
})();
