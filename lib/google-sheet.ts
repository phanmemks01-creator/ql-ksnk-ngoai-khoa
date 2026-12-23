import {createSign} from 'node:crypto'
const tokenUrl='https://oauth2.googleapis.com/token'
let cached:{token:string;expiry:number;email:string}|undefined
async function accessToken(email:string,privateKey:string){
 if(cached&&cached.email===email&&cached.expiry>Date.now()+60000)return cached.token
 const now=Math.floor(Date.now()/1000)
 const encode=(value:object)=>Buffer.from(JSON.stringify(value)).toString('base64url')
 const claims={iss:email,scope:'https://www.googleapis.com/auth/spreadsheets.readonly',aud:tokenUrl,iat:now,exp:now+3600}
 const data=encode({alg:'RS256',typ:'JWT'})+'.'+encode(claims)
 const signature=createSign('RSA-SHA256').update(data).sign(privateKey.replace(/\\n/g,'\n'),'base64url')
 const response=await fetch(tokenUrl,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:data+'.'+signature}),signal:AbortSignal.timeout(8000),cache:'no-store'})
 if(!response.ok)throw Error('Không xác thực được tài khoản dịch vụ Google Sheets.')
 const value=await response.json()
 cached={token:value.access_token,expiry:Date.now()+Number(value.expires_in)*1000,email}
 return cached.token
}
export async function privateSheet(source:string,name:string){
 const email=process.env.GOOGLE_SHEETS_CLIENT_EMAIL,key=process.env.GOOGLE_SHEETS_PRIVATE_KEY
 const bare=/^[\w-]{20,}$/.test(source),u=bare?null:new URL(source)
 const id=bare?source:u?.hostname==='docs.google.com'?u.pathname.match(/^\/spreadsheets\/d\/([\w-]+)/)?.[1]:null
 if(!id)throw Error('Nguồn phải là ID hoặc URL bảng tính Google.')
 const gid=u?.searchParams.get('gid')??u?.hash.match(/gid=(\d+)/)?.[1]
 if(!email&&!key)return publicSheet(id,gid,name)
 if(!email||!key)throw Error('Thiếu cấu hình tài khoản dịch vụ Google Sheets.')
 const token=await accessToken(email,key)
 const base='https://sheets.googleapis.com/v4/spreadsheets/'+id
 async function read(path:string){
  const r=await fetch(base+path,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(10000)})
  if(!r.ok)throw Error('Không đọc được bảng tính Google (HTTP '+r.status+'). Kiểm tra quyền Viewer và tab đã chọn.')
  return r.json()
 }
 const metadata=await read('?fields=properties(timeZone),sheets.properties(sheetId,title)')
 const tabs=metadata.sheets.map((s:{properties:{sheetId:number;title:string}})=>s.properties)
 const tab=tabs.find((p:{sheetId:number;title:string})=>gid!=null?String(p.sheetId)===gid:p.title===name)
 if(!tab)throw Error('Không tìm thấy tab theo tên hoặc GID đã cấu hình.')
 const values=await read('/values/'+encodeURIComponent("'"+tab.title.replace(/'/g,"''")+"'")+'?valueRenderOption=FORMATTED_VALUE')
 return {id,gid:String(tab.sheetId),timezone:metadata.properties?.timeZone as string|undefined,name:tab.title as string,rows:(values.values||[]) as string[][]}
}

/** Public Google Sheets only; no credentials or arbitrary source hosts. */
async function publicSheet(id:string,gid:string|undefined,name:string){
 const url=new URL('https://docs.google.com/spreadsheets/d/'+id+'/gviz/tq')
 url.searchParams.set('tqx','out:csv')
 url.searchParams.set('headers','0')
 if(name)url.searchParams.set('sheet',name)
 else if(gid!==undefined)url.searchParams.set('gid',gid)
 const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!response.ok||!/^text\/csv\b/i.test(response.headers.get('content-type')||''))throw Error('Không đọc được Google Sheets công khai. Kiểm tra quyền người xem và tên tab (HTTP '+response.status+').')
 const reader=response.body?.getReader()
 if(!reader)throw Error('Google Sheets không trả dữ liệu.')
 const decoder=new TextDecoder();let csv='',size=0
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8000000)throw Error('Bảng tính vượt giới hạn 8 MB.');csv+=decoder.decode(value,{stream:true})}csv+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}
 const rows:string[][]=[];let row:string[]=[],cell='',quoted=false
 csv=csv.replace(/^\uFEFF/,'')
 for(let i=0;i<csv.length;i++){const ch=csv[i];if(quoted){if(ch==='"'){if(csv[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=ch}
 else if(ch==='"'&&cell==='')quoted=true
 else if(ch===','){row.push(cell);cell=''}
 else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&csv[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}
 else cell+=ch}
 if(quoted)throw Error('Dữ liệu CSV không hợp lệ.')
 if(row.length||cell) {row.push(cell);rows.push(row)}
 return {id,gid:gid||'',name,timezone:undefined,rows}
}
