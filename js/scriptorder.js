// ===== Konfirmasi WhatsApp ke Admin =====
var ADMIN_WA_NUMBER = "6285726611421";
var BULAN_ID = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];

function formatBatchDate(date) {
    if (!date || isNaN(date.getTime())) return null;
    return date.getDate() + " " + BULAN_ID[date.getMonth()];
}

// PO ini H+1 — batch selalu besok dari tanggal order dibuat.
function getBatchDate() {
    var d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
}

function buildWaMessage(nama, opsiPengiriman, date, menuLines) {
    var lines = [];
    lines.push("Hi minwraps, aku udah order nih🌯");
    lines.push("");
    var batchDate = formatBatchDate(date);
    if (batchDate) lines.push("Batch tanggal " + batchDate + " ya kak");
    lines.push("");
    lines.push("Nama: " + (nama || "-"));
    lines.push("Opsi Pengiriman: " + (opsiPengiriman || "-"));
    lines.push("");
    lines.push("List Pesanan:");
    if (menuLines && menuLines.length > 0) {
        menuLines.forEach(function(item) { lines.push("• " + item.label + " : " + item.qty + " Pcs"); });
    } else {
        lines.push("• (tidak ada data menu)");
    }
    lines.push("");
    lines.push("Thankkuuu 🤍");
    return lines.join("\n");
}

