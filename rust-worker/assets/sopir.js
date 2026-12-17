/* Istana Block — Aplikasi Sopir thin client script (paritas 1:1 dengan komponen klien Next.js) */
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

  // 2. Numeric-only PIN inputs, pin-toggle ("Lihat"/"Sembunyikan"), & PasswordInput eye toggle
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

  var EYE_OPEN =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.7 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.2 3.2M6.6 6.6C3.7 8.5 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20"/></svg>';

  document.querySelectorAll("button[data-toggle-eye]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-toggle-eye");
      var inp = document.getElementById(id);
      if (!inp) return;
      var show = inp.type === "password";
      inp.type = show ? "text" : "password";
      var lbl = show ? "Sembunyikan password" : "Lihat password";
      btn.setAttribute("aria-pressed", show ? "true" : "false");
      btn.setAttribute("aria-label", lbl);
      btn.setAttribute("title", lbl);
      btn.innerHTML = show ? EYE_OFF : EYE_OPEN;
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

  // 4. ProofInput: client-side auto-compress <= 1600 px JPEG (0.82) + preview (paritas ProofInput.tsx)
  var MAX_SIDE = 1600;
  document.querySelectorAll("input[data-proof-input]").forEach(function (inp) {
    inp.addEventListener("change", async function () {
      var field = inp.closest("[data-proof-field]");
      var previewId = inp.getAttribute("data-proof-preview");
      var img = previewId ? document.getElementById(previewId) : null;
      var btnTxt = field ? field.querySelector("[data-proof-btn-text]") : null;
      var nameEl = field ? field.querySelector("[data-proof-name]") : null;
      var busyEl = field ? field.querySelector("[data-proof-busy]") : null;
      var file = inp.files && inp.files[0];

      if (!file || !file.type || file.type.indexOf("image/") !== 0) {
        if (img) {
          img.classList.add("is-hidden");
          img.removeAttribute("src");
        }
        if (btnTxt) btnTxt.textContent = "Ambil foto";
        if (nameEl) nameEl.classList.remove("is-hidden");
        return;
      }

      if (busyEl) busyEl.classList.remove("is-hidden");
      try {
        if (typeof createImageBitmap === "function" && typeof DataTransfer === "function") {
          var bmp = await createImageBitmap(file);
          var scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
          var canvas = document.createElement("canvas");
          canvas.width = Math.round(bmp.width * scale);
          canvas.height = Math.round(bmp.height * scale);
          var ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
            var blob = await new Promise(function (resolve) {
              canvas.toBlob(resolve, "image/jpeg", 0.82);
            });
            if (blob && blob.size < file.size) {
              var dt = new DataTransfer();
              var jpgName = file.name.replace(/\.\w+$/, "") + ".jpg";
              dt.items.add(new File([blob], jpgName, { type: "image/jpeg" }));
              inp.files = dt.files;
            }
          }
          if (bmp.close) bmp.close();
        }
      } catch (_) {
        // Fallback: browser lama tanpa createImageBitmap/DataTransfer kirim file asli.
      } finally {
        if (busyEl) busyEl.classList.add("is-hidden");
      }

      var finalFile = (inp.files && inp.files[0]) || file;
      if (img) {
        img.src = URL.createObjectURL(finalFile);
        img.classList.remove("is-hidden");
      }
      if (btnTxt) btnTxt.textContent = "Ambil ulang foto";
      if (nameEl) nameEl.classList.add("is-hidden");
    });
  });

  // 5. LocationShare 1:1 (default OFF, sessionStorage "ib-share-loc", Wake Lock, 10s + 30s heartbeat, d.stop)
  var locBox = document.querySelector("[data-loc-share]");
  if (locBox) {
    var SEND_EVERY = 10000;
    var chk = locBox.querySelector("input[type='checkbox']");
    var msgEl = locBox.querySelector("[data-loc-msg]");
    var watchId = null;
    var timerId = null;
    var latestPos = null;
    var sentFix = null;
    var sentAt = 0;
    var sending = false;
    var wakeLock = null;

    var setMsg = function (text) {
      if (!msgEl) return;
      msgEl.textContent = text || "";
      msgEl.classList.toggle("is-hidden", !text);
    };

    var stopShare = function (keepMsg) {
      if (timerId != null) {
        clearInterval(timerId);
        timerId = null;
      }
      if (watchId != null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      latestPos = null;
      sentFix = null;
      if (wakeLock && wakeLock.release) {
        wakeLock.release().catch(function () {});
        wakeLock = null;
      }
      locBox.classList.remove("is-on");
      try {
        sessionStorage.setItem("ib-share-loc", "0");
      } catch (_) {}
      if (!keepMsg) setMsg("");
    };

    var sendLatest = async function () {
      var pos = latestPos;
      if (!pos || sending) return;
      var fresh = sentFix === pos;
      if (fresh && Date.now() - sentAt < 30000) return;
      sending = true;
      try {
        sentAt = Date.now();
        var r = await fetch("/api/lacak/hp", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            speed: fresh ? 0 : pos.coords.speed,
            heading: pos.coords.heading,
            accuracy: pos.coords.accuracy,
            at: fresh ? Date.now() : pos.timestamp,
          }),
        });
        sentFix = pos;
        var d = await r.json().catch(function () {
          return { ok: false };
        });
        if (!chk || !chk.checked) return;
        if (d && d.stop) {
          setMsg(d.error || "Berbagi lokasi berhenti.");
          chk.checked = false;
          stopShare(true);
          return;
        }
        var t = new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        if (d && d.ok) {
          setMsg(d.note || "Lokasi terkirim " + t + " · akurasi ± " + Math.round(pos.coords.accuracy) + " m");
        } else {
          setMsg((d && d.error) || "Gagal mengirim lokasi.");
        }
      } catch (_) {
        if (chk && chk.checked) setMsg("Sinyal internet lemah; lokasi dicoba lagi otomatis.");
      } finally {
        sending = false;
      }
    };

    var startShare = function () {
      if (!("geolocation" in navigator)) {
        setMsg("HP ini tidak mendukung lokasi.");
        if (chk) chk.checked = false;
        stopShare(true);
        return;
      }
      try {
        sessionStorage.setItem("ib-share-loc", "1");
      } catch (_) {}
      locBox.classList.add("is-on");
      setMsg("Mencari sinyal GPS…");
      if (navigator.wakeLock && navigator.wakeLock.request) {
        navigator.wakeLock
          .request("screen")
          .then(function (w) {
            wakeLock = w;
          })
          .catch(function () {});
      }
      watchId = navigator.geolocation.watchPosition(
        function (pos) {
          var first = latestPos === null;
          latestPos = pos;
          if (first) void sendLatest();
        },
        function (err) {
          var denied = err && err.code === 1;
          setMsg(
            denied
              ? "Izin lokasi ditolak. Izinkan lokasi untuk situs ini di pengaturan browser."
              : "Lokasi belum didapat. Pastikan GPS HP menyala."
          );
          if (denied && chk) {
            chk.checked = false;
            stopShare(true);
          }
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 60000 }
      );
      timerId = setInterval(function () {
        void sendLatest();
      }, SEND_EVERY);
    };

    if (chk) {
      var savedOn = false;
      try {
        savedOn = sessionStorage.getItem("ib-share-loc") === "1";
      } catch (_) {}
      chk.checked = savedOn;
      if (savedOn) startShare();
      chk.addEventListener("change", function () {
        if (chk.checked) startShare();
        else stopShare(false);
      });
    }
  }

  // 6. Auto-refresh 30s (jeda jika tab sembunyi, user mengetik, memilih foto, atau lightbox terbuka)
  var ar = document.querySelector("[data-auto-refresh]");
  if (ar) {
    var sec = parseInt(ar.getAttribute("data-auto-refresh") || "30", 10);
    if (sec >= 10) {
      setInterval(function () {
        if (document.hidden) return;
        if (document.querySelector("dialog.ib-lightbox[open]")) return;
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

  // 7. PWA InstallApp 1:1 (paritas src/components/pwa/InstallApp.tsx)
  var installHost = document.querySelector("[data-install-app]");
  if (installHost) {
    var scope = installHost.getAttribute("data-scope") || "/sopir";
    var installLabel = installHost.getAttribute("data-label") || "Pasang aplikasi Sopir";
    var standalone =
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      navigator.standalone === true;

    if (!standalone) {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw-app.js", { scope: scope }).catch(function () {});
      }
      var isIos =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      var deferredPrompt = null;
      var helpOpen = false;

      var renderInstall = function () {
        installHost.innerHTML = "";
        if (!deferredPrompt && !isIos) return;
        var wrap = document.createElement("div");
        wrap.className = "pwa-install-wrap";
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "pwa-install-btn";
        btn.textContent = "⬇ " + installLabel;
        btn.addEventListener("click", async function () {
          if (deferredPrompt) {
            await deferredPrompt.prompt();
            await deferredPrompt.userChoice;
            deferredPrompt = null;
            renderInstall();
          } else {
            helpOpen = !helpOpen;
            renderInstall();
          }
        });
        wrap.appendChild(btn);
        if (helpOpen) {
          var help = document.createElement("span");
          help.className = "pwa-install-help";
          help.innerHTML =
            "Di Safari: ketuk tombol <b>Bagikan</b> (kotak berpanah) lalu pilih <b>Tambah ke Layar Utama</b>.";
          wrap.appendChild(help);
        }
        installHost.appendChild(wrap);
      };

      window.addEventListener("beforeinstallprompt", function (e) {
        e.preventDefault();
        deferredPrompt = e;
        renderInstall();
      });
      window.addEventListener("appinstalled", function () {
        deferredPrompt = null;
        installHost.innerHTML = "";
      });
      if (isIos) renderInstall();
    }
  }

  // 8. PushToggle 1:1 (paritas src/components/ops/push/PushToggle.tsx)
  var pushHost = document.querySelector("[data-push-toggle]");
  if (pushHost) {
    var PUSH_SCOPE = "/operasional/";
    var PUSH_API = "/api/ops/push";
    var pushDesc =
      pushHost.getAttribute("data-description") ||
      "Aktifkan agar pengingat dan pemberitahuan muncul di perangkat ini.";

    var pushSupported =
      "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

    var keyToBytes = function (value) {
      var pad = "=".repeat((4 - (value.length % 4)) % 4);
      var b64 = (value + pad).replace(/-/g, "+").replace(/_/g, "/");
      var raw = window.atob(b64);
      var out = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
      return out;
    };

    var bufToB64Url = function (buf) {
      if (!buf) return "";
      var bytes = new Uint8Array(buf);
      var bin = "";
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return window.btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    };

    var pushCall = async function (method, url, body) {
      var res = await fetch(url || PUSH_API, {
        method: method,
        credentials: "same-origin",
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      var data = await res.json().catch(function () {
        return {};
      });
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || "Permintaan gagal.");
      }
      return data;
    };

    var getSub = async function () {
      var reg = await navigator.serviceWorker.getRegistration(PUSH_SCOPE);
      return reg ? reg.pushManager.getSubscription() : null;
    };

    var pState = {
      phase: "memuat",
      publicKey: "",
      permission: "default",
      active: false,
      busy: false,
      msg: null,
    };

    var renderPush = function () {
      pushHost.innerHTML = "";
      if (pState.phase === "memuat") return;
      if (pState.phase === "tidak") {
        var pNo = document.createElement("p");
        pNo.className = "alert alert-warn";
        pNo.style.fontWeight = "500";
        pNo.textContent =
          "Notifikasi belum tersedia di browser ini. Di Android pakai Chrome; di iPhone pasang aplikasi ke layar utama dulu.";
        pushHost.appendChild(pNo);
        return;
      }
      if (pState.phase === "kosong") {
        var pEmpty = document.createElement("p");
        pEmpty.className = "alert alert-warn";
        pEmpty.style.fontWeight = "500";
        pEmpty.textContent = "Notifikasi belum dikonfigurasi di server (kunci VAPID belum dipasang).";
        pushHost.appendChild(pEmpty);
        return;
      }

      var denied = pState.permission === "denied";
      var box = document.createElement("div");
      box.className = "alert " + (pState.active ? "alert-ok" : "alert-warn");
      box.style.cssText =
        "display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;font-weight:500";

      var statusSpan = document.createElement("span");
      statusSpan.setAttribute("role", "status");
      statusSpan.textContent = pState.active
        ? "Notifikasi aktif di perangkat ini."
        : denied
          ? "Notifikasi diblokir di browser ini. Izinkan lewat pengaturan situs."
          : pushDesc;
      box.appendChild(statusSpan);

      var actions = document.createElement("span");
      actions.style.cssText = "display:flex;flex-wrap:wrap;gap:8px";

      if (pState.active) {
        var bTest = document.createElement("button");
        bTest.type = "button";
        bTest.className = "btn btn-ghost btn-sm";
        bTest.disabled = pState.busy;
        bTest.textContent = "Kirim tes";
        bTest.addEventListener("click", async function () {
          pState.busy = true;
          pState.msg = null;
          renderPush();
          try {
            var res = await pushCall("POST", PUSH_API + "?test=1");
            pState.msg = res.sent
              ? { tone: "ok", text: "Tes terkirim. Cek notifikasi di perangkat ini." }
              : { tone: "error", text: "Belum ada perangkat aktif untuk akun ini." };
          } catch (err) {
            pState.msg = { tone: "error", text: (err && err.message) || "Gagal mengirim tes." };
          } finally {
            pState.busy = false;
            renderPush();
          }
        });
        actions.appendChild(bTest);

        var bOff = document.createElement("button");
        bOff.type = "button";
        bOff.className = "btn btn-ghost btn-sm";
        bOff.disabled = pState.busy;
        bOff.textContent = "Matikan";
        bOff.addEventListener("click", async function () {
          pState.busy = true;
          pState.msg = null;
          renderPush();
          try {
            var sub = await getSub();
            if (sub) {
              await pushCall("DELETE", PUSH_API, { endpoint: sub.endpoint });
              await sub.unsubscribe();
            }
            pState.active = false;
            pState.msg = { tone: "ok", text: "Notifikasi di perangkat ini dimatikan." };
          } catch (err) {
            pState.msg = { tone: "error", text: (err && err.message) || "Gagal mematikan notifikasi." };
          } finally {
            pState.busy = false;
            renderPush();
          }
        });
        actions.appendChild(bOff);
      } else if (!denied) {
        var bOn = document.createElement("button");
        bOn.type = "button";
        bOn.className = "btn btn-blue btn-sm";
        bOn.disabled = pState.busy;
        if (pState.busy) bOn.setAttribute("aria-busy", "true");
        bOn.textContent = pState.busy ? "Memproses…" : "Aktifkan notifikasi";
        bOn.addEventListener("click", async function () {
          pState.busy = true;
          pState.msg = null;
          renderPush();
          try {
            var next = await Notification.requestPermission();
            pState.permission = next;
            if (next !== "granted") {
              throw new Error("Izin notifikasi belum diberikan. Buka pengaturan browser untuk mengizinkannya.");
            }
            await navigator.serviceWorker.register("/sw.js", { scope: PUSH_SCOPE });
            var reg = await navigator.serviceWorker.ready;
            var sub = await reg.pushManager.getSubscription();
            if (!sub) {
              sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: keyToBytes(pState.publicKey),
              });
            }
            await pushCall("POST", PUSH_API, {
              endpoint: sub.endpoint,
              p256dh: bufToB64Url(sub.getKey("p256dh")),
              auth: bufToB64Url(sub.getKey("auth")),
              userAgent: navigator.userAgent,
            });
            pState.active = true;
            pState.msg = { tone: "ok", text: "Notifikasi aktif di perangkat ini." };
          } catch (err) {
            pState.msg = { tone: "error", text: (err && err.message) || "Gagal mengaktifkan notifikasi." };
          } finally {
            pState.busy = false;
            renderPush();
          }
        });
        actions.appendChild(bOn);
      }

      box.appendChild(actions);

      if (pState.msg) {
        var mEl = document.createElement("span");
        mEl.setAttribute("role", pState.msg.tone === "error" ? "alert" : "status");
        mEl.className = pState.msg.tone === "error" ? "text-bahaya" : "text-sukses";
        mEl.style.cssText = "flex-basis:100%;font-size:13.5px";
        mEl.textContent = pState.msg.text;
        box.appendChild(mEl);
      }

      pushHost.appendChild(box);
    };

    (async function () {
      if (!pushSupported) {
        pState.phase = "tidak";
        renderPush();
        return;
      }
      pState.permission = Notification.permission;
      try {
        var d = await pushCall("GET");
        if (!d.publicKey) {
          pState.phase = "kosong";
        } else {
          pState.publicKey = d.publicKey;
          pState.phase = "siap";
          pState.active = Boolean(await getSub());
        }
      } catch (_) {
        pState.phase = "kosong";
      }
      renderPush();
    })();
  }

  // 9. ImageLightbox 1:1 (native <dialog class="ib-lightbox">, paritas src/components/ImageLightbox.tsx)
  var galleries = document.querySelectorAll("[data-lightbox-gallery]");
  if (galleries.length > 0) {
    var lbDialog = null;
    var lbItems = [];
    var lbIdx = 0;

    var ensureDialog = function () {
      if (lbDialog) return lbDialog;
      lbDialog = document.createElement("dialog");
      lbDialog.className = "ib-lightbox";
      lbDialog.innerHTML =
        '<div class="ib-lightbox-stage">' +
        '  <div class="ib-lightbox-top">' +
        '    <span class="ib-lightbox-count" aria-live="polite" data-lb-count></span>' +
        '    <button type="button" class="ib-lightbox-close" aria-label="Tutup pratinjau" data-lb-close>×</button>' +
        "  </div>" +
        '  <div class="ib-lightbox-frame">' +
        '    <button type="button" class="ib-lightbox-nav is-prev" aria-label="Foto sebelumnya" data-lb-prev>‹</button>' +
        '    <img decoding="async" data-lb-img>' +
        '    <button type="button" class="ib-lightbox-nav is-next" aria-label="Foto berikutnya" data-lb-next>›</button>' +
        "  </div>" +
        '  <p class="ib-lightbox-cap" data-lb-cap></p>' +
        "</div>";
      document.body.appendChild(lbDialog);

      lbDialog.addEventListener("click", function (e) {
        if (e.target === lbDialog) lbDialog.close();
      });
      lbDialog.querySelector("[data-lb-close]").addEventListener("click", function () {
        lbDialog.close();
      });
      lbDialog.querySelector("[data-lb-prev]").addEventListener("click", function () {
        if (lbItems.length > 1) showAt((lbIdx - 1 + lbItems.length) % lbItems.length);
      });
      lbDialog.querySelector("[data-lb-next]").addEventListener("click", function () {
        if (lbItems.length > 1) showAt((lbIdx + 1) % lbItems.length);
      });
      window.addEventListener("keydown", function (e) {
        if (!lbDialog || !lbDialog.open || lbItems.length <= 1) return;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          showAt((lbIdx - 1 + lbItems.length) % lbItems.length);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          showAt((lbIdx + 1) % lbItems.length);
        }
      });
      return lbDialog;
    };

    var showAt = function (idx) {
      var d = ensureDialog();
      lbIdx = idx;
      var item = lbItems[lbIdx];
      if (!item) return;
      var total = lbItems.length;
      var cap = item.caption || item.alt || "";
      d.setAttribute("aria-label", cap || "Pratinjau gambar");
      var img = d.querySelector("[data-lb-img]");
      img.src = item.src;
      img.alt = item.alt || cap || "Foto";

      var cnt = d.querySelector("[data-lb-count]");
      cnt.textContent = total > 1 ? lbIdx + 1 + " / " + total : "";
      cnt.style.visibility = total > 1 ? "visible" : "hidden";

      d.querySelector("[data-lb-prev]").style.display = total > 1 ? "" : "none";
      d.querySelector("[data-lb-next]").style.display = total > 1 ? "" : "none";

      var capEl = d.querySelector("[data-lb-cap]");
      capEl.textContent = cap;
      capEl.style.display = cap ? "" : "none";

      if (!d.open) d.showModal();
    };

    galleries.forEach(function (g) {
      var buttons = Array.prototype.slice.call(g.querySelectorAll("button[data-lb-src]"));
      var items = buttons.map(function (b) {
        return {
          src: b.getAttribute("data-lb-src") || "",
          alt: b.getAttribute("data-lb-alt") || "",
          caption: b.getAttribute("data-lb-caption") || "",
        };
      });
      buttons.forEach(function (b, idx) {
        b.addEventListener("click", function () {
          lbItems = items;
          showAt(idx);
        });
      });
    });
  }

  // 10. TrackMap 1:1 untuk /kiriman/:token (Leaflet self-hosted, paritas TrackMap.tsx)
  var mapEl = document.querySelector("[data-track-map]");
  if (mapEl && window.L) {
    var L = window.L;
    var parseOptNum = function (attr) {
      var v = mapEl.getAttribute(attr);
      if (v === null || v === "") return null;
      var n = Number(v);
      return Number.isFinite(n) ? n : null;
    };
    var lat = parseOptNum("data-lat");
    var lng = parseOptNum("data-lng");
    var destLat = parseOptNum("data-dest-lat");
    var destLng = parseOptNum("data-dest-lng");
    var plate = (mapEl.getAttribute("data-plate") || "Truk").replace(/[<>&"]/g, "");

    var m = L.map(mapEl, { zoomControl: true, attributionControl: true, scrollWheelZoom: false }).setView([-6.5569, 107.4431], 11);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
    var pts = [];
    if (lat !== null && lng !== null) {
      pts.push([lat, lng]);
      var icon = L.divIcon({
        className: "",
        html: '<div class="truck-pin is-bergerak is-sel"><span class="dot"></span><b>' + plate + "</b></div>",
        iconSize: [0, 0],
      });
      L.marker([lat, lng], { icon: icon, title: "Posisi terakhir " + plate }).addTo(m);
    }
    if (destLat !== null && destLng !== null) {
      pts.push([destLat, destLng]);
      L.circleMarker([destLat, destLng], {
        radius: 8,
        color: "#d63f12",
        weight: 3,
        fillColor: "#fff",
        fillOpacity: 1,
      })
        .bindTooltip("Tujuan")
        .addTo(m);
    }
    if (pts.length === 1) m.setView(pts[0], 14);
    else if (pts.length > 1) m.fitBounds(L.latLngBounds(pts).pad(0.25));
  }

  // 11. Portal /internal/pengguna: toggle jenis akun (Lapangan vs Kantor), DriverSelect, Confirm, Copy Secret, UserSignature
  var newUserForm = document.querySelector("[data-new-user-form]");
  if (newUserForm) {
    var radios = newUserForm.querySelectorAll("input[data-new-user-kind]");
    var syncKind = function (kind) {
      newUserForm.querySelectorAll("[data-kind-opt]").forEach(function (lbl) {
        lbl.classList.toggle("is-on", lbl.getAttribute("data-kind-opt") === kind);
      });
      newUserForm.querySelectorAll("[data-kind-panel]").forEach(function (panel) {
        var active = panel.getAttribute("data-kind-panel") === kind;
        panel.classList.toggle("is-hidden", !active);
        panel.querySelectorAll("input, select").forEach(function (inp) {
          inp.disabled = !active;
        });
      });
      var nameInp = newUserForm.querySelector("[data-nu-name]");
      if (nameInp) {
        nameInp.placeholder = kind === "lapangan" ? "mis. Yayan (gudang)" : "mis. Rina (keuangan)";
      }
      newUserForm.querySelectorAll("[data-role-item]").forEach(function (lbl) {
        var isOffice = lbl.getAttribute("data-role-item") === "office";
        var hide = kind === "lapangan" && isOffice;
        lbl.classList.toggle("is-hidden", hide);
        var cb = lbl.querySelector("input[type='checkbox']");
        if (cb) {
          cb.disabled = hide;
          cb.checked = false;
        }
      });
      var drvWrap = newUserForm.querySelector("[data-driver-select-wrap]");
      if (drvWrap) {
        drvWrap.classList.add("is-hidden");
        var sel = drvWrap.querySelector("select");
        if (sel) {
          sel.disabled = true;
          sel.required = false;
        }
      }
    };
    radios.forEach(function (r) {
      r.addEventListener("change", function () {
        if (r.checked) syncKind(r.value);
      });
    });
  }

  document.querySelectorAll("form[data-role-form]").forEach(function (form) {
    var sopirCb = form.querySelector('input[data-role-cb="sopir"]');
    var drvWrap = form.querySelector("[data-driver-select-wrap]");
    if (!sopirCb || !drvWrap) return;
    var sel = drvWrap.querySelector("select");
    var syncDrv = function () {
      var show = sopirCb.checked && !sopirCb.disabled;
      drvWrap.classList.toggle("is-hidden", !show);
      if (sel) {
        sel.disabled = !show;
        sel.required = show;
      }
    };
    sopirCb.addEventListener("change", syncDrv);
    syncDrv();
  });

  document.querySelectorAll("form[data-confirm]").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      var msg = form.getAttribute("data-confirm");
      if (msg && !window.confirm(msg)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  });

  document.querySelectorAll("button[data-copy-secret]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var val = btn.getAttribute("data-copy-secret") || "";
      if (!val || !navigator.clipboard) return;
      navigator.clipboard.writeText(val).then(function () {
        var orig = btn.textContent;
        btn.textContent = "Tersalin ✓";
        setTimeout(function () {
          btn.textContent = orig;
        }, 2000);
      }).catch(function () {});
    });
  });

  // UserSignature 1:1 (foto hapus latar putih + kanvas gambar pointer)
  var cleanSignaturePhoto = function (file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var scale = Math.min(1, 900 / Math.max(img.width, img.height));
          var w = Math.round(img.width * scale);
          var h = Math.round(img.height * scale);
          var c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          var ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          var d = ctx.getImageData(0, 0, w, h);
          var x0 = w, y0 = h, x1 = 0, y1 = 0;
          for (var y = 0; y < h; y++) {
            for (var x = 0; x < w; x++) {
              var i = (y * w + x) * 4;
              var lum = 0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2];
              var a = lum > 200 ? 0 : lum > 150 ? Math.round(((200 - lum) / 50) * 255) : 255;
              d.data[i + 3] = Math.min(d.data[i + 3], a);
              if (a > 40) {
                if (x < x0) x0 = x;
                if (y < y0) y0 = y;
                if (x > x1) x1 = x;
                if (y > y1) y1 = y;
              }
            }
          }
          ctx.putImageData(d, 0, 0);
          if (x1 <= x0 || y1 <= y0) {
            reject(new Error("Tidak ada goresan tanda tangan di foto."));
            return;
          }
          var pad = 6;
          var cx = Math.max(0, x0 - pad);
          var cy = Math.max(0, y0 - pad);
          var cw = Math.min(w, x1 + pad) - cx;
          var ch = Math.min(h, y1 + pad) - cy;
          var out = document.createElement("canvas");
          out.width = cw;
          out.height = ch;
          out.getContext("2d").drawImage(c, cx, cy, cw, ch, 0, 0, cw, ch);
          resolve(out.toDataURL("image/png"));
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Foto tidak bisa dibaca."));
      };
      img.src = url;
    });
  };

  document.querySelectorAll("[data-sig-widget]").forEach(function (widget) {
    var modeBtns = widget.querySelectorAll("button[data-sig-mode]");
    var fotoPanel = widget.querySelector('[data-sig-panel="foto"]');
    var drawPanel = widget.querySelector('[data-sig-panel="gambar"]');
    var dataInp = widget.querySelector("[data-sig-data]");
    var fileInp = widget.querySelector("[data-sig-file]");
    var canvas = widget.querySelector("[data-sig-canvas]");
    var preview = widget.querySelector("[data-sig-preview]");
    var errEl = widget.querySelector("[data-sig-err]");
    var clearBtn = widget.querySelector("[data-sig-clear]");
    var drawing = false;
    var canvasReady = false;

    var initCanvas = function () {
      if (!canvas) return;
      var ratio = window.devicePixelRatio || 1;
      var cw = canvas.clientWidth || 320;
      var ch = canvas.clientHeight || 140;
      canvas.width = cw * ratio;
      canvas.height = ch * ratio;
      var ctx = canvas.getContext("2d");
      ctx.scale(ratio, ratio);
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0b2a6f";
      canvasReady = true;
    };

    var setErr = function (text) {
      if (!errEl) return;
      errEl.textContent = text || "";
      errEl.classList.toggle("is-hidden", !text);
    };

    modeBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var m = btn.getAttribute("data-sig-mode");
        modeBtns.forEach(function (b) {
          b.classList.toggle("is-on", b === btn);
        });
        if (fotoPanel) fotoPanel.classList.toggle("is-hidden", m !== "foto");
        if (drawPanel) drawPanel.classList.toggle("is-hidden", m !== "gambar");
        if (clearBtn) clearBtn.classList.toggle("is-hidden", m !== "gambar");
        if (preview) preview.classList.add("is-hidden");
        if (dataInp) dataInp.value = "";
        setErr("");
        if (m === "gambar") initCanvas();
      });
    });

    if (fileInp) {
      fileInp.addEventListener("change", function () {
        setErr("");
        if (dataInp) dataInp.value = "";
        if (preview) preview.classList.add("is-hidden");
        var f = fileInp.files && fileInp.files[0];
        if (!f) return;
        cleanSignaturePhoto(f)
          .then(function (png) {
            if (dataInp) dataInp.value = png;
            if (preview) {
              preview.src = png;
              preview.classList.remove("is-hidden");
            }
          })
          .catch(function (err) {
            setErr((err && err.message) || "Foto tidak bisa dibaca.");
          });
      });
    }

    if (canvas) {
      var getPt = function (e) {
        var r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      canvas.addEventListener("pointerdown", function (e) {
        if (!canvasReady) initCanvas();
        canvas.setPointerCapture(e.pointerId);
        drawing = true;
        var ctx = canvas.getContext("2d");
        var p = getPt(e);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
      });
      canvas.addEventListener("pointermove", function (e) {
        if (!drawing) return;
        var ctx = canvas.getContext("2d");
        var p = getPt(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      });
      canvas.addEventListener("pointerup", function () {
        if (!drawing) return;
        drawing = false;
        if (dataInp) dataInp.value = canvas.toDataURL("image/png");
      });
    }

    if (clearBtn && canvas) {
      clearBtn.addEventListener("click", function () {
        canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
        if (dataInp) dataInp.value = "";
      });
    }
  });
})();
