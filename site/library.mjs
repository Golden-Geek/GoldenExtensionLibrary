export function installLink(scheme, packageId, version) {
  const query = new URLSearchParams({ package: packageId, version });
  return scheme + '://extensions/install?' + query;
}

export function releaseOrder(left, right) {
  const split = (version) => {
    const [main, ...prerelease] = version.split('+')[0].split('-');
    return [main.split('.').map(BigInt), prerelease.join('-').split('.').filter(Boolean)];
  };
  const [a, preA] = split(left.version);
  const [b, preB] = split(right.version);
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? -1 : 1;
  }
  if (!preA.length || !preB.length) return preA.length ? 1 : preB.length ? -1 : 0;
  for (let i = 0; i < Math.min(preA.length, preB.length); i++) {
    if (preA[i] === preB[i]) continue;
    const numericA = /^\d+$/.test(preA[i]);
    const numericB = /^\d+$/.test(preB[i]);
    if (numericA && numericB) return BigInt(preA[i]) > BigInt(preB[i]) ? -1 : 1;
    if (numericA !== numericB) return numericA ? 1 : -1;
    return preA[i] > preB[i] ? -1 : 1;
  }
  return preB.length - preA.length;
}

export function matches(pkg, app, tag, query) {
  const release = pkg.latest;
  const haystack = [release.name, pkg.id, release.author, release.summary, ...release.tags].join(' ').toLowerCase();
  return (!app || pkg.apps.includes(app)) &&
    (!tag || release.tags.includes(tag)) &&
    query.toLowerCase().trim().split(/\s+/).every(word => haystack.includes(word));
}

