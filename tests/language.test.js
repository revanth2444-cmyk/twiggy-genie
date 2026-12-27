import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeFoodRequest } from '../lib/language.js';
test('common Hinglish food phrases normalize for discovery',()=>{
  assert.equal(normalizeFoodRequest('tez teekha khana 300 ke andar moongfali ke bina'),'spicy food under 300 without peanut');
  assert.equal(normalizeFoodRequest('mujhe do paneer biryani chahiye'),'order two paneer biryani');
  assert.equal(normalizeFoodRequest('kam teekha khana'),'mild food');
});
