import assert from 'node:assert/strict';
import test from 'node:test';
import { installLink, matches, releaseOrder } from '../site/library.mjs';

test('links preserve an exact GitHub release and are app-specific', () => {
  const repository = 'https://github.com/Golden-Geek/Slime';
  const link = new URL(installLink('mapgyver', repository, '2.0.0-rc.2+build.4'));
  assert.equal(link.protocol, 'mapgyver:');
  assert.equal(link.hostname, 'extensions');
  assert.equal(link.pathname, '/install');
  assert.equal(link.searchParams.get('repository'), repository);
  assert.equal(link.searchParams.get('version'), '2.0.0-rc.2+build.4');
});

test('all active filters constrain the result', () => {
  const pkg = {
    id: 'studio.slime', apps: ['mapgyver'],
    latest: { name: 'Slime', author: 'Golden Geek', summary: 'Particle trails', tags: ['Simulation'] }
  };
  assert(matches(pkg, 'mapgyver', 'Simulation', ' golden TRAILS '));
  assert(!matches(pkg, 'chataigne', 'Simulation', 'slime'));
  assert(!matches(pkg, 'mapgyver', 'Utility', 'slime'));
  assert(!matches(pkg, '', '', 'map point'));
});

test('release options follow descending SemVer precedence', () => {
  const versions = ['1.2.0', '1.2.0-rc.10', '1.11.0', '1.2.0-rc.2', '1.2.0-rc', '1.2.0-rc.alpha'];
  assert.deepEqual(versions.map(version => ({ version })).sort(releaseOrder).map(row => row.version),
    ['1.11.0', '1.2.0', '1.2.0-rc.alpha', '1.2.0-rc.10', '1.2.0-rc.2', '1.2.0-rc']);
});
