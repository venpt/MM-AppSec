const CartStorage = {
  get() {
    const data = localStorage.getItem("cart");
    return data ? JSON.parse(data) : [];
  },

  save(cart) {
    localStorage.setItem("cart", JSON.stringify(cart));
  },

  clear() {
    localStorage.removeItem("cart");
  }
};

let appliedCoupon = null;

async function applyCoupon() {
  const input = document.getElementById("coupon-input");
  const code = input?.value?.trim();

  if (!code) {
    showCouponStatus("Please enter a coupon code", "error");
    return;
  }

  try {
    const response = await fetch("/api/coupon/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code })
    });

    const data = await response.json();

    if (response.ok && data.valid) {
      appliedCoupon = { code: data.code, discount: data.discount };
      showCouponStatus(`${data.code} applied! ${data.discount * 100}% off`, "success");
      updateCartTotalWithDiscount();
    } else {
      appliedCoupon = null;
      showCouponStatus(data.error || "Invalid coupon", "error");
      updateCartTotalWithDiscount();
    }
  } catch (err) {
    showCouponStatus("Failed to validate coupon", "error");
  }
}

function showCouponStatus(message, type) {
  const statusEl = document.getElementById("coupon-status");
  if (!statusEl) return;

  statusEl.textContent = message;
  statusEl.classList.remove("hidden", "text-primary", "text-red-500");
  statusEl.classList.add(type === "success" ? "text-primary" : "text-red-500");
}

function updateCartTotalWithDiscount() {
  const totalEl = document.getElementById("cart-total");
  const discountRow = document.getElementById("discount-row");
  const discountAmount = document.getElementById("discount-amount");

  const subtotal = getCartTotal();

  if (appliedCoupon && appliedCoupon.discount > 0) {
    const discount = subtotal * appliedCoupon.discount;
    const finalTotal = subtotal - discount;

    if (totalEl) totalEl.textContent = `$${finalTotal.toFixed(2)}`;
    if (discountAmount) discountAmount.textContent = `-$${discount.toFixed(2)}`;
    if (discountRow) discountRow.classList.remove("hidden");
  } else {
    if (totalEl) totalEl.textContent = `$${subtotal.toFixed(2)}`;
    if (discountRow) discountRow?.classList.add("hidden");
  }
}

function addToCart(product) {
  const cart = CartStorage.get();
  const existingItem = cart.find(item => item.id === product.id);

  if (existingItem) {
    existingItem.quantity++;
  } else {
    cart.push({
      id: product.id,
      name: product.name,
      price: product.price,
      image: product.image,
      quantity: 1
    });
  }

  CartStorage.save(cart);
  updateCartUI();
  showToast("Added to cart", "success");
}

function removeFromCart(productId) {
  const cart = CartStorage.get();
  const filtered = cart.filter(item => item.id !== productId);
  
  CartStorage.save(filtered);
  updateCartUI();
}

function updateQuantity(productId, newQuantity) {
  if (newQuantity <= 0) {
    removeFromCart(productId);
    return;
  }

  const cart = CartStorage.get();
  const item = cart.find(item => item.id === productId);
  
  if (item) {
    item.quantity = newQuantity;
    CartStorage.save(cart);
    updateCartUI();
  }
}

function getCartTotal() {
  const cart = CartStorage.get();
  return cart.reduce((total, item) => {
    return total + (Number(item.price) * item.quantity);
  }, 0);
}

function getCartCount() {
  const cart = CartStorage.get();
  return cart.reduce((count, item) => count + item.quantity, 0);
}

function updateCartUI() {
  const cart = CartStorage.get();
  const count = getCartCount();

  updateCartBadge(count);
  renderCartItems(cart);
}

