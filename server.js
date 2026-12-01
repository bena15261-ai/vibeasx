'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,DIR=path.resolve(process.env.DATA_DIR||path.join(__dirname,'data')),UP=path.join(DIR,'uploads'),DBF=path.join(DIR,'db.json'),PUB=path.join(__dirname,'public');
const AE=(process.env.ADMIN_EMAIL||'').trim().toLowerCase(),AP=process.env.ADMIN_PASSWORD||'';
if(!AE||AP.length<10){console.error('Задайте ADMIN_EMAIL и ADMIN_PASSWORD (минимум 10 символов)');process.exit(1)}
fs.mkdirSync(UP,{recursive:true});
const SEED=[['ChatGPT Plus','Нейросети','1 месяц · личный аккаунт',21,26,'#10a37f','G','Хит'],['Claude Pro','Нейросети','1 месяц · на вашу почту',21,25,'#d97757','C','Хит'],['Cursor Pro','Код','1 месяц · Pro-план',22,27,'#1d1a17','▶','Топ'],['GitHub Copilot','Код','1 месяц · Individual',12,15,'#6e40c9','</>',''],['Perplexity Pro','Нейросети','12 месяцев · ключ',18,60,'#20808d','P','−70%'],['Midjourney','Картинки','1 месяц · Basic',13,16,'#3b5bdb','M',''],['Gemini Advanced','Нейросети','1 месяц · Google One AI',19,23,'#4285f4','✦',''],['Windsurf Pro','Код','1 месяц · Pro-план',17,20,'#0ea5a4','W','Новинка'],['NordVPN','VPN','12 месяцев · 6 устройств',29,95,'#4687ff','N','−70%'],['ExpressVPN','VPN','6 месяцев · 8 устройств',32,60,'#da3940','E',''],['Mullvad VPN','VPN','3 месяца · без логов',8,9,'#294d73','M',''],['Аккаунт ChatGPT','Аккаунты','Готовый · с историей',9,14,'#ff6a00','A','Дёшево']];
let db;
function save(){const t=DBF+'.tmp';fs.writeFileSync(t,JSON.stringify(db));fs.renameSync(t,DBF)}
try{db=JSON.parse(fs.readFileSync(DBF,'utf8'))}catch(e){
  db={secret:crypto.randomBytes(32).toString('hex'),next:1,products:[],orders:[]};
  SEED.forEach(s=>db.products.push({id:db.next++,name:s[0],cat:s[1],short:s[2],price:s[3],old:s[4],color:s[5],letter:s[6],tag:s[7],image:'',active:true,
    desc:s[0]+' — '+s[2]+'.\nДанные для доступа придут на email в течение 1–5 минут после оплаты.',
    terms:'• Срок: '+s[2]+'\n• Выдача на email после подтверждения оплаты\n• Замена при неработоспособности в течение 24 часов\n• Возврат невозможен после использования'}));
  save();
}
const str=(v,n)=>String(v==null?'':v).slice(0,n);
const sign=x=>crypto.createHmac('sha256',db.secret).update(String(x)).digest('hex');
const hash=x=>crypto.createHash('sha256').update(x).digest();
const eq=(a,b)=>crypto.timingSafeEqual(hash(a),hash(b));
const authed=req=>{const m=/(?:^|; )sid=(\d+)\.([a-f0-9]+)/.exec(req.headers.cookie||'');if(!m||+m[1]<Date.now())return false;const a=Buffer.from(m[2]),b=Buffer.from(sign(m[1]));return a.length===b.length&&crypto.timingSafeEqual(a,b)};
function clean(b){return{name:str(b.name,80).trim(),cat:str(b.cat,30).trim()||'Разное',short:str(b.short,100),desc:str(b.desc,3000),terms:str(b.terms,2000),price:Math.max(0,+b.price||0),old:Math.max(0,+b.old||0),color:/^#[0-9a-f]{6}$/i.test(b.color)?b.color:'#ff6a00',letter:str(b.letter,3)||'★',tag:str(b.tag,16),image:/^\/uploads\/[\w.-]+$/.test(b.image||'')?b.image:'',active:b.active!==false}}
const J=(res,c,o,h)=>{res.writeHead(c,Object.assign({'Content-Type':'application/json; charset=utf-8'},h||{}));res.end(JSON.stringify(o))};
const body=req=>new Promise((ok,no)=>{const b=[];let n=0;req.on('data',c=>{n+=c.length;if(n>6e6){no(new Error('big'));req.destroy()}else b.push(c)});req.on('end',()=>{try{ok(JSON.parse(Buffer.concat(b).toString()||'{}'))}catch(e){no(e)}})});
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon'};
const fails={};
http.createServer(async(req,res)=>{try{
  const p=decodeURIComponent(new URL(req.url,'http://x').pathname),m=req.method;
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src * 'unsafe-inline' 'unsafe-eval' data: blob:");
  if(p.startsWith('/api/')){
    if(p==='/api/products'&&m==='GET')return J(res,200,db.products.filter(x=>x.active));
    if(p==='/api/orders'&&m==='POST'){
      const b=await body(req),em=str(b.email,120);
      if(!/^\S+@\S+\.\S+$/.test(em)||!Array.isArray(b.items)||!b.items.length||b.items.length>30)return J(res,400,{error:'bad'});
      const items=[];let total=0;
      for(const i of b.items){const pr=db.products.find(x=>x.id==i.id&&x.active),q=Math.min(20,Math.max(1,+i.qty|0));if(pr){items.push({id:pr.id,name:pr.name,qty:q,price:pr.price});total+=pr.price*q}}
      if(!items.length)return J(res,400,{error:'empty'});
      const o={no:10001+db.orders.length,email:em,items,total,date:new Date().toISOString(),status:'pending'};db.orders.push(o);save();return J(res,200,{no:o.no,total});
    }
    if(p==='/api/admin/login'&&m==='POST'){
      const ip=(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim(),f=fails[ip]||{n:0,t:Date.now()};
      if(Date.now()-f.t>9e5){f.n=0;f.t=Date.now()}
      if(f.n>=5)return J(res,429,{error:'locked'});
      const b=await body(req);
      if(eq(str(b.email,120).trim().toLowerCase(),AE)&&eq(str(b.password,200),AP)){
        delete fails[ip];const e=Date.now()+6048e5,sec=req.headers['x-forwarded-proto']==='https'?'; Secure':'';
        return J(res,200,{ok:1},{'Set-Cookie':'sid='+e+'.'+sign(e)+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800'+sec});
      }
      f.n++;fails[ip]=f;return J(res,401,{error:'bad'});
    }
    if(p.startsWith('/api/admin/')&&!authed(req))return J(res,401,{error:'auth'});
    if(p==='/api/admin/me')return J(res,200,{ok:1});
    if(p==='/api/admin/logout')return J(res,200,{ok:1},{'Set-Cookie':'sid=; Max-Age=0; Path=/'});
    if(p==='/api/admin/products'&&m==='GET')return J(res,200,db.products);
    if(p==='/api/admin/products'&&m==='POST'){
      const b=await body(req),c=clean(b);if(!c.name)return J(res,400,{error:'name'});
      const ex=b.id&&db.products.find(x=>x.id==b.id);
      if(ex)Object.assign(ex,c);else{c.id=db.next++;db.products.push(c)}
      save();return J(res,200,ex||c);
    }
    if(p.startsWith('/api/admin/products/')&&m==='DELETE'){const id=+p.split('/').pop();db.products=db.products.filter(x=>x.id!==id);save();return J(res,200,{ok:1})}
    if(p==='/api/admin/upload'&&m==='POST'){
      const b=await body(req),mm=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+\/=]+)$/.exec(b.data||'');
      if(!mm)return J(res,400,{error:'img'});
      const buf=Buffer.from(mm[2],'base64');if(buf.length>3e6)return J(res,400,{error:'big'});
      const f=crypto.randomBytes(8).toString('hex')+'.'+(mm[1]==='jpeg'?'jpg':mm[1]);fs.writeFileSync(path.join(UP,f),buf);return J(res,200,{url:'/uploads/'+f});
    }
    if(p==='/api/admin/orders')return J(res,200,db.orders.slice().reverse());
    return J(res,404,{error:'not found'});
  }
  const up=p.startsWith('/uploads/'),base=up?UP:PUB;
  const f=p==='/index-e49610eb.js'?path.join(__dirname,'index-e49610eb.js'):path.resolve(up?path.join(UP,p.slice(9)):path.join(PUB,p==='/'?'index.html':p==='/admin'?'admin.html':p));
  if(!f.startsWith(base+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Страница не найдена')}
  res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Cache-Control':up?'public,max-age=31536000,immutable':'no-cache'});
  fs.createReadStream(f).pipe(res);
}catch(e){if(!res.headersSent)J(res,500,{error:'server'})}}).listen(PORT,()=>console.log('VibeStock: http://localhost:'+PORT+'  админка: /admin'));
