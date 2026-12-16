import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {observedGeography,formatValue} from '../site/post-election-map-core.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const context={};runInNewContext(read('site/vendor/d3.min.js'),context);runInNewContext(read('site/vendor/topojson.min.js'),context);
const topology=JSON.parse(read('site/vendor/counties.json')),data=JSON.parse(read('data/cec-2026-observed.json'));
const source=context.topojson.feature(topology,topology.objects.map).features;
const fs=observedGeography(data,source);
assert.equal(fs.length,22);
assert.equal(fs.reduce((n,f)=>n+f.properties.result.ranked.length,0),81);
assert.equal(fs.filter(f=>f.properties.result.turnout!==null).length,2);
const newTaipei=fs.find(f=>f.properties.name==='新北市').properties.result;
assert.ok(Math.abs(newTaipei.margin-(1120555-1055630)/2188018*100)<1e-9);
assert.equal(formatValue(null,'turnout'),'待核');
const main=fs.filter(f=>!['澎湖縣','金門縣','連江縣'].includes(f.properties.name));
const proj=context.d3.geoMercator().fitExtent([[22,18],[460,682]],{type:'FeatureCollection',features:main});
for(const f of main){const p=context.d3.geoPath(proj)(f);assert.ok(p&&p.length>30&&!/NaN|Infinity/.test(p));}
for(const f of fs.filter(f=>!main.includes(f))){const p=context.d3.geoPath(context.d3.geoMercator().fitExtent([[0,0],[160,160]],f))(f);assert.ok(p&&p.length>30&&!/NaN|Infinity/.test(p));}
const bad=structuredClone(data);bad.counties[0].valid_votes++;assert.throws(()=>observedGeography(bad,source));
const missing=structuredClone(data);missing.counties.pop();assert.throws(()=>observedGeography(missing,source));
const duplicate=structuredClone(source);duplicate[1].properties.id=duplicate[0].properties.id;assert.throws(()=>observedGeography(data,duplicate));
console.log('Observed GIS tests: 22 county geometries, 81 candidates, 2 turnout records, all geometry paths checked.');
