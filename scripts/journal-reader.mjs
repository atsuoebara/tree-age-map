export function validSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9][a-z0-9_-]{0,119}$/i.test(slug);
}
export function safeImage(value, origin) {
  try {
    const url = new URL(value);
    return url.origin === origin && url.protocol === 'https:' &&
      url.pathname.startsWith('/storage/v1/object/public/journal-images/') ? url.href : null;
  } catch { return null; }
}
export async function loadPublished(slug, origin, key, fetcher = fetch) {
  if (!validSlug(slug)) return null;
  const url = new URL('/rest/v1/journal_posts', origin);
  url.search = new URLSearchParams({
    select:'slug,title_ja,title_en,summary_ja,summary_en,body_ja,body_en,image_url,gallery_urls,category,published_at,status',
    slug:'eq.' + slug, status:'eq.published', limit:'1'
  });
  const response = await fetcher(url.href, { headers: { apikey: key } });
  if (!response.ok) throw new Error('Article unavailable');
  const rows = await response.json();
  const post = Array.isArray(rows) ? rows[0] : null;
  return post && post.slug === slug && post.status === 'published' ? post : null;
}

if (typeof document !== 'undefined') {
  const origin = 'https://fhwvntpzwyenendhcgbw.supabase.co';
  const key = "sb_publishable_8ZhwV5lVHGbud8v6AS3YBQ_C78JbXyM";
  const el = (id) => document.getElementById(id);
  const slug = new URL(location.href).searchParams.get('slug');
  let post;
  function render(lang) {
    if (!post) return;
    document.documentElement.lang = lang;
    const value = (field) => post[field + '_' + lang] || post[field + '_' + (lang === 'ja' ? 'en' : 'ja')] || '';
    el('title').textContent = value('title') || 'Journal';
    document.title = el('title').textContent + ' | Rings Journal';
    el('summary').textContent = value('summary');
    el('body').textContent = value('body');
    el('category').textContent = post.category || 'Journal';
    el('date').textContent = String(post.published_at || '').slice(0, 10);
    el('date').dateTime = el('date').textContent;
    const image = safeImage(post.image_url, origin);
    if (image) { el('hero').src = image; el('hero').hidden = false; }
    el('gallery').replaceChildren();
    if (post.category === 'rings-people' && Array.isArray(post.gallery_urls)) {
      for (const value of post.gallery_urls.slice(0, 4)) {
        const src = safeImage(value, origin);
        if (!src) continue;
        const image = document.createElement('img');
        image.src = src; image.alt = ''; image.loading = 'lazy';
        el('gallery').append(image);
      }
    }
    el('status').hidden = true;
    document.querySelector('article').hidden = false;
  }
  el('ja').onclick = () => render('ja');
  el('en').onclick = () => render('en');
  loadPublished(slug, origin, key).then((result) => {
    post = result;
    if (!post) { el('status').textContent = '公開記事が見つかりません / Article not found'; return; }
    render('ja');
  }).catch(() => {
    el('status').textContent = '記事を読み込めませんでした。再読み込みしてください。 / Unable to load article. Please retry.';
  });
}

