import {
  newQuickJSWASMModuleFromVariant,
  shouldInterruptAfterDeadline,
} from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import { validatePacket } from './team-script'

type Tab = {
  id: string
  gid: string
  name: string
  rows: string[][]
  timezone?: string
}
let engine: ReturnType<typeof newQuickJSWASMModuleFromVariant> | undefined

// No host callbacks, filesystem, module loader or credentials in the guest.
const adapter = `
const SpreadsheetApp = (() => {
 const {id,gid,name,rows,timezone} = __tab
 const width=rows.reduce((m,r)=>Math.max(m,r.length),0)
 function range(row,col,height=1,columns=1){
  if(![row,col,height,columns].every(v=>Number.isSafeInteger(v)&&v>0)||height*columns>500000)
   throw Error('Vùng đọc không hợp lệ hoặc quá lớn.')
  const values=()=>Array.from({length:height},(_,i)=>Array.from({length:columns},(_,j)=>rows[row-1+i]?.[col-1+j]??''))
  return {getValues:values,getDisplayValues:values,getValue:()=>values()[0][0],getDisplayValue:()=>values()[0][0]}
 }
 const sheet={getName:()=>name,getSheetId:()=>Number(gid),getLastRow:()=>rows.length,
  getLastColumn:()=>width,getMaxColumns:()=>width,getRange:range,getDataRange:()=>range(1,1,rows.length,width)}
 const book={getSheetByName:n=>n===name?sheet:null,getActiveSheet:()=>sheet,
  getSpreadsheetTimeZone:()=>timezone||'Asia/Ho_Chi_Minh',getSheets:()=>[sheet]}
 return {openById:k=>{if(k!==id) throw Error('ID_BANG khác đường dẫn đã lưu.');return book},
 getActiveSpreadsheet:()=>book,getActive:()=>book}
})()
const Utilities={formatDate(d,tz,fmt){
 if(!['Asia/Ho_Chi_Minh','Asia/Saigon','Asia/Bangkok','UTC','GMT'].includes(tz))throw Error('Múi giờ chưa hỗ trợ.')
 const iso=new Date(+d+(['UTC','GMT'].includes(tz)?0:25200000)).toISOString().slice(0,10)
 if(fmt==='yyyy-MM-dd')return iso
 if(fmt==='dd/MM/yyyy')return iso.split('-').reverse().join('/')
 throw Error('Định dạng ngày chưa hỗ trợ.')
}}
`
export async function runSheetProgram(
  code: string,
  tab: Tab,
  team: string,
  from: string,
  to: string,
) {
  if (!tab.rows.length || !tab.rows[0]?.length)
    throw Error('Tab trống. Kiểm tra lại dữ liệu nguồn.')
  const input = JSON.stringify(tab)
  if (input.length > 6000000 || code.length > 250000)
    throw Error('Nguồn quá lớn. Hãy chọn tab gọn hơn.')
  const vm = await (engine ??= newQuickJSWASMModuleFromVariant(variant))
  const src =
    '(()=>{ "use strict"; const __tab=' +
    input +
    ';\n' +
    adapter +
    '\n' +
    code +
    '\n;return JSON.stringify(phanTich(' +
    JSON.stringify(from) +
    ',' +
    JSON.stringify(to) +
    '));})()'
  let output: unknown
  try {
    output = vm.evalCode(src, {
      memoryLimitBytes: 64 * 1024 * 1024,
      maxStackSizeBytes: 512 * 1024,
      shouldInterrupt: shouldInterruptAfterDeadline(Date.now() + 1500),
    })
  } catch (e) {
    const msg = String(
      (e as { message?: string })?.message ||
        'Kiểm tra cú pháp và phạm vi dữ liệu.',
    ).slice(0, 220)
    throw Error(
      'Code.gs · ' +
        (msg.includes('interrupted') ? 'Quá thời gian xử lý.' : msg),
    )
  }
  if (typeof output !== 'string' || output.length > 500000)
    throw Error('Kiểm tra kết quả phanTich hoặc rút ngắn kỳ.')
  const blocks = JSON.parse(output)
  if (blocks && !Array.isArray(blocks) && Object.hasOwn(blocks, 'data')) {
    const tables =
      blocks.blocks === undefined
        ? []
        : validatePacket(
            { team, from, to, blocks: blocks.blocks },
            team,
            from,
            to,
          ).blocks
    return { team, from, to, blocks: tables, data: blocks.data as unknown }
  }
  if (Array.isArray(blocks) && !blocks.length)
    throw Error('phanTich không trả về bảng nào trong kỳ này.')
  return validatePacket({ team, from, to, blocks }, team, from, to)
}
