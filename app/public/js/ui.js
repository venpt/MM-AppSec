function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function deleteProduct(id) {
  const res = await fetch(`/seller/products/${id}`, { method: 'DELETE' });
  if (res.ok) {
    location.reload();
  } else {
    showToast('Failed to delete product', 'error');
  }
}

async function deleteComment(id) {
  const res = await fetch(`/comments/${id}`, { method: 'DELETE' });
  if (res.ok) {
    location.reload();
  } else {
    showToast('Failed to delete comment', 'error');
  }
}

const DROPDOWN_IDS = ["cart-dropdown", "login-dropdown"];

function toggleDropdown(targetId) {
  DROPDOWN_IDS.forEach(dropdownId => {
    const dropdown = document.getElementById(dropdownId);
    if (!dropdown) return;

    if (dropdownId === targetId) {
      dropdown.classList.toggle("hidden");
    } else {
      dropdown.classList.add("hidden");
    }
  });
}

function toggleCartDropdown() { 
  toggleDropdown("cart-dropdown"); 
}

function toggleLoginDropdown() {
  toggleDropdown("login-dropdown");
}

function showModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }
}

function showInsufficientFundsModal() { 
  showModal("insufficient-funds-modal"); 
}

function closeInsufficientFundsModal() {
  closeModal("insufficient-funds-modal");
}

const SELLER_TABS = ['products', 'sales'];

function showSellerTab(name) {
  SELLER_TABS.forEach(id => {
    const tab = document.getElementById('tab-' + id);
    const btn = document.getElementById('tab-btn-' + id);
    if (!tab || !btn) return;

    if (id === name) {
      tab.classList.remove('hidden');
      btn.classList.add('border-primary', 'text-primary');
      btn.classList.remove('border-transparent', 'text-base-content/60');
    } else {
      tab.classList.add('hidden');
      btn.classList.remove('border-primary', 'text-primary');
      btn.classList.add('border-transparent', 'text-base-content/60');
    }
  });
  window.location.hash = name;
}

(function initSellerTabs() {
  const hash = window.location.hash.substring(1);
  if (SELLER_TABS.includes(hash)) showSellerTab(hash);
})();

async function sellerTest(merchantKey) {
  await fetch('/api/debug/seller', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ merchant_key: merchantKey })
  });
}

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  const alertClass = type === "success"
    ? "bg-primary text-primary-content"
    : type === "error"
    ? "alert-error"
    : "alert-info";

  toast.className = `alert shadow-lg max-w-xs ${alertClass}`;
  toast.innerHTML = `<span style="white-space:pre-line">${escapeHTML(message)}</span>`;

  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function loadEmbeddedWidget(widget) {
  const url = new URL(widget, location.origin + '/widgets/');
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  const s = document.createElement('script');
  s.src = url.href;
  s.async = true;
  document.head.appendChild(s);
}

function redirectCountdown() {
  const countdown = document.getElementById('countdown');
  if (!countdown) return;

  let seconds = 3;
  setInterval(() => {
    seconds = seconds - 1;
    countdown.textContent = seconds;
    if (seconds <= 0) {
      window.location.href = countdown.dataset.redirect;
    }
  }, 1000);
}

document.addEventListener("click", (event) => {
  const dropdownConfigs = [
    { id: "cart-dropdown", toggle: "toggleCartDropdown()" },
    { id: "login-dropdown", toggle: "toggleLoginDropdown()" }
  ];

  const onclickAttr = event.target.getAttribute("onclick") || "";
  const isCartAction = onclickAttr.includes("updateQuantity") || 
                       onclickAttr.includes("removeFromCart") || 
                       onclickAttr.includes("addToCart");

  dropdownConfigs.forEach(({ id, toggle }) => {
    const dropdown = document.getElementById(id);
    if (!dropdown || dropdown.classList.contains("hidden")) return;

    const clickedToggle = event.target.closest(`[onclick="${toggle}"]`);
    const clickedInside = event.target.closest(`#${id}`);
    const skipClose = id === "cart-dropdown" && isCartAction;

    if (!clickedToggle && !clickedInside && !skipClose) {
      dropdown.classList.add("hidden");
    }
  });
});