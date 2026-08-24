// ============================================================
// Wrapsville HQ — logika halaman admin
// Bicara ke API PHP (folder /api) memakai token sesi.
// ============================================================
(function () {
  "use strict";

  var API = window.WS_API_BASE || "";

  // ---------- state ----------
  var token       = sessionStorage.getItem("wsAdminToken") || "";
  var username    = sessionStorage.getItem("wsAdminUser") || "";
  var currentView = "dashboard";
  var dashTimer   = null;
  var ordersCache = [];   // hasil filter terakhir (untuk export Excel)
  var lastFilterLabel = "semua";
  var stokCache   = [];
  var invCache    = [];

  var LEVEL_LABEL = { ori: "Ori", "1": "Lv 1", "2": "Lv 2", "3": "Lv 3" };

  // ---------- helper umum ----------
  function $(id) { return document.getElementById(id); }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function rupiah(n) {
    return "Rp " + new Intl.NumberFormat("id-ID").format(Math.round(Number(n) || 0));
  }

  function angka(n) {
    var v = Number(n) || 0;
    return v % 1 === 0 ? new Intl.NumberFormat("id-ID").format(v) : String(v);
  }

  function parseWaktu(s) {
    return new Date(String(s).replace(" ", "T"));
  }

  function fmtWaktu(s) {
    var d = parseWaktu(s);
    if (isNaN(d.getTime())) return String(s);
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "numeric", year: "numeric" }) +
      " " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }

  function fmtJam(s) {
    var d = parseWaktu(s);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }

  // 6281234 / 81234 -> 081234 (samakan gaya sheet rekap)
  function rapikanWA(v) {
    var digits = String(v || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.indexOf("62") === 0) digits = "0" + digits.substring(2);
    else if (digits.charAt(0) !== "0") digits = "0" + digits;
    return digits;
  }

  var toastTimer = null;
  function toast(msg, isError) {
    var el = $("toast");
    el.textContent = msg;
    el.className = "toast" + (isError ? " error" : "");
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  // ---------- API ----------
  // api("admin/stok.php", {action:"update", id:3, stok:5}) -> POST
  // api("admin/dashboard.php")                             -> GET
  function api(path, postData) {
    var opts = { headers: {} };
    if (token) opts.headers["Authorization"] = "Bearer " + token;
    if (postData) {
      var body = new URLSearchParams();
      Object.keys(postData).forEach(function (k) {
        if (postData[k] !== undefined && postData[k] !== null) body.append(k, postData[k]);
      });
      opts.method = "POST";
      opts.body = body;
    }
    return fetch(API + "api/" + path, opts)
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data && data.status === "unauthorized") {
          forceLogin();
          throw new Error(data.message || "Sesi habis.");
        }
        if (data && data.status === "error") {
          throw new Error(data.message || "Terjadi kesalahan server.");
        }
        return data;
      });
  }

  // ---------- login / logout ----------
  function forceLogin() {
    token = "";
    username = "";
    sessionStorage.removeItem("wsAdminToken");
    sessionStorage.removeItem("wsAdminUser");
    stopDashPolling();
    $("appShell").hidden = true;
    $("loginScreen").style.display = "flex";
  }

  function showApp() {
    $("loginScreen").style.display = "none";
    $("appShell").hidden = false;
    $("userName").textContent = username || "admin";
    switchView("dashboard");
  }

  $("loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = $("loginBtn");
    btn.disabled = true;
    btn.textContent = "Memeriksa...";
    $("loginError").hidden = true;

    api("admin/login.php", {
      username: $("loginUser").value.trim(),
      password: $("loginPass").value
    }).then(function (data) {
      token = data.token;
      username = data.username;
      sessionStorage.setItem("wsAdminToken", token);
      sessionStorage.setItem("wsAdminUser", username);
      $("loginPass").value = "";
      showApp();
    }).catch(function (err) {
      var el = $("loginError");
      el.textContent = err.message || "Login gagal.";
      el.hidden = false;
    }).finally(function () {
      btn.disabled = false;
      btn.textContent = "Masuk";
    });
  });

  $("logoutBtn").addEventListener("click", function () {
    api("admin/logout.php", {}).catch(function () {});
    forceLogin();
  });

  // ---------- navigasi view ----------
  function switchView(view) {
    currentView = view;
    document.querySelectorAll(".nav-btn").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.view === view);
    });
    document.querySelectorAll(".view").forEach(function (section) {
      section.hidden = section.id !== "view-" + view;
    });

    stopDashPolling();
    if (view === "dashboard") {
      loadDashboard();
      startDashPolling();
    } else if (view === "pelanggan") {
      loadOrders();
    } else if (view === "stock") {
      loadStok();
      loadInventaris();
    }
  }

  document.querySelectorAll(".nav-btn").forEach(function (btn) {
    btn.addEventListener("click", function () { switchView(btn.dataset.view); });
  });
  document.querySelectorAll("[data-goto]").forEach(function (btn) {
    btn.addEventListener("click", function () { switchView(btn.dataset.goto); });
  });

  // ---------- modal ----------
  var modalOnOk = null;

  function openModal(title, bodyHTML, okText, onOk) {
    $("modalTitle").textContent = title;
    $("modalBody").innerHTML = bodyHTML;
    $("modalOk").textContent = okText || "OK";
    modalOnOk = onOk;
    $("modalOverlay").hidden = false;
    var firstInput = $("modalBody").querySelector("input, select");
    if (firstInput) firstInput.focus();
  }

  function closeModal() {
    $("modalOverlay").hidden = true;
    modalOnOk = null;
  }

  $("modalCancel").addEventListener("click", closeModal);
  $("modalOverlay").addEventListener("click", function (e) {
    if (e.target === $("modalOverlay")) closeModal();
  });
  $("modalOk").addEventListener("click", function () {
    if (!modalOnOk) { closeModal(); return; }
    // onOk return false = jangan tutup (validasi gagal)
    Promise.resolve(modalOnOk()).then(function (keepOpen) {
      if (keepOpen !== false) closeModal();
    });
  });

  function confirmModal(title, text, okText) {
    return new Promise(function (resolve) {
      openModal(title, '<p class="modal-text">' + esc(text) + "</p>", okText || "Ya", function () {
        resolve(true);
      });
      var cancel = function () {
        resolve(false);
        $("modalCancel").removeEventListener("click", cancel);
      };
      $("modalCancel").addEventListener("click", cancel);
    });
  }

  // ============================================================
  // DASHBOARD
  // ============================================================
  function startDashPolling() {
    dashTimer = setInterval(function () {
      if (document.visibilityState === "visible" && currentView === "dashboard") {
        loadDashboard(true);
      }
    }, 30000);
  }
  function stopDashPolling() {
    if (dashTimer) { clearInterval(dashTimer); dashTimer = null; }
  }

  $("dashRefresh").addEventListener("click", function () { loadDashboard(); });

  function loadDashboard(silent) {
    if (!silent) $("dashRefresh").textContent = "↻ Memuat...";
    api("admin/dashboard.php").then(function (data) {
      renderDashboard(data);
    }).catch(function (err) {
      toast(err.message, true);
    }).finally(function () {
      $("dashRefresh").textContent = "↻ Refresh";
    });
  }

  function renderDashboard(data) {
    var po = data.po;

    $("dashDate").textContent = new Date().toLocaleDateString("id-ID", {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    });

    // --- kontrol PO ---
    var isOpen = po.status_order === "open";
    var pill = $("poPill");
    pill.textContent = isOpen ? "OPEN" : "CLOSED";
    pill.className = "po-pill " + (isOpen ? "open" : "closed");

    var toggleBtn = $("poToggleBtn");
    toggleBtn.disabled = false;
    toggleBtn.textContent = isOpen ? "Tutup PO Sekarang" : "Buka PO Sekarang";
    toggleBtn.dataset.next = isOpen ? "closed" : "open";

    var hint;
    if (!isOpen) {
      hint = "Customer diarahkan ke halaman closed order.";
    } else if (po.sisa <= 0) {
      hint = "Kuota hari ini PENUH — website otomatis menutup order walau status masih OPEN.";
    } else {
      hint = "Sisa kuota hari ini: " + po.sisa + " pcs. Perubahan terasa di web customer maksimal 30 detik.";
    }
    $("poHint").textContent = hint;

    var batasInput = $("batasInput");
    if (document.activeElement !== batasInput) batasInput.value = po.batas;

    var pct = po.batas > 0 ? Math.min(100, Math.round(po.terpakai / po.batas * 100)) : 0;
    $("poProgressBar").style.width = pct + "%";
    $("poProgressText").textContent = "Terpakai " + po.terpakai + " dari " + po.batas + " pcs (" + pct + "%)";

    // --- stat cards ---
    $("statPcs").textContent = data.today.pcs + " pcs";
    $("statOrders").textContent = data.today.orders + " order masuk hari ini";
    $("statRevToday").textContent = rupiah(data.today.harga);
    $("statRevAll").textContent = rupiah(data.all_time.harga);
    $("statOrdersAll").textContent = data.all_time.orders + " order · " + data.all_time.pcs + " pcs sepanjang waktu";

    // --- alert stok ---
    var alertHTML = "";
    if (!data.stock_alerts.length) {
      alertHTML = '<div class="empty-note ok">🟢 Semua stok aman</div>';
    } else {
      data.stock_alerts.forEach(function (item) {
        var habis = Number(item.stok) <= 0;
        alertHTML +=
          '<div class="alert-row">' +
            '<div class="grow">' +
              '<span class="alert-name">' + esc(item.nama) + "</span> " +
              '<span class="alert-cat">' + esc(item.kategori) + "</span>" +
            "</div>" +
            '<span class="alert-qty">' + angka(item.stok) + " " + esc(item.satuan) + "</span>" +
            '<span class="chip ' + (habis ? "chip-habis" : "chip-hampir") + '">' +
              (habis ? "HABIS" : "HAMPIR HABIS") + "</span>" +
          "</div>";
      });
    }
    $("stockAlertList").innerHTML = alertHTML;

    // --- top pelanggan ---
    $("topYear").textContent = "· " + new Date().getFullYear();
    var topHTML = "";
    if (!data.top_customers.length) {
      topHTML = '<div class="empty-note">Belum ada pelanggan tahun ini.</div>';
    } else {
      var medals = ["🥇", "🥈", "🥉"];
      data.top_customers.forEach(function (customer, i) {
        topHTML +=
          '<div class="top-row">' +
            '<span class="top-rank">' + (medals[i] || (i + 1) + ".") + "</span>" +
            '<div class="grow">' +
              '<div class="top-name">' + esc(customer.nama) + "</div>" +
              '<div class="top-wa">' + esc(rapikanWA(customer.whatsapp)) + "</div>" +
            "</div>" +
            '<div class="top-meta">' +
              '<span class="top-orders">' + customer.jumlah_order + "× order</span>" +
              '<span class="top-spend">' + rupiah(customer.total_belanja) + "</span>" +
            "</div>" +
          "</div>";
      });
    }
    $("topCustomerList").innerHTML = topHTML;

    // --- order hari ini ---
    var rows = "";
    if (!data.today_orders.length) {
      rows = '<tr><td colspan="5"><div class="empty-note">Belum ada order hari ini.</div></td></tr>';
    } else {
      data.today_orders.forEach(function (order) {
        rows +=
          "<tr>" +
            "<td>" + fmtJam(order.waktu_order) + "</td>" +
            '<td class="cell-strong">' + esc(order.nama) + "</td>" +
            "<td>" + pesananHTML(order) + "</td>" +
            "<td>" + kirimBadge(order.opsi_pengiriman) + "</td>" +
            '<td class="t-right cell-strong">' + rupiah(order.total_harga) + "</td>" +
          "</tr>";
      });
    }
    $("todayOrdersBody").innerHTML = rows;
  }

  // toggle open/closed (dengan konfirmasi)
  $("poToggleBtn").addEventListener("click", function () {
    var next = this.dataset.next;
    var teks = next === "closed"
      ? "Tutup PO sekarang? Customer yang sedang memesan akan diarahkan ke halaman closed order."
      : "Buka PO sekarang? Customer langsung bisa memesan di website.";
    confirmModal(next === "closed" ? "Tutup PO?" : "Buka PO?", teks,
      next === "closed" ? "Ya, Tutup" : "Ya, Buka"
    ).then(function (ok) {
      if (!ok) return;
      api("admin/config.php", { status_order: next }).then(function () {
        toast(next === "closed" ? "PO ditutup ✓" : "PO dibuka ✓");
        loadDashboard(true);
      }).catch(function (err) { toast(err.message, true); });
    });
  });

  $("batasSave").addEventListener("click", function () {
    var value = parseInt($("batasInput").value, 10);
    if (isNaN(value) || value < 0) { toast("Isi angka batas yang valid.", true); return; }
    api("admin/config.php", { batas_stok: value }).then(function () {
      toast("Batas PO disimpan ✓");
      loadDashboard(true);
    }).catch(function (err) { toast(err.message, true); });
  });

  // ---------- render bantuan order ----------
  function pesananHTML(order) {
    var lines = order.items.map(function (item) {
      var label = item.nama + (item.level === "ori" ? " Ori" : " " + (LEVEL_LABEL[item.level] || item.level));
      return '<div class="pesanan-line">• ' + esc(label) + " (" + item.qty + ")</div>";
    });
    if (order.sauce_qty > 0) {
      lines.push('<div class="pesanan-line cell-sub">+ Additional Sauce (' + order.sauce_qty + ")</div>");
    }
    return lines.join("");
  }

  function pesananTeks(order) {
    var lines = order.items.map(function (item) {
      var label = item.nama + (item.level === "ori" ? " Ori" : " " + (LEVEL_LABEL[item.level] || item.level));
      return "• " + label + " (" + item.qty + ")";
    });
    return lines.join("\n");
  }

  // Path lokal ("uploads/bukti/x.jpg") diberi prefix API;
  // URL lama dari Google Drive (hasil import riwayat) dipakai apa adanya.
  function buktiUrl(path) {
    if (!path) return "";
    return /^https?:\/\//i.test(path) ? path : API + path;
  }

  function kirimBadge(opsi) {
    var n = String(opsi || "").toLowerCase();
    var cls = "b-lain";
    if (n.indexOf("ojek") === 0) cls = "b-ojek";
    else if (n.indexOf("ambil") === 0) cls = "b-cod";
    else if (n.indexOf("self") === 0) cls = "b-self";
    return '<span class="badge-kirim ' + cls + '">' + esc(opsi || "-") + "</span>";
  }

  // ============================================================
  // DATA PELANGGAN
  // ============================================================
  $("filterMode").addEventListener("change", function () {
    var mode = this.value;
    $("filterDate").hidden  = mode !== "date";
    $("filterMonth").hidden = mode !== "month";
    $("filterYear").hidden  = mode !== "year";
  });

  $("filterApply").addEventListener("click", function () { loadOrders(); });

  function currentFilter() {
    var mode = $("filterMode").value;
    if (mode === "date"  && $("filterDate").value)  return { q: "date="  + $("filterDate").value,  label: $("filterDate").value };
    if (mode === "month" && $("filterMonth").value) return { q: "month=" + $("filterMonth").value, label: $("filterMonth").value };
    if (mode === "year"  && $("filterYear").value)  return { q: "year="  + $("filterYear").value,  label: $("filterYear").value };
    if (mode === "all") return { q: "", label: "semua" };
    return null;
  }

  function loadOrders() {
    var filter = currentFilter();
    if (!filter) { toast("Isi dulu tanggal/bulan/tahun filternya.", true); return; }
    lastFilterLabel = filter.label;

    $("ordersBody").innerHTML =
      '<tr><td colspan="11"><div class="empty-note">Memuat data…</div></td></tr>';

    api("admin/orders.php" + (filter.q ? "?" + filter.q : "")).then(function (data) {
      ordersCache = data.orders;
      renderOrders(data);
    }).catch(function (err) {
      toast(err.message, true);
      $("ordersBody").innerHTML =
        '<tr><td colspan="11"><div class="empty-note">Gagal memuat data.</div></td></tr>';
    });
  }

  function renderOrders(data) {
    $("filterSummary").innerHTML =
      "Menampilkan <b>" + data.summary.orders + " order</b> · <b>" +
      data.summary.pcs + " pcs</b> · total <b>" + rupiah(data.summary.harga) + "</b>";

    if (!data.orders.length) {
      $("ordersBody").innerHTML =
        '<tr><td colspan="11"><div class="empty-note">Tidak ada order pada periode ini.</div></td></tr>';
      return;
    }

    var rows = "";
    data.orders.forEach(function (order) {
      var alamat = order.alamat && order.alamat !== "-"
        ? (/^https?:\/\//i.test(order.alamat)
            ? '<a class="cell-link" href="' + esc(order.alamat) + '" target="_blank" rel="noopener">Buka Maps</a>'
            : esc(order.alamat))
        : '<span class="cell-sub">-</span>';

      var bukti = order.bukti_path
        ? '<a class="cell-link" href="' + esc(buktiUrl(order.bukti_path)) + '" target="_blank" rel="noopener">Lihat</a>'
        : '<span class="cell-sub">-</span>';

      rows +=
        "<tr>" +
          "<td>" + fmtWaktu(order.waktu_order) + "</td>" +
          '<td class="cell-strong">' + esc(order.nama) + "</td>" +
          "<td>" + esc(rapikanWA(order.whatsapp)) + "</td>" +
          "<td>" + pesananHTML(order) + "</td>" +
          '<td class="t-center">' + (order.sauce_qty > 0 ? order.sauce_qty : '<span class="cell-sub">-</span>') + "</td>" +
          '<td class="t-center">' + order.total_pcs + "</td>" +
          '<td class="t-right cell-strong">' + rupiah(order.total_harga) + "</td>" +
          "<td>" + kirimBadge(order.opsi_pengiriman) + "</td>" +
          "<td>" + alamat + "</td>" +
          "<td>" + (order.catatan ? esc(order.catatan) : '<span class="cell-sub">-</span>') + "</td>" +
          "<td>" + bukti + "</td>" +
        "</tr>";
    });
    $("ordersBody").innerHTML = rows;
  }

  // ---------- export Excel ----------
  $("exportExcel").addEventListener("click", function () {
    if (!ordersCache.length) { toast("Tidak ada data untuk di-download. Terapkan filter dulu.", true); return; }

    var header = ["Waktu Order", "Nama", "No. WhatsApp", "Pesanan", "Additional Sauce",
                  "Total (pcs)", "Total Harga", "Pengiriman", "Alamat", "Catatan", "Bukti Transfer"];

    // ordersCache sudah diurutkan server: Ojek Online -> Ambil Sendiri (COD) -> Self Pick Up
    var rows = ordersCache.map(function (order) {
      return [
        fmtWaktu(order.waktu_order),
        order.nama,
        rapikanWA(order.whatsapp),
        pesananTeks(order),
        order.sauce_qty > 0 ? order.sauce_qty : "",
        order.total_pcs,
        rupiah(order.total_harga),
        order.opsi_pengiriman,
        order.alamat || "-",
        order.catatan || "",
        buktiUrl(order.bukti_path)
      ];
    });

    var ws = XLSX.utils.aoa_to_sheet([header].concat(rows));
    ws["!cols"] = [
      { wch: 16 }, { wch: 18 }, { wch: 15 }, { wch: 30 }, { wch: 14 },
      { wch: 10 }, { wch: 12 }, { wch: 20 }, { wch: 34 }, { wch: 22 }, { wch: 40 }
    ];
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rekap Pesanan");
    XLSX.writeFile(wb, "Wrapsville_Pesanan_" + lastFilterLabel.replace(/[^0-9a-zA-Z-]/g, "_") + ".xlsx");
  });

  // ============================================================
  // DATA STOCK — tab
  // ============================================================
  var activeTab = "bahan";

  document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      activeTab = btn.dataset.tab;
      document.querySelectorAll(".tab-btn").forEach(function (b) {
        b.classList.toggle("active", b === btn);
      });
      $("tab-bahan").hidden = activeTab !== "bahan";
      $("tab-inventaris").hidden = activeTab !== "inventaris";
      $("addItemBtn").textContent = activeTab === "bahan" ? "+ Tambah Bahan" : "+ Tambah Alat";
    });
  });

  $("addItemBtn").addEventListener("click", function () {
    if (activeTab === "bahan") openAddBahan();
    else openAddAlat();
  });

  // ---------- STOK BAHAN ----------
  function statusBahan(item) {
    var stok = Number(item.stok), reorder = Number(item.reorder_point), beli = Number(item.jml_beli_saran);
    if (reorder === 0 && beli === 0) return { label: "—", cls: "chip-muted", title: "Beli harian / tidak dipantau" };
    if (stok <= 0)       return { label: "HABIS", cls: "chip-habis" };
    if (stok <= reorder) return { label: "HAMPIR HABIS", cls: "chip-hampir" };
    return { label: "AMAN", cls: "chip-aman" };
  }

  function loadStok() {
    api("admin/stok.php").then(function (data) {
      stokCache = data.stok;
      renderStok();
    }).catch(function (err) { toast(err.message, true); });
  }

  function renderStok() {
    var byKategori = {};
    var urutan = [];
    stokCache.forEach(function (item) {
      if (!byKategori[item.kategori]) { byKategori[item.kategori] = []; urutan.push(item.kategori); }
      byKategori[item.kategori].push(item);
    });

    var html = "";
    urutan.forEach(function (kategori) {
      var rows = "";
      byKategori[kategori].forEach(function (item) {
        var status = statusBahan(item);
        rows +=
          '<tr data-id="' + item.id + '">' +
            '<td class="cell-strong">' + esc(item.nama) + "</td>" +
            '<td><input type="number" step="any" min="0" class="inline-num stok-input" value="' + item.stok + '"></td>' +
            "<td>" + esc(item.satuan) + "</td>" +
            '<td class="t-center">' + angka(item.reorder_point) + "</td>" +
            '<td class="t-center">' + angka(item.jml_beli_saran) + "</td>" +
            '<td><span class="chip ' + status.cls + '"' +
              (status.title ? ' title="' + esc(status.title) + '"' : "") + ">" + status.label + "</span></td>" +
            '<td><input type="text" class="inline-text catatan-input" placeholder="—" value="' + esc(item.catatan || "") + '"></td>' +
            '<td><button class="btn-del del-stok" title="Hapus bahan">✕</button></td>' +
          "</tr>";
      });

      html +=
        '<div class="card">' +
          '<div class="kategori-title">' + esc(kategori) + "</div>" +
          '<div class="table-wrap"><table class="adm-table">' +
            "<thead><tr><th>Bahan</th><th>Stok</th><th>Satuan</th>" +
            '<th class="t-center">Reorder Point</th><th class="t-center">Beli Saran</th>' +
            "<th>Status</th><th>Catatan</th><th></th></tr></thead>" +
            "<tbody>" + rows + "</tbody>" +
          "</table></div>" +
        "</div>";
    });

    if (!html) html = '<div class="card"><div class="empty-note">Belum ada bahan. Klik "+ Tambah Bahan".</div></div>';
    $("tab-bahan").innerHTML = html;

    // listener inline edit
    $("tab-bahan").querySelectorAll(".stok-input").forEach(function (input) {
      input.addEventListener("change", function () {
        var id = this.closest("tr").dataset.id;
        var value = parseFloat(this.value);
        if (isNaN(value) || value < 0) { toast("Angka stok tidak valid.", true); renderStok(); return; }
        api("admin/stok.php", { action: "update", id: id, stok: value }).then(function (data) {
          stokCache = data.stok;
          renderStok();
          toast("Stok tersimpan ✓");
        }).catch(function (err) { toast(err.message, true); });
      });
    });
    $("tab-bahan").querySelectorAll(".catatan-input").forEach(function (input) {
      input.addEventListener("change", function () {
        var id = this.closest("tr").dataset.id;
        api("admin/stok.php", { action: "update", id: id, catatan: this.value.trim() }).then(function (data) {
          stokCache = data.stok;
          toast("Catatan tersimpan ✓");
        }).catch(function (err) { toast(err.message, true); });
      });
    });
    $("tab-bahan").querySelectorAll(".del-stok").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var row = this.closest("tr");
        var id = row.dataset.id;
        var nama = row.querySelector(".cell-strong").textContent;
        confirmModal("Hapus Bahan?", 'Hapus "' + nama + '" dari daftar stok? Tindakan ini tidak bisa dibatalkan.', "Ya, Hapus")
          .then(function (ok) {
            if (!ok) return;
            api("admin/stok.php", { action: "delete", id: id }).then(function (data) {
              stokCache = data.stok;
              renderStok();
              toast("Bahan dihapus ✓");
            }).catch(function (err) { toast(err.message, true); });
          });
      });
    });
  }

  function openAddBahan() {
    var kategoriList = [];
    stokCache.forEach(function (item) {
      if (kategoriList.indexOf(item.kategori) === -1) kategoriList.push(item.kategori);
    });
    var options = kategoriList.map(function (k) { return '<option value="' + esc(k) + '">'; }).join("");

    openModal("Tambah Bahan Baru",
      '<div class="form-grid">' +
        '<div class="full"><label>Nama Bahan</label><input id="fNama" placeholder="mis. Saus Keju"></div>' +
        '<div><label>Kategori</label><input id="fKategori" list="dlKategori" placeholder="pilih / ketik baru">' +
          '<datalist id="dlKategori">' + options + "</datalist></div>" +
        '<div><label>Satuan</label><input id="fSatuan" list="dlSatuan" placeholder="gram / pcs / ml">' +
          '<datalist id="dlSatuan"><option value="gram"><option value="pcs"><option value="ml">' +
          '<option value="kg"><option value="sealed"><option value="btl"></datalist></div>' +
        '<div><label>Stok Saat Ini</label><input id="fStok" type="number" step="any" min="0" value="0"></div>' +
        '<div><label>Reorder Point</label><input id="fReorder" type="number" step="any" min="0" value="0"></div>' +
        '<div><label>Jml Beli Saran</label><input id="fBeli" type="number" step="any" min="0" value="0"></div>' +
        '<div><label>Catatan</label><input id="fCatatan" placeholder="opsional"></div>' +
      "</div>",
      "Simpan Bahan",
      function () {
        var nama = $("fNama").value.trim();
        var kategori = $("fKategori").value.trim();
        var satuan = $("fSatuan").value.trim();
        if (!nama || !kategori || !satuan) { toast("Nama, kategori, dan satuan wajib diisi.", true); return false; }
        return api("admin/stok.php", {
          action: "add", nama: nama, kategori: kategori, satuan: satuan,
          stok: $("fStok").value || 0,
          reorder_point: $("fReorder").value || 0,
          jml_beli_saran: $("fBeli").value || 0,
          catatan: $("fCatatan").value.trim()
        }).then(function (data) {
          stokCache = data.stok;
          renderStok();
          toast("Bahan ditambahkan ✓");
        }).catch(function (err) { toast(err.message, true); return false; });
      }
    );
  }

  // ---------- INVENTARIS ----------
  function loadInventaris() {
    api("admin/inventaris.php").then(function (data) {
      invCache = data.inventaris;
      renderInventaris();
    }).catch(function (err) { toast(err.message, true); });
  }

  function renderInventaris() {
    var rows = "";
    if (!invCache.length) {
      rows = '<tr><td colspan="8"><div class="empty-note">Belum ada alat. Klik "+ Tambah Alat".</div></td></tr>';
    } else {
      invCache.forEach(function (alat) {
        var rusak = alat.kondisi === "TIDAK BAIK";
        rows +=
          '<tr data-id="' + alat.id + '">' +
            '<td class="cell-strong">' + esc(alat.nama) + "</td>" +
            "<td>" + esc(alat.kategori) + "</td>" +
            '<td class="t-center">' + alat.qty + "</td>" +
            '<td class="t-right">' + rupiah(alat.harga_unit) + "</td>" +
            "<td>" + esc(alat.tanggal_beli || "-") + "</td>" +
            "<td>" +
              '<span class="kondisi-toggle">' +
                '<button class="set-baik' + (!rusak ? " on-baik" : "") + '">BAIK</button>' +
                '<button class="set-rusak' + (rusak ? " on-rusak" : "") + '">TIDAK BAIK</button>' +
              "</span>" +
            "</td>" +
            '<td><input type="text" class="inline-text inv-catatan" placeholder="' +
              (rusak ? "tulis kenapa tidak baik…" : "—") + '" value="' + esc(alat.catatan || "") + '"' +
              (rusak ? "" : " disabled") + "></td>" +
            '<td><button class="btn-del del-inv" title="Hapus alat">✕</button></td>' +
          "</tr>";
      });
    }
    $("invBody").innerHTML = rows;

    $("invBody").querySelectorAll(".set-baik").forEach(function (btn) {
      btn.addEventListener("click", function () {
        updateKondisi(this.closest("tr").dataset.id, "BAIK");
      });
    });
    $("invBody").querySelectorAll(".set-rusak").forEach(function (btn) {
      btn.addEventListener("click", function () {
        updateKondisi(this.closest("tr").dataset.id, "TIDAK BAIK");
      });
    });
    $("invBody").querySelectorAll(".inv-catatan").forEach(function (input) {
      input.addEventListener("change", function () {
        var id = this.closest("tr").dataset.id;
        api("admin/inventaris.php", { action: "update", id: id, catatan: this.value.trim() }).then(function (data) {
          invCache = data.inventaris;
          toast("Catatan tersimpan ✓");
        }).catch(function (err) { toast(err.message, true); });
      });
    });
    $("invBody").querySelectorAll(".del-inv").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var row = this.closest("tr");
        var id = row.dataset.id;
        var nama = row.querySelector(".cell-strong").textContent;
        confirmModal("Hapus Alat?", 'Hapus "' + nama + '" dari inventaris? Tindakan ini tidak bisa dibatalkan.', "Ya, Hapus")
          .then(function (ok) {
            if (!ok) return;
            api("admin/inventaris.php", { action: "delete", id: id }).then(function (data) {
              invCache = data.inventaris;
              renderInventaris();
              toast("Alat dihapus ✓");
            }).catch(function (err) { toast(err.message, true); });
          });
      });
    });
  }

  function updateKondisi(id, kondisi) {
    api("admin/inventaris.php", { action: "update", id: id, kondisi: kondisi }).then(function (data) {
      invCache = data.inventaris;
      renderInventaris();
      if (kondisi === "TIDAK BAIK") {
        toast("Ditandai TIDAK BAIK — isi catatannya ya");
        var row = $("invBody").querySelector('tr[data-id="' + id + '"] .inv-catatan');
        if (row) row.focus();
      } else {
        toast("Ditandai BAIK ✓");
      }
    }).catch(function (err) { toast(err.message, true); });
  }

  function openAddAlat() {
    var kategoriList = [];
    invCache.forEach(function (alat) {
      if (kategoriList.indexOf(alat.kategori) === -1) kategoriList.push(alat.kategori);
    });
    var options = kategoriList.map(function (k) { return '<option value="' + esc(k) + '">'; }).join("");

    openModal("Tambah Alat Baru",
      '<div class="form-grid">' +
        '<div class="full"><label>Nama Alat</label><input id="fNama" placeholder="mis. Rice Cooker"></div>' +
        '<div><label>Kategori</label><input id="fKategori" list="dlKategori" placeholder="pilih / ketik baru">' +
          '<datalist id="dlKategori">' + options + "</datalist></div>" +
        '<div><label>Qty</label><input id="fQty" type="number" min="1" value="1"></div>' +
        '<div><label>Harga Unit (Rp)</label><input id="fHarga" type="number" min="0" value="0"></div>' +
        '<div><label>Tanggal Beli</label><input id="fTanggal" placeholder="mis. Agustus 2026"></div>' +
        '<div class="full"><label>Catatan</label><input id="fCatatan" placeholder="opsional"></div>' +
      "</div>",
      "Simpan Alat",
      function () {
        var nama = $("fNama").value.trim();
        var kategori = $("fKategori").value.trim();
        if (!nama || !kategori) { toast("Nama dan kategori wajib diisi.", true); return false; }
        return api("admin/inventaris.php", {
          action: "add", nama: nama, kategori: kategori,
          qty: $("fQty").value || 1,
          harga_unit: $("fHarga").value || 0,
          tanggal_beli: $("fTanggal").value.trim(),
          catatan: $("fCatatan").value.trim()
        }).then(function (data) {
          invCache = data.inventaris;
          renderInventaris();
          toast("Alat ditambahkan ✓");
        }).catch(function (err) { toast(err.message, true); return false; });
      }
    );
  }

  // ============================================================
  // init
  // ============================================================
  // default filter pelanggan = hari ini
  $("filterDate").value = new Date().toISOString().slice(0, 10);

  if (token) {
    showApp();
  } else {
    forceLogin();
  }
})();
