import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeControls,canPan,wheelAction,createCameraBatch} from '../controls.js';
const p=normalizeControls();assert.equal(p.panButton,'both');assert(canPan(1,p));assert(canPan(2,p));assert(!canPan(0,p));assert(canPan(2,{panButton:'right'}));assert(!canPan(1,{panButton:'right'}));assert(wheelAction({deltaY:25,ctrlKey:true},p).ctrlKey);
let q=[],out=[];let batch=createCameraBatch(cb=>{q.push(cb);return q.length},()=>{},data=>out.push(data));for(let i=0;i<100;i++)batch.push({deltaX:1,deltaY:2,ctrlKey:false},{clientX:i,clientY:0});assert.equal(q.length,1);q[0]();assert.equal(out.length,1);assert.equal(out[0].deltaX,100);assert.equal(out[0].deltaY,200);
const source=readFileSync(new URL('../controls.js',import.meta.url),'utf8');for(const token of ["make('details','settings-shortcuts')","dialog.showModal()","singleton('control-options')","singleton('collaboration-options')","else if(t==='board')activeTab='advanced'"])assert(source.includes(token));
console.log('Control regression and settings structure checks passed');
