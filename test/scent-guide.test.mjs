import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scentMatch, searchScent } from '../public/scent-guide.js';
import { translate } from '../public/i18n.js';
import { products } from '../data/catalog.mjs';

const answers={liked:'woody',avoided:'sweet',presence:'vivid',occasion:'evening',category:'any'};
const evergreen={id:'evergreen',name:'Evergreen',brand:'Test',profile:{strengths:{woody:90,sweet:21,amber:66},top:['Cedro']}};
const vanilla={id:'vanilla',name:'Vanilla',brand:'Test',profile:{strengths:{woody:85,sweet:90},base:['Baunilha']}};

test('catalog scent matching gives priority to liked and avoided accords',()=>{
  const best=scentMatch(evergreen,answers);
  const excluded=scentMatch(vanilla,answers);
  assert.ok(best.score>excluded.score);
  assert.equal(best.liked,90);
  assert.equal(excluded.avoidance,10);
  assert.equal(scentMatch({},answers),null);
  assert.equal(scentMatch(evergreen,{...answers,avoided:'woody'}),null);
});

test('catalog guide finds notes in PT and EN without inventing products',()=>{
  const pool=[evergreen,vanilla,{...evergreen,id:'evergreen-decant'}];
  const english=term=>translate('en',term);
  assert.deepEqual(searchScent(pool,'amadeirado sem baunilha',answers,english).map(p=>p.id),['evergreen']);
  assert.deepEqual(searchScent(pool,'woody without vanilla',answers,english).map(p=>p.id),['evergreen']);
  assert.deepEqual(searchScent(pool,'perfume para mim',answers,english),[]);
  assert.deepEqual(searchScent(pool,'quantumxyz',answers,english),[]);
  assert.equal(searchScent(products,'YB Promise',answers,english)[0].name,'YB Promise');
  assert.equal(searchScent(products,'Promise combina comigo?',answers,english)[0].name,'YB Promise');
});
