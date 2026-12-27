import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { checkedPayload, fetchArchive, keys } from './catalog.mjs';

const root = resolve(import.meta.dirname, '..');
const read = async (path) => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const output = resolve(root, 'dist');

// Golden archives use stored ZIP entries. Extract only listed raster media from
// the digest-matched archive, without filesystem paths supplied by the package.
export function cardMedia(archive, manifest) {
	const images = new Map([
		...(manifest.presentation?.icon ? [[manifest.presentation.icon, '']] : []),
		...(manifest.presentation?.screenshots ?? []).map(({ path, caption }) => [path, caption])
	]);
	const orderedPaths = [...images.keys()];
	const media = new Map();
	for (let cursor = 0; images.size && cursor + 30 <= archive.length;) {
		if (archive.readUInt32LE(cursor) !== 0x04034b50) break;
		assert.equal(archive.readUInt16LE(cursor + 8), 0);
		const size = archive.readUInt32LE(cursor + 18);
		const nameStart = cursor + 30;
		const nameEnd = nameStart + archive.readUInt16LE(cursor + 26);
		const start = nameEnd + archive.readUInt16LE(cursor + 28);
		const path = archive.toString('utf8', nameStart, nameEnd);
		cursor = start + size;
		assert(cursor <= archive.length);
		if (!images.has(path)) continue;
		const caption = images.get(path);
		images.delete(path);
		const extension = path.split('.').at(-1).toLowerCase();
		if (!['png', 'jpg', 'jpeg', 'webp'].includes(extension) || size > 4 * 1024 * 1024) continue;
		const data = archive.subarray(start, cursor);
		const digest = createHash('sha256').update(data).digest('hex');
		assert.equal(manifest.files.find(file => file.path === path)?.sha256, digest);
		media.set(path, { name: digest + '.' + extension, data, caption, icon: path === manifest.presentation.icon });
	}
	return orderedPaths.flatMap(path => media.has(path) ? [media.get(path)] : []);
}

export async function build() {
	const envelope = await read('catalog/v1.json');
	const catalog = JSON.parse(checkedPayload(envelope, keys()));
	const policy = await read('catalog/releases.json');
	const apps = await read('catalog/apps.json');
	for (const [id, app] of Object.entries(apps)) {
		assert.match(id, /^[a-z][a-z0-9-]*$/);
		assert(typeof app.name === 'string' && app.name.trim());
		assert(app.scheme === null || (app.scheme === id && !['http', 'https', 'data', 'javascript', 'file'].includes(id)));
	}
	assert.equal(catalog.format, 'golden.catalog/1');
	assert.equal(catalog.sequence, policy.sequence);
	assert.equal(catalog.publishedAt, Date.parse(policy.publishedAt) / 1000);
	assert.equal(catalog.expiresAt, Date.parse(policy.expiresAt) / 1000);
	assert.equal(catalog.packages.length, policy.packages.length);
	await cp(resolve(root, 'site'), output, { recursive: true });
	await mkdir(resolve(output, 'media'), { recursive: true });
	await mkdir(resolve(output, 'catalog'), { recursive: true });
	await cp(resolve(root, 'catalog/v1.json'), resolve(output, 'catalog/v1.json'));
	const packages = [];
	for (const entry of catalog.packages) {
		const registration = policy.packages.find(({ id }) => id === entry.id);
		assert(registration);
		assert.equal(entry.publisher, registration.publisher);
		assert.equal(entry.repository, 'https://github.com/' + registration.publisher + '/' + registration.repository);
		assert.deepEqual(entry.apps, registration.apps);
		assert(entry.apps.length && entry.apps.every(app => Object.hasOwn(apps, app)));
		assert.equal(entry.releases.length, registration.releases.length);
		const releases = [];
		for (const release of entry.releases) {
			const { manifest, size, sha256, url, withdrawn } = release;
			const recorded = registration.releases.find(({ version }) => version === manifest.version);
			assert(recorded);
			assert.equal(url, entry.repository + '/releases/download/v' + manifest.version + '/' + recorded.asset);
			assert.equal(recorded.sha256, sha256);
			assert.equal(recorded.withdrawn, withdrawn);
			if (withdrawn) continue;
			const archive = await fetchArchive(url, sha256, size);
			const media = cardMedia(archive, manifest);
			for (const item of media) await writeFile(resolve(output, 'media', item.name), item.data);
			const { presentation } = manifest;
			releases.push({
				version: manifest.version, url, size, sha256,
				name: manifest.name,
				author: presentation?.author ?? entry.publisher,
				summary: presentation?.summary ?? manifest.description ?? '',
				description: manifest.description ?? '',
				website: presentation?.website,
				tags: presentation?.tags ?? [],
				dependencies: (manifest.dependencies ?? []).map(({ id, range, optional }) => ({ id, range, optional })),
				icon: media.find(item => item.icon)?.name,
				screenshots: media.filter(item => !item.icon).map(({ name, caption }) => ({ name, caption }))
			});
		}
		if (releases.length) packages.push({ id: entry.id, apps: entry.apps, repository: entry.repository, releases });
	}
	await writeFile(resolve(output, 'library.json'), JSON.stringify({ apps, packages, expiresAt: catalog.expiresAt }) + '\n');
	console.log('Built', packages.length, 'extensions from catalog revision', catalog.sequence);
}

if (import.meta.main) await build();