function updateCartBadge(count) {
  const badge = document.getElementById("cart-count-badge");
  if (!badge) return;

  if (count > 0) {
    badge.textContent = count;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

function renderCartItems(cart) {
  const container = document.getElementById("cart-items");
  const footer = document.getElementById("cart-footer");
  const totalElement = document.getElementById("cart-total");

  if (!container) return;

  if (cart.length === 0) {
    renderEmptyCart(container, footer);
    return;
  }

  renderCartWithItems(container, footer, totalElement, cart);
}

function renderEmptyCart(container, footer) {
  container.innerHTML = '<p class="p-4 text-center text-base-content/60">Your cart is empty</p>';
  footer?.classList.add("hidden");
}

function renderCartWithItems(container, footer, _totalElement, cart) {
  container.innerHTML = `
    <div class="p-2 space-y-2">
      ${cart.map(item => createCartItemHTML(item)).join('')}
    </div>
  `;

  attachCartEventListeners(container);

  footer?.classList.remove("hidden");
  updateCartTotalWithDiscount();
}

function createCartItemHTML(item) {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
    <div class="flex items-center gap-2 p-2 bg-base-200 rounded-lg">
      <img src="" alt="" class="w-12 h-12 object-cover rounded">
      <div class="flex-1 min-w-0">
        <p class="text-sm font-medium truncate"></p>
        <p class="text-xs text-primary">$${Number(item.price).toFixed(2)}</p>
      </div>
      <div class="flex items-center gap-1">
        <button class="btn btn-ghost btn-xs btn-circle decrease-qty" data-id="${item.id}">
          <svg class="size-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4"></path>
          </svg>
        </button>
        <span class="text-sm w-6 text-center">${item.quantity}</span>
        <button class="btn btn-ghost btn-xs btn-circle increase-qty" data-id="${item.id}">
          <svg class="size-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path>
          </svg>
        </button>
      </div>
      <button class="btn btn-ghost btn-xs btn-circle text-error text-red-500 remove-item" data-id="${item.id}">
        <svg class="size-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
        </svg>
      </button>
    </div>
  `;
  wrapper.querySelector('img').src = item.image;
  wrapper.querySelector('img').alt = item.name;
  wrapper.querySelector('p').textContent = item.name;
  return wrapper.innerHTML;
}

function attachCartEventListeners(container) {
  container.querySelectorAll('.decrease-qty').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = Number(e.currentTarget.dataset.id);
      const cart = CartStorage.get();
      const item = cart.find(i => i.id === id);
      if (item) updateQuantity(id, item.quantity - 1);
    });
  });

  container.querySelectorAll('.increase-qty').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = Number(e.currentTarget.dataset.id);
      const cart = CartStorage.get();
      const item = cart.find(i => i.id === id);
      if (item) updateQuantity(id, item.quantity + 1);
    });
  });

  container.querySelectorAll('.remove-item').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = Number(e.currentTarget.dataset.id);
      removeFromCart(id);
    });
  });
}

async function handlePurchase() {
  if (!window.currentCustomer) {
    window.location.href = "/customer/login";
    return;
  }

  const cart = CartStorage.get();
  if (cart.length === 0) {
    showToast("Your cart is empty", "error");
    return;
  }

  const purchaseBtn = document.getElementById("purchase-btn");
  setPurchaseButtonLoading(purchaseBtn, true);

  try {
    const addressRes = await fetch("/api/address");
    const addressData = await addressRes.json();
    const addr = addressData.address;

    if (!addr || !addr.shipping_address || !addr.shipping_city || !addr.shipping_postal) {
      showToast("Please fill in your profile shipping details first.", "error");
      setPurchaseButtonLoading(purchaseBtn, false);
      return;
    }
  } catch {
    showToast("Failed to verify shipping address", "error");
    setPurchaseButtonLoading(purchaseBtn, false);
    return;
  }

  const cartItems = cart.map(item => ({
    id: item.id,
    quantity: item.quantity
  }));

  try {
    const checkoutData = { cartItems };
    if (appliedCoupon) {
      checkoutData.couponCode = appliedCoupon.code;
    }

    const response = await fetch("/cart/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(checkoutData)
    });

    const data = await response.json();

    if (response.ok && data.success) {
      window.location.href = data.redirect;
    } else {
      handlePurchaseError(data);
      setPurchaseButtonLoading(purchaseBtn, false);
    }
  } catch (error) {
    console.error("Checkout error:", error);
    showToast("Checkout failed", "error");
    setPurchaseButtonLoading(purchaseBtn, false);
  }
}

function setPurchaseButtonLoading(btn, isLoading) {
  if (!btn) return;

  btn.disabled = isLoading;
  btn.innerHTML = isLoading 
    ? '<span class="loading loading-spinner loading-sm"></span>'
    : (window.currentCustomer ? "Purchase" : "Login to Purchase");
}

function handlePurchaseError(data) {
  if (data.error === "Insufficient funds") {
    showInsufficientFundsModal();
  } else {
    showToast(data.error || "Purchase failed", "error");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  updateCartUI();
});