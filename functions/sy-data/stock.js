// Short-lived reachability check. No merchant credentials, orders or product data are sent.
export async function onRequestPost({request,env}) {
  if (Date.now()>1798820437306 || request.headers.get('X-Stock-Check') !== 'a1f292e8-37d7-4d59-832e-85c697f2186f')
    return new Response(null,{status:404})
  const result={configured:!!(env.LD_APP_ID&&env.LD_APP_SECRET)}
  try {
    const r=await fetch('https://wzyp.cn/plugin/LdOpenApi/gateway/ping',{
      method:'POST',redirect:'manual',body:'{}',
      headers:{'Content-Type':'application/json','User-Agent':'ShuiyuAI/1.0 (+https://shuiyuai.com)'}
    })
    result.status=r.status
    const raw=await r.text()
    try {
      const reply=JSON.parse(raw)
      result.format='json'
      result.gateway=typeof reply.code==='number'
      if(/^[a-z_]{1,32}$/.test(reply.err||''))result.reason=reply.err
    }catch{
      result.format=/<html|<!doctype/i.test(raw)?'html':'other'
      result.verification=/滑动验证|人机验证|captcha|challenge-platform|验证访问|安全验证/i.test(raw)
    }
  }catch{result.format='unreachable'}
  return Response.json(result,{headers:{'Cache-Control':'no-store'}})
}
