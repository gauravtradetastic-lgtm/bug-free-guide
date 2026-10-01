// Runs on linkedin.com/in/* profile pages.
// Responds to two messages from the popup:
//   { action: 'getProfile' }   → returns { name, title } immediately
//   { action: 'extractContacts' } → opens the contact info modal, scans the
//                                   page, and returns { profile, emails, phones }

function extractProfileInfo() {
  const name = (
    document.querySelector('h1.text-heading-xlarge') ||
    document.querySelector('.pv-text-details__left-panel h1') ||
    document.querySelector('main h1')
  )?.textContent?.trim() ?? '';

  const title = (
    document.querySelector('.text-body-medium.break-words') ||
    document.querySelector('.ph5 .mt2 .text-body-medium') ||
    document.querySelector('.pv-text-details__left-panel .text-body-medium')
  )?.textContent?.trim() ?? '';

  return { name, title };
}

// Regex scan the full visible page text (catches emails/phones in the About
// section or anywhere LinkedIn renders them as plain text).
function regexScanPage() {
  const text = document.body.innerText;

  const EMAIL_RE = /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g;
  // Matches common US/international formats; requires at least 10 digits.
  const PHONE_RE = /(?:\+?[\d]{1,3}[\s.\-]?)?(?:\(?\d{3}\)?[\s.\-]?\d{3}[\s.\-]?\d{4,6})/g;

  const NOISE_DOMAINS = ['linkedin.com', 'sentry.io', 'example.com', 'wixpress.com'];

  const emails = [
    ...new Set(
      (text.match(EMAIL_RE) || []).filter(
        e => !NOISE_DOMAINS.some(d => e.includes(d))
      )
    ),
  ];

  const phones = [
    ...new Set(
      (text.match(PHONE_RE) || [])
        .map(p => p.trim())
        .filter(p => p.replace(/\D/g, '').length >= 10)
    ),
  ];

  return { emails, phones };
}

// Open the "Contact info" modal (if not already open), wait for it to render,
// then collect mailto: / tel: links and regex-scan the modal text.
async function extractFromContactModal() {
  const EMPTY = { emails: [], phones: [] };

  // Find the "Contact info" anchor LinkedIn renders on every profile.
  const contactLink =
    document.querySelector('a[href*="overlay/contact-info"]') ||
    [...document.querySelectorAll('a')].find(a =>
      /contact\s+info/i.test(a.textContent)
    );

  if (!contactLink) return EMPTY;

  // Click only if the modal isn't already visible.
  const existingModal = getModal();
  if (!existingModal) {
    contactLink.click();
  }

  // Poll for the modal — LinkedIn renders it asynchronously.
  let modal = existingModal;
  for (let i = 0; i < 15; i++) {
    await sleep(300);
    modal = getModal();
    if (modal) break;
  }

  if (!modal) return EMPTY;

  const emails = new Set();
  const phones = new Set();

  // Explicit href links are the most reliable source.
  modal.querySelectorAll('a[href^="mailto:"]').forEach(a => {
    const addr = decodeURIComponent(a.href.replace('mailto:', '').split('?')[0]).trim();
    if (addr) emails.add(addr);
  });

  modal.querySelectorAll('a[href^="tel:"]').forEach(a => {
    const num = a.href.replace('tel:', '').trim();
    if (num) phones.add(num);
  });

  // Also scan the modal's visible text for anything not in an href.
  const modalText = modal.innerText || '';

  const EMAIL_RE = /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g;
  const PHONE_RE = /(?:\+?[\d]{1,3}[\s.\-]?)?(?:\(?\d{3}\)?[\s.\-]?\d{3}[\s.\-]?\d{4,6})/g;

  (modalText.match(EMAIL_RE) || []).forEach(e => {
    if (!e.includes('linkedin.com')) emails.add(e);
  });

  (modalText.match(PHONE_RE) || [])
    .map(p => p.trim())
    .filter(p => p.replace(/\D/g, '').length >= 10)
    .forEach(p => phones.add(p));

  // Close the modal so we don't leave the page in a weird state.
  closeModal();

  return { emails: [...emails], phones: [...phones] };
}

function getModal() {
  return (
    document.querySelector('.pv-contact-info__contact-link-container') ||
    document.querySelector('[data-view-name="profile-contact-info"]') ||
    document.querySelector('.artdeco-modal [class*="contact-info"]') ||
    // Fallback: any open artdeco modal that contains contact-looking content.
    (document.querySelector('.artdeco-modal--is-open .artdeco-modal__content') || null)
  );
}

function closeModal() {
  const closeBtn =
    document.querySelector('.artdeco-modal__dismiss') ||
    document.querySelector('[data-test-modal-close-btn]') ||
    document.querySelector('.artdeco-modal--is-open button[aria-label*="Dismiss"]');
  if (closeBtn) closeBtn.click();
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ── Message handler ──────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === 'getProfile') {
    sendResponse(extractProfileInfo());
    return false;
  }

  if (request.action === 'extractContacts') {
    (async () => {
      const profile = extractProfileInfo();
      const [modalResult, pageResult] = await Promise.all([
        extractFromContactModal(),
        Promise.resolve(regexScanPage()),
      ]);

      sendResponse({
        profile,
        emails: [...new Set([...modalResult.emails, ...pageResult.emails])],
        phones: [...new Set([...modalResult.phones, ...pageResult.phones])],
      });
    })();

    return true; // keep the message channel open for the async response
  }
});
