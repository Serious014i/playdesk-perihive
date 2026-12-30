/*
 * Ad bridge to the host page. Outside a host frame it reports "standalone" at
 * once. Inside one, a timeout guarantees the game never waits forever.
 */
(function () {
  "use strict";
  var PH = window.PH;
  var LIMIT = { interstitial: 20000, rewarded: 40000 };
  var pending = null;
  var late = null;
  var count = 0;

  var embedded = false;
  try {
    embedded = window.parent !== window;
  } catch (err) {
    embedded = true;
  }

  function settle(status) {
    var job = pending;
    if (!job) return;
    pending = null;
    window.clearTimeout(job.timer);
    job.done(status);
  }

  function receive(event) {
    if (!embedded || event.source !== window.parent) return;
    var data = event.data;
    if (!data || data.type !== "playdesk:ad-result") return;
    var status = data.status === "completed" || data.status === "skipped" ? data.status : "unavailable";
    if (pending && data.requestId === pending.id) {
      settle(status);
    } else if (late && data.requestId === late.id) {
      /* An ad that finished after the timeout still earns its reward. */
      var job = late;
      late = null;
      if (status === "completed" && job.onLate) job.onLate();
    }
  }
  window.addEventListener("message", receive);

  PH.ads = {
    embedded: embedded,
    limit: LIMIT,
    busy: function () {
      return pending !== null;
    },
    cancel: function () {
      settle("skipped");
    },
    /* done(status): "completed" | "skipped" | "unavailable" | "timeout" | "standalone" */
    request: function (placement, reason, done, onLate) {
      if (pending) return;
      late = null;
      if (!embedded) {
        done("standalone");
        return;
      }
      count += 1;
      var job = { id: "perihive-" + Date.now().toString(36) + "-" + count, done: done, onLate: onLate, timer: 0 };
      pending = job;
      job.timer = window.setTimeout(function () {
        if (placement === "rewarded") late = job;
        settle("timeout");
      }, LIMIT[placement]);
      try {
        window.parent.postMessage({ type: "playdesk:ad-break", requestId: job.id, placement: placement, reason: reason }, "*");
      } catch (err) {
        settle("unavailable");
      }
    }
  };
})();
