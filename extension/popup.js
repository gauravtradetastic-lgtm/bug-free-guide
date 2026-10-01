document.addEventListener('DOMContentLoaded', async () => {
  const statusView  = document.getElementById('status-view');
  const mainView    = document.getElementById('main-view');
  const profileCard = document.getElementById('profile-card');
  const profileName = document.getElementById('profile-name');
  const profileTitle = document.getElementById('profile-title');
  const extractBtn  = document.getElementById('extract-btn');
  const resultsEl   = document.getElementById('results');
  const emailsList  = document.getElementById('emails-list');
  const phonesList  = document.getElementById('phones-list');
  const copyAllBtn  = document.getElementById('copy-all-btn');

  // Stored results for "copy all".
  let lastEmails = [];
  let lastPhones = [];

  function showStatus(html, isError = false) {
    statusView.innerHTML = html;
    statusView.className = 'status-msg' + (isError ? ' error' : '');
    statusView.style.display = 'block';
    mainView.style.display = 'none';
  }

  function showMain() {
    statusView.style.display = 'none';
    mainView.style.display = 'block';
  }

  function setExtractBtnState(loading) {
    if (loading) {
      extractBtn.disabled = true;
      extractBtn.innerHTML = '<span class="spinner"></span>Extracting…';
    } else {
      extractBtn.disabled = false;
      extractBtn.textContent = 'Re-extract';
    }
  }

  // ── Guard: must be on a LinkedIn profile page ──────────────────────────────
  let tab;
  try {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch {
    showStatus('Unable to access the current tab.', true);
    return;
  }

  if (!tab?.url?.match(/linkedin\.com\/in\//)) {
    showStatus(
      'Open a LinkedIn profile page<br>(linkedin.com/in/…) to use this extension.'
    );
    return;
  }

  showMain();

  // ── Pre-fill profile name while the user reads the UI ─────────────────────
  try {
    const profile = await chrome.tabs.sendMessage(tab.id, { action: 'getProfile' });
    renderProfile(profile);
  } catch {
    // Content script might not be injected yet if the page was opened before
    // the extension was installed. The extract step will still work.
  }

  // ── Extract button ─────────────────────────────────────────────────────────
  extractBtn.addEventListener('click', async () => {
    setExtractBtnState(true);
    resultsEl.style.display = 'none';

    let response;
    try {
      response = await chrome.tabs.sendMessage(tab.id, { action: 'extractContacts' });
    } catch (err) {
      setExtractBtnState(false);
      extractBtn.textContent = 'Extract Contact Info';
      showStatus(
        'Could not reach the page script.<br>Try refreshing the LinkedIn tab and reopening this popup.',
        true
      );
      return;
    }

    renderProfile(response.profile);

    lastEmails = response.emails ?? [];
    lastPhones = response.phones ?? [];

    renderList(emailsList, lastEmails);
    renderList(phonesList, lastPhones);

    resultsEl.style.display = 'block';
    setExtractBtnState(false);
  });

  // ── Copy all as CSV ────────────────────────────────────────────────────────
  copyAllBtn.addEventListener('click', () => {
    const rows = [
      ['type', 'value'],
      ...lastEmails.map(e => ['email', e]),
      ...lastPhones.map(p => ['phone', p]),
    ];
    const csv = rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    navigator.clipboard.writeText(csv).then(() => {
      copyAllBtn.textContent = 'Copied!';
      setTimeout(() => { copyAllBtn.textContent = 'Copy all as CSV'; }, 2000);
    });
  });

  // ── Helpers ────────────────────────────────────────────────────────────────

  function renderProfile(profile) {
    if (!profile?.name) return;
    profileName.textContent = profile.name;
    profileTitle.textContent = profile.title || '';
    profileCard.style.display = 'block';
  }

  function renderList(container, items) {
    container.innerHTML = '';
    if (!items.length) {
      container.innerHTML = '<div class="empty-msg">None found</div>';
      return;
    }
    items.forEach(value => container.appendChild(makeItem(value)));
  }

  function makeItem(value) {
    const row = document.createElement('div');
    row.className = 'contact-item';

    const span = document.createElement('span');
    span.className = 'contact-value';
    span.textContent = value;
    span.title = value;

    const btn = document.createElement('button');
    btn.className = 'copy-btn';
    btn.textContent = 'Copy';
    btn.addEventListener('click', () => {
      navigator.clipboard.writeText(value).then(() => {
        btn.textContent = 'Copied!';
        btn.classList.add('copied');
        setTimeout(() => {
          btn.textContent = 'Copy';
          btn.classList.remove('copied');
        }, 2000);
      });
    });

    row.appendChild(span);
    row.appendChild(btn);
    return row;
  }
});
