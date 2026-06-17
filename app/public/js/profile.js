const TAB_IDS = ['overview', 'shipping', 'wishlist', 'gift-cards', 'orders', 'password', 'danger'];

function showTab(name) {
    TAB_IDS.forEach(id => {
        const tab = document.getElementById('tab-' + id);
        const btn = document.getElementById('tab-btn-' + id);

        tab.classList.toggle('hidden', id !== name);

        if (id === name) {
            btn.classList.add('border-primary', 'text-primary');
            btn.classList.remove('border-transparent', 'text-base-content/60');
        } else {
            btn.classList.remove('border-primary', 'text-primary');
            btn.classList.add('border-transparent', 'text-base-content/60');
        }
    });

    history.replaceState(null, '', '#' + name);
    if (name === 'wishlist') loadProfileWishlist();
    if (name === 'orders') loadProfileOrders();
}

const hash = window.location.hash.replace('#', '');
if (TAB_IDS.includes(hash)) showTab(hash);

async function loadProfileWishlist() {
    const container = document.getElementById('profile-wishlist');
    container.innerHTML = '<p class="text-center text-base-content/60 py-8">Loading wishlist...</p>';
    try {
        const res = await fetch('/api/wishlist');
        const data = await res.json();
        if (!data.items || data.items.length === 0) {
            container.innerHTML = `
                <div class="text-center py-8">
                    <p class="text-base-content/60">Your wishlist is empty.</p>
                    <a href="/" class="btn btn-primary btn-sm mt-3">Browse Products</a>
                </div>`;
            return;
        }
        container.innerHTML = `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                ${data.items.map(item => `
                    <div class="bg-base-200 rounded-lg p-4" id="wishlist-item-${item.product_id}">
                        <a href="/product/${item.product_id}" class="block mb-3">
                            <img src="/assets?file=/images/${item.image}" alt="${escapeHandler(item.name)}" class="rounded-lg w-full h-32 object-cover">
                        </a>
                        <a href="/product/${item.product_id}" class="block font-medium text-sm hover:text-primary line-clamp-1 mb-1">${escapeHTML(item.name)}</a>
                        <p class="text-primary font-bold mb-3">$${Number(item.price).toFixed(2)}</p>
                        <div class="flex gap-2">
                            <button onclick="addToCartFromWishlist(${item.product_id}, '${escapeHandler(item.name)}', ${item.price}, '/assets?file=/images/${item.image}')" class="btn btn-primary btn-sm flex-1">Add to Cart</button>
                            <button onclick="removeFromWishlist(${item.product_id})" class="btn btn-ghost btn-sm">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                            </button>
                        </div>
                    </div>
                `).join('')}
            </div>`;
    } catch {
        container.innerHTML = '<p class="text-center text-base-content/60 py-8">Failed to load wishlist.</p>';
    }
}

async function removeFromWishlist(productId) {
    try {
        const res = await fetch(`/api/wishlist/${productId}`, { method: 'DELETE' });
        if (res.ok) {
            const item = document.getElementById(`wishlist-item-${productId}`);
            if (item) item.remove();
            const remaining = document.querySelectorAll('[id^="wishlist-item-"]');
            if (remaining.length === 0) loadProfileWishlist();
        }
    } catch {
        showToast('Failed to remove item', 'error');
    }
}

async function claimGiftCard() {
    const input = document.getElementById('gift-card-code-input');
    const code = input.value.trim().toUpperCase();

    if (!code) {
        showToast('Please enter a gift card code', 'error');
        return;
    }

    try {
        const res = await fetch('/api/gift-cards/redeem', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code })
        });
        const data = await res.json();

        if (res.ok) {
            showToast(`$${Number(data.amount).toFixed(2)} added to your balance!`, 'success');
            input.value = '';
            const balanceEl = document.getElementById('customer-balance');
            if (balanceEl) balanceEl.textContent = `$${Number(data.newBalance).toFixed(2)}`;
        } else {
            showToast(data.error || 'Failed to redeem gift card', 'error');
        }
    } catch {
        showToast('Failed to redeem gift card', 'error');
    }
}

