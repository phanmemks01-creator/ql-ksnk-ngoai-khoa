const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript'),Pptx=require('pptxgenjs'),JSZip=require('jszip')
const React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
require.extensions['.css']=()=>{}
require.extensions['.tsx']=require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,p)
const {makeCards}=require('../lib/meeting-cards.ts')
const {pagesOf,drawDeck}=require('../lib/meeting-deck.ts')
const {Board}=require('../app/components/briefing/Meeting.tsx')
const forms=['A','B','C'].map(formCode=>({formCode,formName:'Quy trình '+formCode,marks:['Đạt','Không đạt','Không áp dụng'].map((result,i)=>({formId:i+'',criterionId:'1',content:'Tiêu chí A',result,area:'Khu vực'}))}))
const filters={from:'2026-12-01',to:'2026-12-26'}
const data={filters,opinions:[{formCode:'A',fromDate:filters.from,toDate:filters.to,opinion:'Ý kiến đã sửa'},{formCode:'B',fromDate:'2025-12-01',toDate:filters.to,opinion:'Kỳ khác'}]}
const cards=makeCards(data,[{id:'checklists'},{id:'matrix'}],forms,'')
assert.equal(cards.length,3)
assert.equal(cards[0].badge,'50%')
assert.equal(cards[0].note,'Ý kiến đã sửa')
assert.notEqual(cards[1].note,'Kỳ khác')
const pages=pagesOf(cards)
assert.equal(pages.flat().length,cards.length)
const short={...cards[0],items:[],note:'Ghi chú'}
assert.equal(pagesOf(Array(4).fill(short)).length,1)
const dense={...cards[0],items:Array(10).fill(cards[0].items[0])}
assert.equal(pagesOf([dense,dense]).length,2)
const long=pagesOf([{...dense,items:Array(45).fill(dense.items[0]),note:'Lời kết'}]).flat()
assert.equal(long.flatMap(c=>c.items).length,45)
assert.equal(long.at(-1).note,'Lời kết')
for(const charts of [true,false]){
 const html=render(React.createElement(Board,{cards,charts,save:async()=>true}))
 assert.equal(html.match(/<footer/g).length,3)
 assert.match(html,/Ý kiến đã sửa/)
}
const ppt=new Pptx()
drawDeck(ppt,pages,'Toàn khoa','Tháng 12')
;(async()=>{
 const zip=await JSZip.loadAsync(await ppt.write({outputType:'nodebuffer'}))
 const xml=await zip.file('ppt/slides/slide1.xml').async('string')
 assert.match(xml,/Ý kiến đã sửa/)
 assert.equal(zip.file(/^ppt\/slides\/slide\d+\.xml$/).length,pages.length)
 assert.ok(xml.includes('Kết luận'))
 console.log('PASS flow layout, long and short sections, period isolation, denominator excludes N/A, PPTX content')
})().catch(e=>{console.error(e);process.exitCode=1})
