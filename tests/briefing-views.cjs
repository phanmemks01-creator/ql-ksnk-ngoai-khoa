const assert=require('node:assert/strict')
const ts=require('typescript'),fs=require('node:fs')
const React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
require.extensions['.css']=()=>{}
require.extensions['.tsx']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file)
const {ViewBar,Conclusions,Plots}=require('../app/components/briefing/Briefing.tsx')
for(const value of ['combined','charts','details']){
 const html=render(React.createElement(ViewBar,{value,change:()=>{}}))
 assert.equal(html.match(/aria-pressed="true"/g).length,1)
 for(const name of ['Tổng hợp','Biểu đồ','Chi tiết'])assert.ok(html.includes(name))
}
const items=['tasks','issues','next-week'].map(id=>({id,title:id,state:'Rà soát'}))
const html=render(React.createElement(Conclusions,{items}))
assert.equal(html.match(/Kết luận và kiến nghị/g).length,1)
assert.equal(html.match(/<details/g).length,3)
assert.ok(render(React.createElement(Plots,{series:[{id:'tasks',title:'Công việc',labels:['Hoàn thành'],values:[5]}]})).includes('Công việc'))
console.log('PASS briefing: 3 modes, one conclusion, per-topic details and chart shell')
