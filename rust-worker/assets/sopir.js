/* Istana Block — Aplikasi Sopir thin client script (zero framework dependencies) */
(function () {
  "use strict";

  // 1. Login tabs (PIN / Email)
  var tabBar = document.querySelector("[data-login-tabs]");
  if (tabBar) {
    var btns = tabBar.querySelectorAll("button[data-tab]");
    var panels = document.querySelectorAll("[data-tab-panel]");
    var activate = function (name) {
      btns.forEach(function (b) {
        b.setAttribute("aria-selected", b.getAttribute("data-tab") === name ? "true" : "false");
      });
      panels.forEach(function (p) {
        p.classList.toggle("is-hidden", p.getAttribute("data-tab-panel") !== name);
      });
    };
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        activate(b.getAttribute("data-tab"));
      });
    });
  }

  // 2. Numeric-only PIN inputs & show/hide toggle
  document.querySelectorAll("input[data-pin]").forEach(function (el) {
    el.addEventListener("input", function () {
      el.value = el.value.replace(/\D/g, "").slice(0, 6);
    });
  });

  document.querySelectorAll("button[data-toggle-secret]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-toggle-secret");
      var inp = document.getElementById(id);
      if (!inp) return;
      var show = inp.type === "password";
      inp.type = show ? "text" : "password";
      btn.setAttribute("aria-pressed", show ? "true" : "false");
      btn.textContent = show ? "Sembunyikan" : "Lihat";
    });
  });

  // 3. Anti double-submit lock
  document.querySelectorAll("form[data-submit-lock]").forEach(function (form) {
    form.addEventListener("submit", function () {
      var btn = form.querySelector('button[type="submit"]');
      if (!btn || btn.disabled) return;
      var pending = btn.getAttribute("data-pending");
      if (pending) btn.textContent = pending;
      btn.disabled = true;
    });
  });

  // 4. Photo preview
  document.querySelectorAll("input[data-proof-input]").forEach(function (inp) {
    inp.addEventListener("change", function () {
      var previewId = inp.getAttribute("data-proof-preview");
      var img = previewId ? document.getElementById(previewId) : null;
      if (!img) return;
      var f = inp.files && inp.files[0];
      if (!f) {
        img.classList.add("is-hidden");
        img.removeAttribute("src");
        return;
      }
      img.src = URL.createObjectURL(f);
      img.classList.remove("is-hidden");
    });
  });

  // 5. GPS LocationShare -> POST /api/lacak/hp
  var locBox = document.querySelector("[data-loc-share]");
  if (locBox) {
    var chk = locBox.querySelector("input[type='checkbox']");
    var msg = locBox.querySelector("[data-loc-msg]");
    var watchId = null;
    var lastSent = 0;

    var sendFix = function (pos) {
      var now = Date.now();
      if (now - lastSent < 15000) return;
      var c = pos.coords;
      if (c.accuracy && c.accuracy > 300) {
        if (msg) msg.textContent = "Sinyal GPS belum akurat (" + Math.round(c.accuracy) + " m), menunggu…";
        return;
      }
      lastSent = now;
      fetch("/api/lacak/hp", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lat: c.latitude,
          lng: c.longitude,
          speed: c.speed,
          heading: c.heading,
          accuracy: c.accuracy,
          at: Math.floor((pos.timestamp || now) / 1000)
        })
      })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!msg) return;
          if (d && d.ok) {
            var t = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
            msg.textContent = "Lokasi terkirim ke kantor · " + t;
          } else {
            msg.textContent = (d && d.error) || "Gagal mengirim lokasi.";
          }
        })
        .catch(function () {
          if (msg) msg.textContent = "Koneksi terputus, mencoba lagi otomatis…";
        });
    };

    var stopWatch = function () {
      if (watchId != null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      locBox.classList.remove("is-on");
      if (msg) msg.textContent = "Berbagi lokasi dimatikan.";
    };

    var startWatch = function () {
      if (!navigator.geolocation) {
        if (msg) msg.textContent = "Perangkat ini tidak mendukung GPS.";
        return;
      }
      locBox.classList.add("is-on");
      if (msg) msg.textContent = "Menunggu sinyal GPS…";
      watchId = navigator.geolocation.watchPosition(
        sendFix,
        function (err) {
          if (msg) msg.textContent = err.code === 1 ? "Izin lokasi ditolak. Aktifkan GPS di pengaturan browser." : "Mencari sinyal GPS…";
        },
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
      );
    };

    if (chk) {
      var saved = null;
      try { saved = localStorage.getItem("ib_loc_share"); } catch (_) {}
      chk.checked = saved !== "off";
      if (chk.checked) startWatch();
      chk.addEventListener("change", function () {
        try { localStorage.setItem("ib_loc_share", chk.checked ? "on" : "off"); } catch (_) {}
        if (chk.checked) startWatch(); else stopWatch();
      });
    }
  }

  // 6. Auto-refresh 30s (tidak mengganggu saat sopir mengetik/memilih foto)
  var ar = document.querySelector("[data-auto-refresh]");
  if (ar) {
    var sec = parseInt(ar.getAttribute("data-auto-refresh") || "30", 10);
    if (sec >= 10) {
      setInterval(function () {
        if (document.hidden) return;
        var active = document.activeElement;
        if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) return;
        var hasFile = false;
        document.querySelectorAll('input[type="file"]').forEach(function (f) {
          if (f.files && f.files.length > 0) hasFile = true;
        });
        if (!hasFile) window.location.reload();
      }, sec * 1000);
    }
  }

  // 7. Optional Web Push probe (bekerja penuh saat bersama Next.js /api/ops/push)
  var pushEl = document.querySelector("[data-push-toggle]");
  if (pushEl) {
    var statusEl = pushEl.querySelector("[data-push-status]");
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      if (statusEl) statusEl.textContent = "Browser ini belum mendukung notifikasi push.";
    } else {
      fetch("/api/ops/push", { credentials: "same-origin" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!statusEl) return;
          if (d && d.publicKey) {
            statusEl.textContent = "Layanan notifikasi push siap digunakan.";
          } else {
            statusEl.textContent = "Notifikasi push belum diaktifkan di server ini.";
          }
        })
        .catch(function () {
          if (statusEl) statusEl.textContent = "Notifikasi push tidak tersedia di mode uji mandiri.";
        });
    }
  }
})();
