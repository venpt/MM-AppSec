const widgetNonce = Math.random();
window.opener?.postMessage({ type: 'newsletter:init', nonce: widgetNonce }, '*');

window.addEventListener('message', (e) => {
  if (e.data?.type !== 'newsletter:load-widget') return;
  if (e.data.nonce !== widgetNonce) return;
  if (typeof e.data.widget !== 'string') return;
  loadEmbeddedWidget(e.data.widget);
});

async function subscribeNewsletter() {
  const emailInput = document.getElementById('newsletter-email');
  const email = emailInput.value.trim();

  if (!email || !email.includes('@')) {
    showToast('Please enter a valid email address', 'error');
    return;
  }

  try {
    const response = await fetch('/api/newsletter/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });

    const data = await response.json();

    if (response.ok && data.success) {
      document.getElementById('newsletter-form').classList.add('hidden');
      const resultDiv = document.getElementById('newsletter-result');
      document.getElementById('newsletter-message').textContent = data.message;
      document.getElementById('newsletter-coupon').textContent = data.coupon_code;
      resultDiv.classList.remove('hidden');
    } else {
      showToast(data.error || 'Subscription failed', 'error');
    }
  } catch {
    showToast('Failed to subscribe', 'error');
  }
}
