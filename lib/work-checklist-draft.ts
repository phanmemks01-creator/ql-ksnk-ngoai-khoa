export type WorkChecklistItem={id:string;group_name:string;label:string;completed_at:string|null;completed_name?:string|null};
type Item=WorkChecklistItem;
// Collect pending inputs as part of saving the new task, without creating a second database request.
export function collectWorkChecklistDraft(root:ParentNode,items:Item[]):Item[]{
 const result=items.map(x=>({...x}));
 const edit=root.querySelector<HTMLElement>('[data-checklist-draft-edit="true"]');
 if(edit){const item=result.find(x=>x.id===edit.dataset.checklistDraftEditId);const group=edit.querySelector<HTMLInputElement>('[data-checklist-edit-group]')?.value.trim()||'';const label=edit.querySelector<HTMLTextAreaElement>('[data-checklist-edit-label]')?.value.trim()||'';if(!item||!group||!label||group.length>180||label.length>1000)throw Error('Nhập đầy đủ tên danh sách và nội dung đang sửa trong Checklist.');item.group_name=group;item.label=label;}
 const label=root.querySelector<HTMLInputElement>('[data-checklist-draft-input="true"]')?.value.trim()||'';
 if(label){const group=root.querySelector<HTMLInputElement>('[data-checklist-draft-group="true"]')?.value.trim()||'';if(!group||group.length>180||label.length>1000)throw Error('Tên danh sách hoặc nội dung kiểm tra không hợp lệ.');if(result.length>=200)throw Error('Tối đa 200 nội dung kiểm tra.');result.push({id:crypto.randomUUID(),group_name:group,label,completed_at:null});}
 return result;
}
