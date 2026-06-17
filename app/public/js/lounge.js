let currentChatRoom = 'Bronze Mouse';

async function claimRankReward(rankName) {
  try {
    const response = await fetch('/api/rank-rewards/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rankName })
    });

    const data = await response.json();

    if (response.ok) {
      location.reload();
    } else {
      showToast(data.error || 'Failed to claim reward', 'error');
    }
  } catch (err) {
    console.error('Claim error:', err);
    showToast('Failed to claim reward', 'error');
  }
}

function showLoungeTab(tabName) {
  const loungeTab = document.getElementById('tab-lounge');
  const chatTab = document.getElementById('tab-chat');
  const loungeBtn = document.getElementById('tab-btn-lounge');
  const chatBtn = document.getElementById('tab-btn-chat');

  if (tabName === 'lounge') {
    loungeTab.classList.remove('hidden');
    chatTab.classList.add('hidden');
    loungeBtn.classList.add('border-primary', 'text-primary');
    loungeBtn.classList.remove('border-transparent', 'text-base-content/60');
    chatBtn.classList.remove('border-primary', 'text-primary');
    chatBtn.classList.add('border-transparent', 'text-base-content/60');
  } else {
    loungeTab.classList.add('hidden');
    chatTab.classList.remove('hidden');
    chatBtn.classList.add('border-primary', 'text-primary');
    chatBtn.classList.remove('border-transparent', 'text-base-content/60');
    loungeBtn.classList.remove('border-primary', 'text-primary');
    loungeBtn.classList.add('border-transparent', 'text-base-content/60');
    loadChatMessages();
  }
}

function selectChatRoom(roomName) {
  currentChatRoom = roomName;

  document.querySelectorAll('.chat-room-btn').forEach(btn => {
    if (btn.dataset.room === roomName) {
      btn.classList.add('border-primary', 'bg-primary/10', 'text-primary');
      btn.classList.remove('border-base-300', 'text-base-content/60');
    } else {
      btn.classList.remove('border-primary', 'bg-primary/10', 'text-primary');
      btn.classList.add('border-base-300', 'text-base-content/60');
    }
  });

  document.getElementById('chat-room-title').textContent = roomName + ' Chat';

  loadChatMessages();
}

async function loadChatMessages() {
  const container = document.getElementById('rank-chat-messages');
  container.innerHTML = '<p class="text-center text-base-content/50 py-8">Loading messages...</p>';

  try {
    const response = await fetch(`/api/rank-chat?room=${encodeURIComponent(currentChatRoom)}`);
    const data = await response.json();

    if (!response.ok) {
      container.innerHTML = `<p class="text-center text-error py-8">${escapeHTML(data.error || 'Failed to load messages')}</p>`;
      return;
    }

    if (!data.messages || data.messages.length === 0) {
      container.innerHTML = '<p class="text-center text-base-content/50 py-8">No messages yet!</p>';
      return;
    }

    container.innerHTML = data.messages.map(msg => `
      <div class="flex gap-3">
        <div class="flex-1 min-w-0">
          <div class="flex items-baseline gap-2 flex-wrap">
            <span class="chat-author font-semibold text-sm cursor-pointer" data-author="${escapeHTML(msg.author)}">${escapeHTML(msg.author)}</span>
            <span class="text-xs text-base-content/40">${escapeHTML(msg.author_rank)}</span>
            <span class="text-xs text-base-content/30">${formatTime(msg.created_at)}</span>
          </div>
          <p class="text-sm text-base-content/80 break-words">${escapeHTML(msg.message)}</p>
        </div>
      </div>
    `).join('');

    container.querySelectorAll('.chat-author').forEach(attachAuthorHover);

    container.scrollTop = container.scrollHeight;
  } catch (err) {
    console.error('Chat load error:', err);
    container.innerHTML = `<p class="text-center text-error py-8">Failed to load messages: ${escapeHTML(err.message)}</p>`;
  }
}

async function rankSendMessage(event) {
  event.preventDefault();

  const input = document.getElementById('rank-chat-input');
  const message = input.value.trim();

  if (!message) return;

  input.disabled = true;

  try {
    const response = await fetch(`/api/rank-chat?room=${encodeURIComponent(currentChatRoom)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message })
    });

    const data = await response.json();

    if (response.ok) {
      input.value = '';
      loadChatMessages();
    } else {
      showToast(data.error || 'Failed to send message', 'error');
    }
  } catch (err) {
    console.error('Chat send error:', err);
    showToast('Failed to send message', 'error');
  } finally {
    input.disabled = false;
    input.focus();
  }
}

function formatTime(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now - date;

  if (diff < 60000) return 'just now';
  if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
  if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago';
  return date.toLocaleDateString();
}

const chatForm = document.getElementById('rank-chat-form');
if (chatForm) {
  chatForm.addEventListener('submit', rankSendMessage);
}

window.claimRankReward = claimRankReward;
window.showLoungeTab = showLoungeTab;
window.selectChatRoom = selectChatRoom;
window.loadChatMessages = loadChatMessages;

let activePopover = null;

function buildPreviewPopover(data) {
  const popover = document.createElement('div');
  popover.className = 'fixed bg-base-100 border border-base-300 rounded-lg shadow-xl z-50 w-56 p-3 text-xs';

  const header = document.createElement('div');
  header.className = 'font-semibold text-sm mb-2 pb-2 border-b border-base-300 truncate';
  header.textContent = data.name;
  popover.appendChild(header);

  const addRow = (label, value) => {
    const row = document.createElement('div');
    row.className = 'flex justify-between items-center mb-1 last:mb-0';
    const labelEl = document.createElement('span');
    labelEl.className = 'text-base-content/60';
    labelEl.textContent = label;
    const valueEl = document.createElement('span');
    valueEl.className = 'font-medium tabular-nums';
    valueEl.textContent = value;
    row.appendChild(labelEl);
    row.appendChild(valueEl);
    popover.appendChild(row);
  };

  addRow('Joined', new Date(data.joined).toLocaleDateString('en-US', { year: 'numeric', month: 'short' }));
  addRow('Total XP', data.points.toLocaleString());
  addRow('Comments', data.commentCount);

  return popover;
}

function attachAuthorHover(el) {
  let hovering = false;
  el.addEventListener('mouseenter', async () => {
    hovering = true;
    const res = await fetch('/api/customers/' + el.dataset.author + '/badges');
    if (!hovering || !res.ok) return;
    const data = await res.json();
    if (!hovering) return;
    if (activePopover) activePopover.remove();
    activePopover = buildPreviewPopover(data);
    document.getElementById('app').appendChild(activePopover);
    const rect = el.getBoundingClientRect();
    activePopover.style.left = `${rect.right + 8}px`;
    activePopover.style.top = `${rect.top}px`;
  });
  el.addEventListener('mouseleave', () => {
    hovering = false;
    if (activePopover) { activePopover.remove(); activePopover = null; }
  });
}