function addToCartFromWishlist(productId, name, price, image) {
    if (typeof addToCart === 'function') {
        addToCart({ id: productId, name: name, price: price, image: image });
    }
}

async function loadProfileOrders() {
    const container = document.getElementById('profile-order-list');
    container.innerHTML = '<p class="text-center text-base-content/60 py-8">Loading orders...</p>';

    try {
    const res = await fetch('/api/orders');
    const data = await res.json();
    if (!data.orders || data.orders.length === 0) {
        container.innerHTML = '<p class="text-center text-base-content/60 py-8">No orders yet.</p>';
        return;
    }
    const wrapper = document.createElement('div');
    wrapper.className = 'overflow-x-auto';
    wrapper.innerHTML = `
        <table class="table table-sm w-full">
        <thead>
            <tr>
            <th>Product</th>
            <th>Qty</th>
            <th>Price</th>
            <th>Total</th>
            <th>Date</th>
            </tr>
        </thead>
        <tbody>
            ${data.orders.map(o => `
            <tr>
                <td class="font-medium"><a href="/product/${o.product_id}" class="hover:text-primary transition-colors">${escapeHTML(o.product_name)}</a></td>
                <td>${o.quantity}</td>
                <td>$${Number(o.price).toFixed(2)}</td>
                <td class="text-primary font-medium">$${(Number(o.price) * o.quantity).toFixed(2)}</td>
                <td class="text-base-content/60 text-xs">${new Date(o.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</td>
            </tr>
            `).join('')}
        </tbody>
        </table>`;
    const clearBtn = document.createElement('div');
    clearBtn.className = 'flex justify-end mt-3';
    clearBtn.innerHTML = '<button class="btn btn-xs btn-ghost text-red-500" onclick="clearProfileOrders()">Clear History</button>';
    container.innerHTML = '';
    container.appendChild(wrapper);
    container.appendChild(clearBtn);
    } catch {
    container.innerHTML = '<p class="text-center text-base-content/60 py-8">Failed to load orders.</p>';
    }
}

async function clearProfileOrders() {
    const container = document.getElementById('profile-order-list');
    container.innerHTML = '<p class="text-center text-base-content/60 py-8">Clearing history...</p>';
    try {
    const res = await fetch('/api/orders', { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok || data.error) {
        showToast('Failed to clear history', 'error');
        loadProfileOrders();
    } else {
        if (data.deletedItems && data.deletedItems.length > 0) {
        const itemList = escapeHTML(data.deletedItems.join(', '));
        container.innerHTML = `
            <div class="text-center py-8">
            <p class="text-primary mb-1">History cleared!</p>
            <p class="text-xs text-base-content/60">Removed: ${itemList}</p>
            </div>
        `;
        setTimeout(() => loadProfileOrders(), 2000);
        } else {
        showToast('History cleared', 'success');
        loadProfileOrders();
        }
    }
    } catch {
    showToast('Failed to clear history', 'error');
    loadProfileOrders();
    }
}

function escapeHandler(str) {
    return String(str)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

document.getElementById('change-password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('passwordUsername').value;
    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    const messageEl = document.getElementById('password-message');

    try {
    const res = await fetch('/account/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, currentPassword, newPassword, confirmPassword })
    });
    const data = await res.json();
    messageEl.className = res.ok ? 'alert alert-success mb-4 text-sm' : 'alert alert-error mb-4 text-sm';
    messageEl.textContent = res.ok ? data.message : data.error;
    messageEl.classList.remove('hidden');
    document.getElementById('change-password-form').reset();
    } catch {
    messageEl.className = 'alert alert-error mb-4 text-sm';
    messageEl.textContent = 'Failed to change password';
    messageEl.classList.remove('hidden');
    }
});

let currentExportFilename = null;

async function generateExport() {
    const format = document.getElementById('export-format').value;
    const statusEl = document.getElementById('export-status');
    const messageEl = document.getElementById('export-message');

    statusEl.classList.add('hidden');
    messageEl.textContent = 'Generating...';

    try {
        const res = await fetch('/account/generate-export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ format })
        });
        const data = await res.json();

        if (res.ok && data.filename) {
            currentExportFilename = data.filename;
            messageEl.textContent = `Export ready: ${data.filename}`;
            statusEl.classList.remove('hidden');
        } else {
            showToast(data.error || 'Export failed', 'error');
        }
    } catch {
        showToast('Failed to generate export', 'error');
    }
}

function downloadExport() {
    if (currentExportFilename) {
        window.location.href = '/account/download-data?file=' + encodeURIComponent(currentExportFilename);
    }
}

function deleteAccount() {
    window.location.href = '/account/delete';
}

async function loadMembershipStatus() {
    try {
        const res = await fetch('/api/membership/status');
        const data = await res.json();

        const statusEl = document.getElementById('membership-status');
        const expiresEl = document.getElementById('membership-expires');
        const trialBtn = document.getElementById('membership-trial-btn');

        if (data.is_active) {
            statusEl.textContent = 'Active';
            statusEl.classList.add('text-primary');
            const expiresDate = new Date(data.expires_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
            expiresEl.textContent = `Expires: ${expiresDate}`;
            trialBtn.classList.add('hidden');
        } else if (data.has_membership) {
            statusEl.textContent = 'Expired';
            statusEl.classList.add('text-error');
            expiresEl.textContent = 'Your membership has expired';
            trialBtn.classList.add('hidden');
        } else {
            statusEl.textContent = 'Not a member';
            expiresEl.textContent = 'Start a 30-day free trial';
            trialBtn.classList.remove('hidden');
        }
    } catch {
        document.getElementById('membership-status').textContent = 'Error loading status';
    }
}

async function startMembershipTrial() {
    const trialBtn = document.getElementById('membership-trial-btn');
    trialBtn.disabled = true;
    trialBtn.textContent = 'Starting...';

    try {
        const res = await fetch('/api/membership/trial', { method: 'POST' });
        const data = await res.json();

        if (res.ok && data.success) {
            showToast('Trial started!\nEnjoy your 30-day membership.', 'success');
            loadMembershipStatus();
        } else {
            showToast(data.error || 'Failed to start trial', 'error');
            trialBtn.disabled = false;
            trialBtn.textContent = 'Start Free Trial';
        }
    } catch {
        showToast('Failed to start trial', 'error');
        trialBtn.disabled = false;
        trialBtn.textContent = 'Start Free Trial';
    }
}

loadMembershipStatus();

document.getElementById('shipping-address-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const statusEl = document.getElementById('address-save-status');
    statusEl.textContent = 'Saving...';
    statusEl.className = 'text-sm ml-2 text-base-content/60';

    const formData = {
        shipping_name: document.getElementById('shipping_name').value,
        shipping_address: document.getElementById('shipping_address').value,
        shipping_city: document.getElementById('shipping_city').value,
        shipping_state: document.getElementById('shipping_state').value,
        shipping_postal: document.getElementById('shipping_postal').value,
        shipping_country: document.getElementById('shipping_country').value
    };

    try {
        const res = await fetch('/api/address', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formData)
        });
        const data = await res.json();

        if (res.ok) {
            statusEl.textContent = 'Shipping details saved!';
            statusEl.className = 'text-sm ml-2 text-primary';
            setTimeout(() => { statusEl.textContent = ''; }, 2000);
        } else {
            statusEl.textContent = data.error || 'Failed to save';
            statusEl.className = 'text-sm ml-2 text-red-500';
        }
    } catch {
        statusEl.textContent = 'Failed to save';
        statusEl.className = 'text-sm ml-2 text-red-500';
    }
});

window.showTab = showTab;
window.loadProfileWishlist = loadProfileWishlist;
window.removeFromWishlist = removeFromWishlist;
window.addToCartFromWishlist = addToCartFromWishlist;
window.claimGiftCard = claimGiftCard;
window.clearProfileOrders = clearProfileOrders;
window.generateExport = generateExport;
window.downloadExport = downloadExport;
window.deleteAccount = deleteAccount;
window.startMembershipTrial = startMembershipTrial;