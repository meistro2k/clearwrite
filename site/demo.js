(() => {
  const INITIAL_HTML = [
    `<p>I <span class="demo-issue" data-id="1" data-cat="correctness" data-sugs='["have"]' data-spelling="false">has</span> <span class="demo-issue" data-id="2" data-cat="correctness" data-sugs='["a"]' data-spelling="false">an</span> <span class="demo-issue" data-id="3" data-cat="correctness" data-sugs='["misspelled","dispelled","miscalled"]' data-spelling="true">mispelled</span> word in this pull request note. Try hovering any underline to see how quiet ClearWrite stays.</p>`,
    `<p>We should also cut <span class="demo-issue" data-id="4" data-cat="clarity" data-sugs='["very"]' data-spelling="false">very very</span> repetitive phrasing before sharing the draft with <span class="demo-issue" data-id="5" data-cat="correctness" data-sugs='["the"]' data-spelling="false">teh</span> team.</p>`
  ].join('');

  const canvas = document.getElementById('specimen-canvas');
  const statusEl = document.getElementById('specimen-status');
  const resetBtn = document.getElementById('specimen-reset');
  if (!canvas || !statusEl || !resetBtn) return;

  let activeSpan = null;
  let popover = null;
  let closeTimer = null;

  function updateCount() {
    const remaining = canvas.querySelectorAll('.demo-issue').length;
    statusEl.textContent =
      remaining === 0
        ? '0 issues remaining · Clean draft'
        : `${remaining} ${remaining === 1 ? 'issue' : 'issues'} · Hover to fix`;
  }

  function removePopover() {
    if (popover) {
      popover.remove();
      popover = null;
    }
    if (activeSpan) {
      activeSpan.classList.remove('is-open');
      activeSpan = null;
    }
  }

  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(removePopover, 220);
  }

  function openPopover(span) {
    clearTimeout(closeTimer);
    if (activeSpan === span && popover) return;
    removePopover();

    activeSpan = span;
    span.classList.add('is-open');

    const sugs = JSON.parse(span.getAttribute('data-sugs') || '[]');
    const isSpelling = span.getAttribute('data-spelling') === 'true';

    const el = document.createElement('div');
    el.className = 'demo-popover';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Suggestion');

    const body = document.createElement('div');
    body.className = 'demo-popover-body';
    sugs.forEach((word, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `demo-sug${idx === 0 ? ' is-primary' : ''}`;
      btn.textContent = word;
      btn.addEventListener('click', () => {
        span.replaceWith(document.createTextNode(word));
        removePopover();
        updateCount();
      });
      body.appendChild(btn);
    });

    const foot = document.createElement('div');
    foot.className = 'demo-popover-foot';

    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'demo-ghost';
    dismiss.textContent = 'Dismiss';
    dismiss.addEventListener('click', () => {
      span.replaceWith(document.createTextNode(span.textContent || ''));
      removePopover();
      updateCount();
    });
    foot.appendChild(dismiss);

    if (isSpelling) {
      const dict = document.createElement('button');
      dict.type = 'button';
      dict.className = 'demo-ghost';
      dict.textContent = '+ Dictionary';
      dict.addEventListener('click', () => {
        span.replaceWith(document.createTextNode(span.textContent || ''));
        removePopover();
        updateCount();
      });
      foot.appendChild(dict);
    }

    el.appendChild(body);
    el.appendChild(foot);

    el.addEventListener('mouseenter', () => clearTimeout(closeTimer));
    el.addEventListener('mouseleave', scheduleClose);

    canvas.appendChild(el);
    popover = el;

    const canvasRect = canvas.getBoundingClientRect();
    const spanRect = span.getBoundingClientRect();
    const left = Math.min(
      Math.max(12, spanRect.left - canvasRect.left),
      Math.max(12, canvasRect.width - el.offsetWidth - 12)
    );
    const top = spanRect.bottom - canvasRect.top + 6;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  function bindIssues() {
    canvas.querySelectorAll('.demo-issue').forEach((span) => {
      span.addEventListener('mouseenter', () => openPopover(span));
      span.addEventListener('click', (e) => {
        e.stopPropagation();
        openPopover(span);
      });
      span.addEventListener('mouseleave', scheduleClose);
    });
  }

  function resetDemo() {
    removePopover();
    canvas.innerHTML = INITIAL_HTML;
    bindIssues();
    updateCount();
  }

  resetBtn.addEventListener('click', resetDemo);
  document.addEventListener('click', (e) => {
    if (popover && !popover.contains(e.target) && e.target !== activeSpan) {
      removePopover();
    }
  });

  resetDemo();

  // Populate latest release tag & direct ZIP download URL from GitHub Releases API
  const dlBtn = document.getElementById('download-latest-btn');
  const versionTag = document.getElementById('latest-version-label');
  if (dlBtn && versionTag) {
    fetch('https://api.github.com/repos/meistro2k/clearwrite/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((release) => {
        if (!release || !release.tag_name) return;
        versionTag.textContent = release.tag_name;
        const zipAsset = (release.assets || []).find((a) =>
          /clearwrite-.*-chrome\.zip$/i.test(a.name)
        );
        if (zipAsset && zipAsset.browser_download_url) {
          dlBtn.setAttribute('href', zipAsset.browser_download_url);
          dlBtn.textContent = `Download ${release.tag_name} (.zip)`;
        }
      })
      .catch(() => {
        // Keep static link to /releases/latest on network/rate-limit failure
      });
  }
})();
