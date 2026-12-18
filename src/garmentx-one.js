const STORAGE_KEY = 'garmentx-one-network-demo-v1';

const starterPosts = [
  {
    id: 'gx-post-1',
    author: 'GarmentX One Industry Desk',
    role: 'Industry Updates',
    company: 'GarmentX One',
    time: 'Welcome post',
    text: 'Welcome to GarmentX One — a professional network designed for garment and textile industry owners, buyers, suppliers and professionals. Introduce your company and the opportunities you are looking for.',
    tag: 'Community',
    likes: 18,
    comments: 4
  },
  {
    id: 'gx-post-2',
    author: 'Sample Apparel Manufacturer',
    role: 'Factory Owner',
    company: 'Demo company · illustrative profile',
    time: 'Sample post',
    text: 'We are exploring responsible sourcing partnerships and long-term buyer relationships. Use the Buyer & Supplier Network to discover relevant business connections.',
    tag: 'Buyer & Supplier',
    likes: 9,
    comments: 2
  },
  {
    id: 'gx-post-3',
    author: 'GarmentX One Product Team',
    role: 'Product Updates',
    company: 'GarmentX One',
    time: 'Product preview',
    text: 'The first release will focus on professional profiles, company pages, industry posts, connections and buyer/supplier discovery. Marketplace transactions and factory operations will be introduced in later, separately tested phases.',
    tag: 'Product Roadmap',
    likes: 12,
    comments: 3
  }
];

function readState() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      posts: Array.isArray(value.posts) ? value.posts.filter(p =>
        p && typeof p.id === 'string' && typeof p.text === 'string' &&
        p.text.length <= 2000 && typeof p.author === 'string' &&
        Number.isSafeInteger(p.likes) && p.likes >= 0
      ) : [],
      liked: Array.isArray(value.liked) ? value.liked.filter(x => typeof x === 'string') : [],
      connections: Array.isArray(value.connections) ? value.connections.filter(x => typeof x === 'string') : []
    };
  } catch {
    return { posts: [], liked: [], connections: [] };
  }
}

let state = readState();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    alert('This browser could not save the demo changes. No cloud account or server data was changed.');
    return false;
  }
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function allPosts() {
  const custom = state.posts.slice().reverse();
  return [...custom, ...starterPosts];
}

