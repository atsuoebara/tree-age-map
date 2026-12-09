/* Put the one existing account control beside the Runner's Rings title.
 * Keep the canonical auth lifecycle in index.html; do not duplicate credentials,
 * listeners, profile IDs or user data.
 */
(function () {
  'use strict';
  const header = document.querySelector('header');
  const slot = document.getElementById('rrHeaderAccount');
  const profile = document.getElementById('accountProfileArea');
  const root = document.getElementById('appRoot');
  const auth = document.getElementById('authArea');
  if (!header || !slot || !profile || !root || !auth) return;
  slot.hidden = true;
  slot.appendChild(profile);

  // Keep the privacy-safe invitation beside account settings in one compact row.
  const settingsButton = profile.querySelector('#accountSettingsButton');
  if (settingsButton && !profile.querySelector('#rrShareAppButton')) {
    const actions = document.createElement('div');
    actions.id = 'rrHeaderAccountActions';
    actions.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:5px;flex-wrap:nowrap;max-width:100%';
    profile.insertBefore(actions, settingsButton);
    actions.appendChild(settingsButton);

    const shareButton = document.createElement('button');
    shareButton.id = 'rrShareAppButton';
    shareButton.type = 'button';
    shareButton.setAttribute('aria-label', "Runner's Ringsを友達に紹介");
    shareButton.title = "Runner's Ringsを友達に紹介";
    shareButton.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:40px;max-width:100%;padding:6px 6px;border:1px solid #78eaff;background:#123349;color:#d9f8ff;border-radius:999px;font-size:10px;font-weight:800;white-space:nowrap;cursor:pointer;flex:0 0 auto';
    shareButton.innerHTML = '<span data-art-lang="ja">↗ 友達に紹介</span><span data-art-lang="en">↗ Share</span>';
    actions.appendChild(shareButton);

    shareButton.addEventListener('click', async () => {
      const english = document.documentElement.lang === 'en';
      const url = 'https://runnersrings.com/';
      const shareData = {
        title: "Runner's Rings",
        text: english
          ? 'Keep the roads you run on as a map of your running journey. Take a look at Runner’s Rings!'
          : '走った道を地図に重ねて、ランニングの積み重ねを残せるRunner’s Rings。よかったら見てみて！',
        url
      };

      if (typeof navigator.share === 'function') {
        try {
          await navigator.share(shareData);
          return;
        } catch (error) {
          if (error && error.name === 'AbortError') return;
        }
      }

      try {
        await navigator.clipboard.writeText(url);
        shareButton.innerHTML = english
          ? '<span>Link copied</span>'
          : '<span>リンクをコピーしました</span>';
        window.setTimeout(() => {
          shareButton.innerHTML = '<span data-art-lang="ja">↗ 友達に紹介</span><span data-art-lang="en">↗ Share</span>';
        }, 2200);
      } catch (error) {
        window.prompt(
          english ? 'Copy this link and send it to a friend:' : 'このリンクをコピーして友達に送ってね。',
          url
        );
      }
    });
  }

  function sync() {
    // The existing authentication routine controls these two roots.
    const signedIn = getComputedStyle(root).display !== 'none' &&
                     getComputedStyle(auth).display === 'none';
    slot.hidden = !signedIn;
    header.classList.toggle('rrHasAccount', signedIn);
  }
  const observer = new MutationObserver(sync);
  for (const element of [root, auth]) {
    observer.observe(element, {
      attributes: true,
      attributeFilter: ['style','hidden','class']
    });
  }
  window.addEventListener('pageshow', sync);
  sync();
})();
