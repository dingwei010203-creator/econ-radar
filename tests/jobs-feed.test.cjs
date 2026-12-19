const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const read = file => readFileSync(join(__dirname, '..', 'web', file), 'utf8');
const source = read('jobs.js');
const mergeSource = source.slice(source.indexOf('function mergeFeed(local)'), source.indexOf('async function persist(next)'));
const window = {};
runInNewContext(read('public-jobs.js'), { window });
const publicItems = window.RADAR_PUBLIC_JOBS.items;
const merge = local => runInNewContext(mergeSource + '\nmergeFeed(local)', { window, local });
assert.deepEqual(Array.from(merge({ items: [] }).items, x => x.id), Array.from(publicItems, x => x.id));

window.RADAR_PUBLIC_JOBS.items = [
  { id: 'a', url: 'shared' }, { id: 'b', url: 'shared' }, { id: 'b', url: 'duplicate' }
];
const result = merge({
  items: [
    { id: 'a', url: 'alternate' }, { id: 'placeholder', url: 'shared' },
    { id: 'local', url: 'local-site' }, { id: 'local-duplicate', url: 'local-site' }
  ],
  runs: ['retained']
});
assert.deepEqual(Array.from(result.items, x => x.id), ['a', 'b', 'local']);
assert.equal(result.runs[0], 'retained');
console.log('PASS: distinct roles sharing an announcement survive feed merging');