export function renderGarmentXOne() {
  const posts = allPosts();
  const connectionCount = 128 + state.connections.length;
  return `
    <section class="gx-hero">
      <div>
        <div class="gx-kicker">BK-BUSICARE PRESENTS</div>
        <h2>GarmentX One</h2>
        <p>Professional networking for the global garment industry.</p>
        <div class="gx-hero-actions"><span>Bangladesh first · Global vision</span><span class="gx-live-label">Interactive prototype</span></div>
      </div>
      <div class="gx-monogram" aria-hidden="true">GX</div>
    </section>
    <div class="gx-notice"><b>Prototype mode</b> — sample profiles and posts are illustrative. Posts and likes you create are saved only in this browser; no real accounts, messages or connections are sent.</div>
    <div class="gx-layout">
      <aside class="gx-card gx-profile-card">
        <div class="gx-profile-cover"></div>
        <div class="gx-avatar">GX</div>
        <h3>GarmentX One Member</h3>
        <p class="gx-muted">Garment & Textile Industry Professional</p>
        <div class="gx-profile-stats"><span><b>${connectionCount}</b> Connections</span><span><b>11</b> Business modules</span></div>
        <button type="button" class="gx-outline-btn" data-gx-action="profile">Preview professional profile</button>
      </aside>
      <section class="gx-feed-column">
        <form class="gx-card gx-compose" id="gx-post-form">
          <label for="gx-post-text">Share an industry update</label>
          <textarea id="gx-post-text" name="post" maxlength="2000" required placeholder="Share a business update, sourcing requirement or industry insight…"></textarea>
          <div class="gx-compose-footer"><small>Posts are local demo content only.</small><button class="gx-primary-btn" type="submit">Publish demo post</button></div>
        </form>
        <div class="gx-feed-heading"><div><h3>Industry Feed</h3><p>Updates from garment and textile professionals</p></div><span class="gx-count">${posts.length} posts</span></div>
        <div class="gx-post-list">
          ${posts.map(post => `
            <article class="gx-card gx-post">
              <div class="gx-post-head"><div class="gx-avatar gx-avatar-small">${escapeHtml(post.author.slice(0,2).toUpperCase())}</div><div class="gx-post-author"><b>${escapeHtml(post.author)}</b><small>${escapeHtml(post.role)} · ${escapeHtml(post.company)}</small><small>${escapeHtml(post.time)}</small></div><span class="gx-tag">${escapeHtml(post.tag || 'Industry')}</span></div>
              <p class="gx-post-text">${escapeHtml(post.text)}</p>
              <div class="gx-post-meta"><span>${post.likes + (state.liked.includes(post.id) ? 1 : 0)} reactions</span><span>${post.comments} comments · Demo</span></div>
              <div class="gx-post-actions"><button type="button" data-gx-like="${escapeHtml(post.id)}" class="${state.liked.includes(post.id) ? 'is-liked' : ''}">${state.liked.includes(post.id) ? '♥ Liked' : '♡ Like'}</button><button type="button" data-gx-comment="${escapeHtml(post.id)}">Comment</button><button type="button" data-gx-share="${escapeHtml(post.id)}">Share</button></div>
            </article>`).join('')}
        </div>
      </section>
      <aside class="gx-right-column">
        <div class="gx-card gx-side-card"><h3>Grow your industry network</h3><p>Connect with manufacturers, sourcing teams, buyers and suppliers.</p>
          <div class="gx-suggestion"><div class="gx-avatar gx-avatar-small">MF</div><div><b>Manufacturers</b><small>Factory owners & production teams</small></div><button type="button" data-gx-connect="manufacturers">${state.connections.includes('manufacturers') ? 'Requested' : 'Connect'}</button></div>
          <div class="gx-suggestion"><div class="gx-avatar gx-avatar-small">BY</div><div><b>Buyers & sourcing</b><small>Brands, retailers & sourcing offices</small></div><button type="button" data-gx-connect="buyers">${state.connections.includes('buyers') ? 'Requested' : 'Connect'}</button></div>
          <div class="gx-suggestion"><div class="gx-avatar gx-avatar-small">SP</div><div><b>Suppliers</b><small>Fabric, yarn & accessories vendors</small></div><button type="button" data-gx-connect="suppliers">${state.connections.includes('suppliers') ? 'Requested' : 'Connect'}</button></div>
        </div>
        <div class="gx-card gx-side-card"><h3>GarmentX One services</h3><ol class="gx-service-list">
          <li>Garments Business Management</li><li>B2B & B2C Marketplace</li><li>E-commerce Business Services</li><li>Buyer & Supplier Network</li><li>Production & Inventory</li><li>Accounting & Finance</li><li>HR & Payroll</li><li>Import & Export</li><li>Digital Marketing</li><li>AI Automation</li><li>Business Analytics</li>
        </ol></div>
      </aside>
    </div>
    <div class="gx-card gx-roadmap"><h3>Next modules in the build plan</h3><div class="gx-roadmap-grid"><span>Company pages & verification</span><span>Direct messaging</span><span>Buyer / supplier directory</span><span>Marketplace listings & RFQs</span><span>E-commerce order automation</span><span>AI customer service inbox</span></div></div>
    <div class="gx-modal" id="gx-modal" hidden role="dialog" aria-modal="true" aria-labelledby="gx-modal-title"><div class="gx-modal-panel"><button type="button" class="gx-modal-close" data-gx-close aria-label="Close">×</button><h3 id="gx-modal-title">Profile preview</h3><p>This is a prototype profile. Secure registration, company verification and real connections will be implemented with the authentication and database layer.</p><button type="button" class="gx-primary-btn" data-gx-close>Close</button></div></div>
  `;
}

export function bindGarmentXOne() {
  const form = document.querySelector('#gx-post-form');
  if (form) form.onsubmit = event => {
    event.preventDefault();
    const field = form.elements.post;
    const text = String(field.value || '').trim();
    if (!text || text.length > 2000) return;
    state.posts.push({
      id: 'gx-user-' + Date.now(),
      author: 'You · Demo member',
      role: 'Industry professional',
      company: 'Personal profile',
      time: 'Just now',
      text,
      tag: 'Community',
      likes: 0,
      comments: 0
    });
    if (persist()) {
      const app = document.querySelector('#view');
      if (app) app.innerHTML = renderGarmentXOne();
      bindGarmentXOne();
    }
  };

  document.querySelectorAll('[data-gx-like]').forEach(button => {
    button.onclick = () => {
      const id = button.dataset.gxLike;
      state.liked = state.liked.includes(id) ? state.liked.filter(item => item !== id) : [...state.liked, id];
      if (persist()) {
        const app = document.querySelector('#view');
        if (app) app.innerHTML = renderGarmentXOne();
        bindGarmentXOne();
      }
    };
  });

  document.querySelectorAll('[data-gx-connect]').forEach(button => {
    button.onclick = () => {
      const id = button.dataset.gxConnect;
      if (!state.connections.includes(id)) state.connections.push(id);
      if (persist()) {
        const app = document.querySelector('#view');
        if (app) app.innerHTML = renderGarmentXOne();
        bindGarmentXOne();
        alert('Demo request saved in this browser only. No real connection request was sent.');
      }
    };
  });

  document.querySelectorAll('[data-gx-comment], [data-gx-share]').forEach(button => {
    button.onclick = () => alert('Comments and sharing will be enabled after member accounts and moderation are implemented.');
  });

  document.querySelectorAll('[data-gx-action="profile"]').forEach(button => {
    button.onclick = () => {
      const modal = document.querySelector('#gx-modal');
      if (modal) modal.hidden = false;
    };
  });
  document.querySelectorAll('[data-gx-close]').forEach(button => {
    button.onclick = () => {
      const modal = document.querySelector('#gx-modal');
      if (modal) modal.hidden = true;
    };
  });
}
