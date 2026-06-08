// PhishGuard - Gmail DOM scraper
// Extracts email data from the currently open Gmail message

function extractEmailData() {
  try {
    const data = {
      subject: null,
      sender: null,
      senderEmail: null,
      body: null,
      links: [],
      replyTo: null,
    };

    // --- Subject ---
    const subjectEl =
      document.querySelector('h2[data-legacy-thread-id]') ||
      document.querySelector('.hP') ||
      document.querySelector('[data-thread-perm-id] h2');
    if (subjectEl) data.subject = subjectEl.innerText.trim();

    // --- Open email container (most recent/focused message) ---
    // Gmail marks the expanded email with specific selectors
    const openEmail =
      document.querySelector('.adn.ads') ||
      document.querySelector('div[data-message-id]');

    if (!openEmail) {
      return { error: 'No email open. Please open an email in Gmail first.' };
    }

    // --- Sender name ---
    const senderNameEl =
      openEmail.querySelector('.gD') ||
      openEmail.querySelector('span[email]');
    if (senderNameEl) {
      data.sender = senderNameEl.getAttribute('name') || senderNameEl.innerText.trim();
      data.senderEmail = senderNameEl.getAttribute('email') || null;
    }

    // --- Reply-To (if different from sender — a key phishing signal) ---
    const replyToEl = openEmail.querySelector('.go');
    if (replyToEl) {
      data.replyTo = replyToEl.getAttribute('email') || replyToEl.innerText.trim();
    }

    // --- Email body text ---
    const bodyEl =
      openEmail.querySelector('.a3s.aiL') ||
      openEmail.querySelector('.a3s') ||
      openEmail.querySelector('[dir="ltr"]');
    if (bodyEl) {
      // Strip excess whitespace, keep readable text
      data.body = bodyEl.innerText
        .replace(/\s{3,}/g, '\n\n')
        .trim()
        .substring(0, 3000); // cap to avoid huge API payloads
    }

    // --- Links (href vs display text mismatch is a key phishing signal) ---
    const linkEls = openEmail.querySelectorAll('a[href]');
    const seenHrefs = new Set();
    linkEls.forEach((a) => {
      const href = a.getAttribute('href');
      const display = a.innerText.trim();
      if (
        href &&
        !seenHrefs.has(href) &&
        href.startsWith('http') &&
        !href.includes('mail.google.com') // exclude Gmail internal links
      ) {
        seenHrefs.add(href);
        data.links.push({ href, display: display || '[no text]' });
      }
    });

    // Validate we got enough data
    if (!data.body && !data.sender) {
      return { error: 'Could not extract email content. Try opening the email fully.' };
    }

    return data;
  } catch (err) {
    return { error: `Extraction failed: ${err.message}` };
  }
}

// Register listener once — popup may inject this script again as a fallback
if (!globalThis.__phishGuardLoaded) {
  globalThis.__phishGuardLoaded = true;
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'EXTRACT_EMAIL') {
      const result = extractEmailData();
      sendResponse(result);
    }
    return true;
  });
}
