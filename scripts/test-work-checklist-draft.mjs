import assert from 'node:assert/strict';
import {collectWorkChecklistDraft} from '../lib/work-checklist-draft.ts';
function root({label='',group='Nhóm A',edit=null}={}){
 const field=value=>({value});
 return {querySelector(selector){
  if(selector.includes('draft-edit='))return edit?{dataset:{checklistDraftEditId:edit.id},querySelector:s=>field(s.includes('edit-group')?edit.group:edit.label)}:null;
  if(selector.includes('draft-input='))return field(label);
  if(selector.includes('draft-group='))return field(group);
  return null;
 }};
}
const existing={id:'old-1',group_name:'Nhóm cũ',label:'Nội dung cũ',completed_at:'2026-12-26T00:00:00Z'};
assert.deepEqual(collectWorkChecklistDraft(root(),[]),[]);
assert.deepEqual(collectWorkChecklistDraft(root(),[existing]),[existing]);
const added=collectWorkChecklistDraft(root({label:'  Bước mới  '}),[existing]);
assert.equal(added.length,2);
assert.equal(added[1].label,'Bước mới');
assert.match(added[1].id,/^[0-9a-f-]{36}$/);
assert.equal(added[1].completed_at,null);
const updated=collectWorkChecklistDraft(root({edit:{id:'old-1',group:'Nhóm mới',label:'Đã sửa'},label:'Bước khác'}),[existing]);
assert.equal(updated.length,2);
assert.equal(updated[0].label,'Đã sửa');
assert.equal(updated[0].completed_at,existing.completed_at);
assert.equal(existing.label,'Nội dung cũ');
assert.throws(()=>collectWorkChecklistDraft(root({label:'Thiếu nhóm',group:''}),[]),/không hợp lệ/);
assert.throws(()=>collectWorkChecklistDraft(root({edit:{id:'old-1',group:'Nhóm',label:' '}}),[existing]),/Nhập đầy đủ/);
assert.throws(()=>collectWorkChecklistDraft(root({label:'Vượt giới hạn'}),Array.from({length:200},(_,i)=>({...existing,id:String(i)}))),/200/);
console.log('PASS: existing, pending add, pending edit, combined, validation and limit');
