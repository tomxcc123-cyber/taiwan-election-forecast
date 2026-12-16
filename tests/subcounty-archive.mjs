import assert from 'node:assert/strict';import{readFileSync}from'node:fs';import{runInNewContext}from'node:vm';import{validateDistricts}from'../site/subcounty-archive-core.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');const json=p=>JSON.parse(read(p));
const data=json('data/cec-2026-new-taipei-districts.json'),county=json('data/cec-2026-observed.json').counties.find(c=>c.name==='新北市'),top=json('site/vendor/towns/towns-65000.json'),geo=top.objects.map.geometries;
assert.equal(validateDistricts(data,county,geo).records.length,29);
const bad=structuredClone(data);bad.records[0].candidates[0].votes++;assert.throws(()=>validateDistricts(bad,county,geo));
const wrong=structuredClone(data);wrong.records[0].geometry_id=wrong.records[1].geometry_id;assert.throws(()=>validateDistricts(wrong,county,geo));
const miss=structuredClone(data);miss.records.pop();assert.throws(()=>validateDistricts(miss,county,geo));
const ctx={};runInNewContext(read('site/vendor/d3.min.js'),ctx);runInNewContext(read('site/vendor/topojson.min.js'),ctx);const fs=ctx.topojson.feature(top,top.objects.map).features,proj=ctx.d3.geoMercator().fitExtent([[18,18],[662,502]],{type:'FeatureCollection',features:fs});for(const f of fs){const p=ctx.d3.geoPath(proj)(f);assert.ok(p&&p.length>30&&!/NaN|Infinity/.test(p))}
console.log('29 district records, exact candidate and profile rollups, 29 GIS paths checked.');