function node(tag, className = '', text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

function action(label, className, href) {
  const item = node(href ? 'a' : 'button', 'button ' + className, label);
  if (href) item.href = href;
  else item.type = 'button';
  return item;
}

function image(source, caption, className = '') {
  const item = node('img', className);
  item.src = source;
  item.alt = caption;
  item.loading = 'lazy';
  return item;
}

function openActions(pkg, release, apps, selected) {
  return pkg.apps.filter(app => apps[app].scheme && (!selected || app === selected)).map(app =>
    action('Open in ' + apps[app].name, 'primary', installLink(apps[app].scheme, pkg.id, release.version)));
}

function downloadAction(release) {
  const label = 'Download ' + release.name + ' ' + release.version;
  const link = action('', 'secondary icon-button', release.url);
  link.setAttribute('aria-label', label);
  link.title = label;
  const icon = node('img');
  icon.src = 'download.svg';
  icon.alt = '';
  link.append(icon);
  return link;
}

function dependencyList(release, names) {
  if (!release.dependencies?.length) return [];
  const section = node('div', 'dependencies');
  const list = node('ul');
  list.setAttribute('role', 'list');
  for (const { id, range, optional } of release.dependencies) {
    const row = node('li');
    row.append(node('span', 'dependency-name', names.get(id) ?? id), node('code', 'dependency-range', range));
    if (optional) row.append(node('span', 'dependency-optional', 'Optional'));
    list.append(row);
  }
  section.append(node('h3', '', 'Dependencies'), list);
  return [section];
}

function releaseFacts(pkg, release, apps) {
  const facts = node('dl', 'release-facts');
  const size = release.size >= 1024 * 1024
    ? (release.size / (1024 * 1024)).toFixed(1) + ' MiB'
    : (release.size / 1024).toFixed(1) + ' KiB';
  for (const [label, value] of [
    ['Author', release.author],
    ['Applications', pkg.apps.map(app => apps[app].name).join(', ')],
    ['Package ID', pkg.id],
    ['Download size', size]
  ]) {
    const item = node('div');
    item.append(node('dt', '', label), node('dd', '', value));
    facts.append(item);
  }
  return facts;
}

function showDetails(pkg, apps, selected, names) {
  const dialog = document.querySelector('#details');
  const body = document.querySelector('#detail-body');
  const title = document.querySelector('#detail-title');
  const controls = node('label', 'release-control', 'Version');
  const version = node('select');
  for (const release of pkg.releases) version.add(new Option(release.version, release.version));
  version.value = pkg.latest.version;
  controls.append(version);
  const content = node('div', 'release-content');
  function renderRelease() {
    const release = pkg.releases.find(item => item.version === version.value);
    title.textContent = release.name;
    const screenshots = node('div', 'screenshots');
    for (const { name, caption } of release.screenshots) {
      const figure = node('figure');
      figure.append(image('media/' + name, ''), node('figcaption', 'caption', caption));
      screenshots.append(figure);
    }
    const actions = node('div', 'actions');
    actions.append(
      ...openActions(pkg, release, apps, selected),
      action('GitHub repository', 'secondary', pkg.repository),
      downloadAction(release)
    );
    if (release.website && release.website !== pkg.repository) {
      actions.insertBefore(action('Project website', 'secondary', release.website), actions.lastElementChild);
    }
    const digest = node('details', 'archive-digest');
    digest.append(node('summary', '', 'SHA-256 checksum'), node('code', '', release.sha256));
    content.replaceChildren(
      node('p', 'summary', release.description || release.summary),
      releaseFacts(pkg, release, apps), ...dependencyList(release, names), actions, digest
    );
    if (screenshots.childElementCount) content.append(screenshots);
  }
  version.addEventListener('change', renderRelease);
  renderRelease();
  body.replaceChildren(controls, content);
  dialog.showModal();
}

function card(pkg, apps, selected, names) {
  const release = pkg.latest;
  const article = node('article', 'card');
  const cover = node('div', 'cover');
  const screenshot = release.screenshots[0];
  cover.append(screenshot
    ? image('media/' + screenshot.name, screenshot.caption)
    : image(release.icon ? 'media/' + release.icon : 'extension.svg', '', 'symbol'));
  const copy = node('div', 'copy');
  const heading = node('div', 'card-heading');
  if (release.icon && screenshot) heading.append(image('media/' + release.icon, '', 'card-icon'));
  const title = node('h2');
  const open = node('button', 'card-open', release.name);
  open.type = 'button';
  open.setAttribute('aria-haspopup', 'dialog');
  open.setAttribute('aria-controls', 'details');
  open.addEventListener('click', () => showDetails(pkg, apps, selected, names));
  title.append(open);
  heading.append(title);
  const labels = node('ul', 'labels');
  for (const app of pkg.apps) labels.append(node('li', 'app-label', apps[app].name));
  for (const tag of release.tags) labels.append(node('li', '', tag));
  const more = action('Versions', 'secondary');
  more.setAttribute('aria-label', 'Versions of ' + release.name);
  more.addEventListener('click', () => showDetails(pkg, apps, selected, names));
  const actions = node('div', 'actions');
  actions.append(...openActions(pkg, release, apps, selected), more, downloadAction(release));
  copy.append(heading, node('p', 'byline', release.author + ' · ' + release.version), labels,
    node('p', 'summary', release.summary), ...dependencyList(release, names), actions);
  article.append(cover, copy);
  return article;
}

async function mount() {
  const search = document.querySelector('#search');
  const app = document.querySelector('#app');
  const tag = document.querySelector('#tag');
  const count = document.querySelector('#count');
  const grid = document.querySelector('#grid');
  document.querySelector('.filters').addEventListener('submit', event => event.preventDefault());
  try {
    const response = await fetch('library.json');
    if (!response.ok) throw new Error('Library unavailable');
    const { apps, packages, expiresAt } = await response.json();
    for (const [id, info] of Object.entries(apps)) app.add(new Option(info.name, id));
    for (const pkg of packages) {
      pkg.releases.sort(releaseOrder);
      pkg.latest = pkg.releases.find(release => !release.version.split('+')[0].includes('-')) ?? pkg.releases[0];
    }
    packages.sort((a, b) => a.latest.name.localeCompare(b.latest.name));
    const names = new Map(packages.map(pkg => [pkg.id, pkg.latest.name]));
    const params = new URLSearchParams(location.search);
    app.value = Object.hasOwn(apps, params.get('app')) ? params.get('app') : '';
    search.value = params.get('q') ?? '';
    function categories() {
      const previous = tag.value;
      tag.replaceChildren(new Option('All categories', ''));
      const tags = new Set(packages.filter(pkg => !app.value || pkg.apps.includes(app.value))
        .flatMap(pkg => pkg.latest.tags));
      for (const value of [...tags].sort()) tag.add(new Option(value, value));
      tag.value = tags.has(previous) ? previous : '';
    }
    const stale = Date.now() / 1000 >= expiresAt;
    function render() {
      const visible = packages.filter(pkg => matches(pkg, app.value, tag.value, search.value));
      grid.replaceChildren(...visible.map(pkg => card(pkg, apps, app.value, names)));
      const total = visible.length;
      count.textContent = (total ? total + (total === 1 ? ' extension' : ' extensions') : 'No matching extensions') +
        (stale ? ' · Catalog is out of date' : '');
    }
    categories();
    if ([...tag.options].some(option => option.value === params.get('tag'))) tag.value = params.get('tag');
    app.addEventListener('change', () => { categories(); render(); });
    tag.addEventListener('change', render);
    search.addEventListener('input', render);
    render();
  } catch {
    count.textContent = 'The extension library could not be loaded. Reload to try again.';
  }
}

if (typeof document !== 'undefined') void mount();
