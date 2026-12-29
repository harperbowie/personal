// Only read this shop's public catalogue. No client cookies, URLs or parameters.
const endpoint='https://wzyp.cn/shopApi/Shop/goodsList'
export async function readStock(signal){
  const items=Object.create(null),prices=Object.create(null)
  for(let current=1;current<=4;current++){
    const r=await fetch(endpoint,{
      method:'POST',redirect:'manual',signal,
      headers:{'Content-Type':'application/json',Accept:'application/json','User-Agent':'ShuiyuAI/1.0 (+https://shuiyuai.com)','Origin':'https://shuiyuai.com'},
      body:JSON.stringify({token:'ZAMF2V9I',keywords:'',category_id:'',goods_type:'card',current,pageSize:50})
    })
    if(!r.ok)throw Error(String(r.status))
    const {code,data}=await r.json().catch(()=>{throw Error('not-json')})
    if(+code!==1||!Array.isArray(data?.list))throw Error('invalid')
    for(const row of data.list){
      const id=row.goods_key
      if(typeof id!=='string'||!/^[\w-]{3,80}$/.test(id))continue
      const count=row.extend?.stock_count
      if(/^\d+$/.test(String(count)))items[id]=Number(count)>0
      if(/^\d{1,9}(?:\.\d{1,2}0*)?$/.test(String(row.price)))prices[id]=String(row.price)
    }
    if(!data.list.length||!data.total||current*50>=Number(data.total))break
  }
  if(!Object.keys(items).length)throw Error('empty')
  return {items,prices,at:Date.now()}
}
export async function onRequest({request,waitUntil}){
  if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}})
  const key=new Request(new URL('/sy-data/stock?v=1',request.url))
  const cache=caches.default
  const saved=await cache.match(key).catch(()=>null)
  const send=data=>Response.json(data,{headers:{'Cache-Control':'no-store'}})
  if(saved)return send(await saved.json())
  const ctrl=new AbortController()
  const timer=setTimeout(()=>ctrl.abort(),4500)
  try{
    const data=await readStock(ctrl.signal)
    waitUntil(cache.put(key,Response.json(data,{headers:{'Cache-Control':'public, max-age=20'}})).catch(()=>{}))
    return send(data)
  }catch(e){
    return Response.json({unavailable:true,reason:/^\d{3}$/.test(e.message)?'source-'+e.message:['not-json','invalid','empty'].includes(e.message)?e.message:e.name},{status:503,headers:{'Cache-Control':'no-store'}})
  }finally{clearTimeout(timer)}
}
