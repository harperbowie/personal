// Read only the public store catalog. Never forward client headers, cookies or URLs.
export async function onRequestGet() {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  const list = []
  try {
    for (let current = 1; current <= 4; current++) {
      const response = await fetch('https://wzyp.cn/shopApi/Shop/goodsList', {
        method: 'POST', redirect: 'manual',
        headers: {
          'Content-Type': 'application/json', Accept: 'application/json',
          Origin: 'https://shuiyuai.com', 'User-Agent': 'ShuiyuAI/1.0 (+https://shuiyuai.com)'
        },
        body: JSON.stringify({token:'ZAMF2V9I', keywords:'', category_id:'', goods_type:'card', current, pageSize:50})
      })
      if (!response.ok) throw Error('source-' + response.status)
      const {code, data} = await response.json()
      if (+code !== 1 || !Array.isArray(data?.list)) throw Error('invalid catalog')
      for (const row of data.list) {
        if (!/^[\w-]{3,80}$/.test(row?.goods_key || '')) continue
        const count = row.extend?.stock_count
        const item = {goods_key: row.goods_key}
        if (typeof row.price === 'string' || typeof row.price === 'number') item.price = row.price
        if (/^\d+$/.test(String(count))) item.available = Number(count) > 0
        list.push(item)
      }
      if (!data.list.length || !data.total || current * 50 >= Number(data.total)) break
    }
    return Response.json({list}, {headers})
  } catch (error) {
    const reason = /^source-\d{3}$/.test(error.message) ? error.message : error.name
    return Response.json({unavailable:true, reason}, {headers})
  }
}
