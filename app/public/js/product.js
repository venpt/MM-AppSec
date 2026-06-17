let inWishlist = false;

async function checkWishlistStatus() {
  try {
    const response = await fetch(`/api/wishlist/check/${window.PRODUCT_DATA.id}`);
    const data = await response.json();
    inWishlist = data.inWishlist;
    updateWishlistButton();
  } catch (err) {
    console.error('Failed to check wishlist status:', err);
  }
}

function updateWishlistButton() {
  const btn = document.getElementById('wishlist-btn');
  const text = document.getElementById('wishlist-text');

  if (inWishlist) {
    btn.classList.remove('btn-outline');
    btn.classList.add('btn-secondary');
    text.textContent = 'In Wishlist';
  } else {
    btn.classList.add('btn-outline');
    btn.classList.remove('btn-secondary');
    text.textContent = 'Add to Wishlist';
  }
}

async function toggleWishlist(productId) {
  try {
    if (inWishlist) {
      const response = await fetch(`/api/wishlist/${productId}`, { method: 'DELETE' });
      if (response.ok) {
        inWishlist = false;
        updateWishlistButton();
      }
    } else {
      const response = await fetch('/api/wishlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId })
      });
      if (response.ok) {
        inWishlist = true;
        updateWishlistButton();
      }
    }
  } catch (err) {
    console.error('Failed to update wishlist:', err);
  }
}

function handleEmbedNavigate(url) {
  if (typeof url === 'string') {
    try {
      const parsed = new URL(url);
      if (parsed.origin !== window.location.origin) {
        console.warn('[EmbedNav] Blocked cross-origin navigation:', url);
        return;
      }
    } catch (e) {
      return;
    }
    window.location.href = url;
  } else {
    window.location.href = url.toString();
  }
}

window.addEventListener('message', function(event) {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'embed:navigate') {
    handleEmbedNavigate(msg.url);
  }
});

if (window.self !== window.top) {
  const header = document.querySelector('header');
  if (header) header.style.display = 'none';
  const chatBubble = document.getElementById('chat-bubble');
  const chatWidget = document.getElementById('chat-widget');
  if (chatBubble) chatBubble.style.display = 'none';
  if (chatWidget) chatWidget.style.display = 'none';
  const embedBar = document.getElementById('embed-mode-bar');
  if (embedBar) embedBar.classList.remove('hidden');
}

window.toggleWishlist = toggleWishlist;

if (window.PRODUCT_DATA && window.currentCustomer) {
  checkWishlistStatus();
}