document.addEventListener("DOMContentLoaded", () => {

    // cart: { "hot-classic-ori": 2, "hot-classic-1": 1, ... }
    let cart = {};
    let deliveryFee = 0;
    let sauceFee = 0;
    let sauceQty = 0;
    let totalItemsCount = 0;

    const form            = document.getElementById("orderForm");
    const totalPesananEl  = document.getElementById("totalPesanan");
    const totalHargaEl    = document.getElementById("totalHarga");
    const submitButton    = document.getElementById("submitButton");
    const buktiTransferInput = document.getElementById("buktiTransfer");
    const previewBuktiEl  = document.getElementById("previewBukti");
    const statusMessageEl = document.getElementById("statusMessage");

    const confirmModal      = document.getElementById("confirmModal");
    const modalSummaryEl    = document.getElementById("modalSummary");
    const modalCancelBtn    = document.getElementById("modalCancelBtn");
    const modalConfirmBtn   = document.getElementById("modalConfirmBtn");

    const requiredInputs = [
        document.getElementById("nama"),
        document.getElementById("whatsapp"),
        document.getElementById("alamat"),
        buktiTransferInput
    ];

    const levelLabels = { ori: "Ori", 1: "Level 1", 2: "Level 2", 3: "Level 3" };

    // -------------------------------------------------------
    // Setup tiap .menu-item
    // -------------------------------------------------------
    document.querySelectorAll(".menu-item").forEach(item => {
        const itemId   = item.dataset.itemId;
        const levelBtns = item.querySelectorAll(".level-btn");
        const rowsContainer = item.querySelector(".level-rows");

        levelBtns.forEach(btn => {
            btn.addEventListener("click", () => {
                const level   = btn.dataset.level;
                const cartKey = `${itemId}-${level}`;

                // Kalau baris sudah ada, abaikan
                if (rowsContainer.querySelector(`[data-cart-key="${cartKey}"]`)) return;

                // Disable tombol level ini
                btn.disabled = true;
                btn.classList.add("active");

                // Buat baris baru
                const row = document.createElement("div");
                row.className = "level-row";
                row.dataset.cartKey = cartKey;
                row.innerHTML = `
                    <span class="level-row-label">${levelLabels[level] || "Level " + level}</span>
                    <div class="level-row-right">
                        <div class="quantity-box">
                            <button type="button" class="quantity-btn" data-action="decrease">-</button>
                            <span class="quantity-display">0</span>
                            <button type="button" class="quantity-btn" data-action="increase">+</button>
                        </div>
                        <button type="button" class="remove-row-btn" title="Hapus">×</button>
                    </div>
                `;

                // Listener +/-
                row.querySelector("[data-action='increase']").addEventListener("click", () => {
                    cart[cartKey] = (cart[cartKey] || 0) + 1;
                    row.querySelector(".quantity-display").textContent = cart[cartKey];
                    updateSummary();
                });
                row.querySelector("[data-action='decrease']").addEventListener("click", () => {
                    if ((cart[cartKey] || 0) > 0) {
                        cart[cartKey]--;
                        row.querySelector(".quantity-display").textContent = cart[cartKey];
                        if (cart[cartKey] === 0) delete cart[cartKey];
                        updateSummary();
                    }
                });

                // Listener × hapus baris
                row.querySelector(".remove-row-btn").addEventListener("click", () => {
                    delete cart[cartKey];
                    row.remove();
                    // Re-enable tombol level
                    btn.disabled = false;
                    btn.classList.remove("active");
                    updateSummary();
                });

                rowsContainer.appendChild(row);
            });
        });
    });

    // -------------------------------------------------------
    // Delivery fee
    // -------------------------------------------------------
    document.querySelectorAll('input[name="opsiPengiriman"]').forEach(radio => {
        radio.addEventListener("change", (e) => {
            const label = e.target.closest(".delivery-option");
            deliveryFee = parseInt(label.dataset.fee || "0", 10);

            // Alamat cuma perlu diisi kalau pesanan diantar Ojek Online.
            // Self Pick Up & Ambil Sendiri (COD) = kolom alamat terkunci.
            const alamatInput = document.getElementById("alamat");
            const noAddressNeeded = e.target.value === "Self Pick Up" || e.target.value === "Ambil Sendiri (COD)";

            if (noAddressNeeded) {
                alamatInput.value = "";
                alamatInput.disabled = true;
                alamatInput.placeholder = "Tidak perlu alamat untuk opsi ini";
                alamatInput.classList.remove("input-error");
            } else {
                alamatInput.disabled = false;
                alamatInput.placeholder = "Masukan link maps alamat kamu";
            }

            updateSummary();
        });
    });

    // -------------------------------------------------------
    // Additional Sauce
    // -------------------------------------------------------
    document.getElementById("sauceDecrease").addEventListener("click", () => {
        if (sauceQty > 0) { sauceQty--; document.getElementById("sauceQtyDisplay").textContent = sauceQty; }
        sauceFee = sauceQty * 3000;
        updateSummary();
    });
    document.getElementById("sauceIncrease").addEventListener("click", () => {
        sauceQty++;
        document.getElementById("sauceQtyDisplay").textContent = sauceQty;
        sauceFee = sauceQty * 3000;
        updateSummary();
    });

    // -------------------------------------------------------
    // File preview
    // -------------------------------------------------------
    buktiTransferInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) { previewBuktiEl.style.display = "none"; return; }
        previewBuktiEl.src = URL.createObjectURL(file);
        previewBuktiEl.style.display = "block";
    });

    form.addEventListener("submit", handleFormSubmit);
    modalCancelBtn.addEventListener("click", hideConfirmModal);
    modalConfirmBtn.addEventListener("click", handleModalConfirm);

    // -------------------------------------------------------
    // updateSummary
    // -------------------------------------------------------
    function updateSummary() {
        let totalItems = 0;
        let menuPrice  = 0;

        for (const cartKey in cart) {
            const qty = cart[cartKey];
            if (!qty || qty <= 0) continue;
            totalItems += qty;

            // Cari price dari parent .menu-item
            const itemId     = cartKey.substring(0, cartKey.lastIndexOf("-"));
            const menuItemEl = document.querySelector(`.menu-item[data-item-id="${itemId}"]`);
            if (menuItemEl) {
                const price = parseInt(menuItemEl.dataset.price || "0", 10);
                menuPrice += price * qty;
            }
        }

        totalItemsCount = totalItems;

        const totalPrice = menuPrice + deliveryFee + sauceFee;

        totalPesananEl.textContent = `${totalItems} pcs`;
        totalHargaEl.textContent   = formatCurrency(totalPrice);
    }

    // cart key "hot-classic-1" -> { menu: "hot-classic", level: "1" }
    function itemsFromCart() {
        const items = [];
        for (const cartKey in cart) {
            const qty = cart[cartKey];
            if (!qty || qty <= 0) continue;
            items.push({
                menu:  cartKey.substring(0, cartKey.lastIndexOf("-")),
                level: cartKey.substring(cartKey.lastIndexOf("-") + 1),
                qty:   qty
            });
        }
        return items;
    }

    function formatCurrency(n) {
        return "Rp " + new Intl.NumberFormat("id-ID").format(n);
    }

    // -------------------------------------------------------
    // Submit
    // -------------------------------------------------------
    function getSelectedDelivery() {
        const checked = document.querySelector('input[name="opsiPengiriman"]:checked');
        return checked ? checked.value : null;
    }

    function saveOrderToSession() {
        const alamatSesi = document.getElementById("alamat");
        sessionStorage.setItem("wrapsvilleOrder", JSON.stringify({
            nama:              document.getElementById("nama").value,
            wa:                document.getElementById("whatsapp").value,
            alamat:            alamatSesi.disabled ? "-" : alamatSesi.value,
            catatan:           document.getElementById("catatan").value,
            opsiPengiriman:    getSelectedDelivery(),
            deliveryFee:       deliveryFee,
            additionalSauce:   sauceQty > 0,
            additionalSauceQty: sauceQty,
            total:             totalHargaEl.textContent,
            menu:              { ...cart },
            timestamp:         new Date().toISOString()
        }));
    }

    function setButtonLoading(isLoading) {
        submitButton.disabled    = isLoading;
        submitButton.textContent = isLoading ? "Mengirim..." : "Kirim Pesanan";
        submitButton.style.opacity = isLoading ? "0.7" : "1";
        submitButton.style.cursor  = isLoading ? "not-allowed" : "pointer";
    }

    // -------------------------------------------------------
    // Modal konfirmasi
    // -------------------------------------------------------
    let pendingWaWindow = null; // tab WA yang dibuka blank saat user klik confirm

    function buildMenuListLines() {
        const lines = [];
        for (const cartKey in cart) {
            const qty = cart[cartKey];
            if (!qty || qty <= 0) continue;
            const itemId = cartKey.substring(0, cartKey.lastIndexOf("-"));
            const level  = cartKey.substring(cartKey.lastIndexOf("-") + 1);
            const menuItemEl = document.querySelector(`.menu-item[data-item-id="${itemId}"]`);
            const namaMenu = menuItemEl ? menuItemEl.querySelector("h3").textContent : itemId;
            lines.push({ label: `${namaMenu} – ${levelLabels[level] || level}`, qty });
        }
        if (sauceQty > 0) lines.push({ label: "Additional Sauce", qty: sauceQty });
        return lines;
    }

    function buildModalSummaryHTML() {
        const rows = buildMenuListLines().map(({ label, qty }) =>
            `<div class="modal-summary-row"><span>${label}</span><span>${qty} pcs</span></div>`
        );

        const selectedDelivery = getSelectedDelivery();

        return `
            <div class="modal-summary-block">
                <div class="modal-summary-row"><span>Nama</span><span>${document.getElementById("nama").value}</span></div>
                <div class="modal-summary-row"><span>WhatsApp</span><span>${document.getElementById("whatsapp").value}</span></div>
            </div>
            <div class="modal-summary-block">${rows.join("")}</div>
            <div class="modal-summary-block">
                <div class="modal-summary-row"><span>Pengiriman</span><span>${selectedDelivery || "-"}</span></div>
                <div class="modal-summary-row modal-summary-total"><span>Total</span><span>${totalHargaEl.textContent}</span></div>
            </div>
        `;
    }

    function showConfirmModal() {
        modalSummaryEl.innerHTML = buildModalSummaryHTML();
        confirmModal.style.display = "flex";
    }

    function hideConfirmModal() {
        confirmModal.style.display = "none";
    }

    function handleFormSubmit(e) {
        e.preventDefault();
        if (!validateForm()) return;
        showConfirmModal();
    }

    async function handleModalConfirm() {
        hideConfirmModal();

        // Buka tab kosong SEKARANG (masih dalam user-gesture klik),
        // supaya nanti bisa diisi link WA tanpa kena popup blocker.
        pendingWaWindow = window.open("", "_blank");

        await submitOrder();
    }

    // -------------------------------------------------------
    // Validasi (dipisah dari submit, dipanggil sebelum modal muncul)
    // -------------------------------------------------------
    function validateForm() {
        let hasMissing = false;
        requiredInputs.forEach(i => i.classList.remove("input-error"));
        requiredInputs.forEach(i => {
            if (i.disabled) return; // kolom terkunci (mis. alamat saat Self Pick Up / Ambil Sendiri) tidak wajib
            const empty = (i.type === "file" && i.files.length === 0) || (i.type !== "file" && i.value.trim() === "");
            if (empty) { hasMissing = true; i.classList.add("input-error"); }
        });

        const selectedDelivery = getSelectedDelivery();
        const deliveryEl = document.querySelector(".delivery-options");
        if (!selectedDelivery) {
            hasMissing = true;
            deliveryEl.classList.add("delivery-error");
            deliveryEl.scrollIntoView({ behavior: "smooth", block: "center" });
        } else {
            deliveryEl.classList.remove("delivery-error");
        }

        if (totalItemsCount <= 0) hasMissing = true;

        if (hasMissing) {
            const onlyDeliveryMissing = !selectedDelivery &&
                requiredInputs.every(i => i.disabled || (i.type === "file" ? i.files.length > 0 : i.value.trim() !== "")) &&
                totalItemsCount > 0;

            if (!onlyDeliveryMissing) {
                let msg = "Mohon lengkapi semua data sebelum mengirim pesanan.";
                if (totalItemsCount <= 0) msg = "Pilih minimal 1 menu dan lengkapi semua data.";
                showMessage(msg, "error");
            }
            return false;
        }

        return true;
    }

    // -------------------------------------------------------
    // Submit beneran (dipanggil setelah user confirm di modal)
    // -------------------------------------------------------
    async function submitOrder() {
        setButtonLoading(true);
        statusMessageEl.style.display = "none";

        try {
            const alamatEl = document.getElementById("alamat");
            const fd = new FormData();
            fd.append("nama",           document.getElementById("nama").value.trim());
            fd.append("whatsapp",       document.getElementById("whatsapp").value.trim());
            fd.append("alamat",         alamatEl.disabled ? "-" : alamatEl.value.trim());
            fd.append("catatan",        document.getElementById("catatan").value.trim());
            fd.append("opsiPengiriman", getSelectedDelivery() || "");
            fd.append("sauceQty",       sauceQty);
            fd.append("items",          JSON.stringify(itemsFromCart()));

            const file = buktiTransferInput.files[0];
            fd.append("bukti", file, file.name);

            const response = await fetch((window.WS_API_BASE || "") + "api/order.php", {
                method: "POST",
                body: fd
            });

            const data = await response.json();

            if (data.status === "success") {
                saveOrderToSession();

                // Isi tab WA yang sudah dibuka blank tadi, lalu redirect ke success.html
                // Batch date = H+1 (besok), bukan tanggal order dibuat.
                const waMsg = buildWaMessage(
                    document.getElementById("nama").value,
                    getSelectedDelivery(),
                    getBatchDate(),
                    buildMenuListLines()
                );
                const waLink = `https://wa.me/${ADMIN_WA_NUMBER}?text=${encodeURIComponent(waMsg)}`;

                if (pendingWaWindow && !pendingWaWindow.closed) {
                    try {
                        pendingWaWindow.location.replace(waLink);
                    } catch (navErr) {
                        pendingWaWindow.location.href = waLink;
                    }
                } else {
                    // Fallback kalau popup ke-blokir browser
                    window.open(waLink, "_blank");
                }

                // Kasih jeda sedikit supaya browser sempat memproses
                // navigasi tab WA sebelum tab utama ikut berpindah halaman.
                setTimeout(() => {
                    window.location.href = "success.html";
                }, 250);
            } else if (data.status === "closed") {
                if (pendingWaWindow) pendingWaWindow.close();
                window.location.href = "closed.html";
            } else if (data.status === "over_limit") {
                if (pendingWaWindow) pendingWaWindow.close();
                showMessage("" + data.message, "error");
                setButtonLoading(false);
            } else {
                throw new Error(data.message || "Server menolak pesanan.");
            }

        } catch (err) {
            console.error("Submit error:", err);
            if (pendingWaWindow) pendingWaWindow.close();
            showMessage("Gagal mengirim. Coba lagi atau hubungi kami via WhatsApp.", "error");
            setButtonLoading(false);
        }
    }

    function showMessage(message, type) {
        statusMessageEl.textContent    = message;
        statusMessageEl.className      = type;
        statusMessageEl.style.display  = "block";
    }
});