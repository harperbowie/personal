const scope = 'ZAMF2V9I'; // Public storefront slug, not an account credential.
async function inventory(signal) {
  const items = {};
  for (let current = 1; current <= 4; current++) {
    const r = await fetch('https://wzyp.cn/shopApi/Shop/goodsList', {
      method:'POST', redirect:'manual', signal,
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({token:scope,keywords:'',category_id:'',goods_type:'card',current,pageSize:50})
    });
    if(r.status>=300&&r.status<400){
      const target=new URL(r.headers.get('location'),'https://wzyp.cn/');
      throw Error('redirect-'+r.status+'-'+target.hostname+'-'+target.pathname.split('/')[1].replace(/[^a-zA-Z_-]/g,'').slice(0,18));
    }
    if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) throw Error('source-'+r.status);
    const {code,data} = JSON.parse(await r.text());
    if (+code !== 1 || !Array.isArray(data?.list)) throw Error('response');
    for (const row of data.list) {
      const n = row.extend?.stock_count;
      if (/^[A-Za-z0-9_-]{3,80}$/.test(row.goods_key) && /^(0|[1-9]\d*)$/.test(String(n)))
        items[row.goods_key] = Number(n) > 0;
    }
    if (!data.list.length || current * 50 >= Number(data.total)) break;
  }
  if (!Object.keys(items).length) throw Error('empty');
  return {checked:Date.now(),items};
}

export async function onRequestGet({request,waitUntil}) {
  const key = new Request(new URL('/api/stock?v=5',request.url));
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;
  let data,ttl;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),6500);
  try { data=await inventory(controller.signal);ttl=300; }
  catch (e) { data={unavailable:true,reason:/^(redirect-|source-|response|empty)/.test(e.message)?e.message:e.name};ttl=60; }
  finally { clearTimeout(timer); }
  const result=Response.json(data,{headers:{'Cache-Control':'public, max-age='+ttl}});
  waitUntil(cache.put(key,result.clone()));
  return result;
}
