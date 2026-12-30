/* Saved records and settings. Every access is guarded: storage may be blocked. */
(function () {
  "use strict";
  var PH = window.PH;
  var KEY = "perihive.save.v1";

  function defaults() {
    return {
      best: 0, bestWave: 0, bestMult: 1, kills: 0, runs: 0, wins: 0, unlocked: 1, startWave: 1,
      muted: false, music: true, autoFire: false, assist: true, calm: null
    };
  }

  function load() {
    var data = defaults();
    try {
      var raw = window.localStorage.getItem(KEY);
      var saved = raw ? JSON.parse(raw) : null;
      if (saved && typeof saved === "object") {
        Object.keys(data).forEach(function (k) {
          var ok = k === "calm" ? saved[k] === null || typeof saved[k] === "boolean" : typeof saved[k] === typeof data[k];
          if (ok && (typeof saved[k] !== "number" || isFinite(saved[k]))) data[k] = saved[k];
        });
      }
    } catch (err) {
      return defaults();
    }
    if (PH.CHECKPOINTS.indexOf(data.startWave) < 0 || data.startWave > data.unlocked) data.startWave = 1;
    return data;
  }

  PH.save = {
    data: load(),
    store: function () {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(PH.save.data));
      } catch (err) {
        return false;
      }
      return true;
    }
  };
})();
