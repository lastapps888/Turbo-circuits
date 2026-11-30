// Turbo Circuits — API pour Vercel (comptes, crédits, prix, codes). Aucune dépendance.
// Base de données : Upstash Redis (gratuit, branché depuis Vercel > Storage). Variables optionnelles : voir LISEZ-MOI.
const C=require('crypto');
const DB=process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL,TK=process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;
const R=async(...a)=>{const r=await fetch(DB,{method:'POST',headers:{Authorization:'Bearer '+TK},body:JSON.stringify(a)}),j=await r.json();if(j.error)throw new Error(j.error);return j.result};
const gj=async k=>{const v=await R('GET',k);return v?JSON.parse(v):null},sj=(k,v,...o)=>R('SET',k,JSON.stringify(v),...o);
const DAILY=5000,LIC_DAYS=14,OWNER='XWU72NND62NDKO93ND9',day=()=>new Date().toISOString().slice(0,10),dn=x=>Date.parse(x+'T00:00:00Z')/864e5;
const hp=(p,s)=>C.scryptSync(p,s,32).toString('hex'),gen=()=>Array.from(C.randomBytes(19),b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('');
let SEC,KEY,PR={};
const newU=(name,o={})=>Object.assign({name,email:'',salt:'',h:'',d:10000,b:0,day:day(),sk:0,ld:'',up:{},prem:0,adm:0,custom:[],cars:[],best:{},del:[]},o);
async function init(){if(SEC)return;
 let s=process.env.SESSION_SECRET||await R('GET','secret');if(!s){await R('SET','secret',C.randomBytes(32).toString('hex'),'NX');s=await R('GET','secret')}
 let k=await R('GET','key');if(!k){const g=C.generateKeyPairSync('ec',{namedCurve:'P-256'});await R('SET','key',JSON.stringify({priv:g.privateKey.export({type:'pkcs8',format:'pem'}),pub:g.publicKey.export({format:'jwk'})}),'NX');k=await R('GET','key')}
 KEY=JSON.parse(k);
 if(await R('SET','c:'+OWNER,JSON.stringify({code:OWNER,type:'premium',uses:1,adm:true,t:1}),'NX'))await R('SADD','codes',OWNER);
 const an=(process.env.ADMIN_USER||'').toLowerCase(),ap=process.env.ADMIN_PASS;
 if(an&&ap){const sl=C.randomBytes(8).toString('hex');if(await R('SET','u:'+an,JSON.stringify(newU(an,{salt:sl,h:hp(ap,sl),prem:1,adm:1})),'NX'))await R('SADD','users',an)}
 SEC=s}
const sign=s=>C.createHmac('sha256',SEC).update(s).digest('hex'),mkTok=u=>{const b=u+'~'+(Date.now()+30*864e5);return b+'~'+sign(b)};
async function who(req){const t=String(req.headers.authorization||'').slice(7).split('~');if(t.length!=3||sign(t[0]+'~'+t[1])!==t[2]||+t[1]<Date.now())return null;return gj('u:'+t[0])}
const lic=u=>{if(!u.prem)return null;const exp=Date.now()+LIC_DAYS*864e5;return{u:u.name,exp,sig:C.sign('sha256',Buffer.from(u.name+'|'+exp),{key:KEY.priv,dsaEncoding:'ieee-p1363'}).toString('base64')}};
const roll=u=>{u.day=day()};
const mrg=(a,b)=>{const m=new Map(a.map(x=>[x.id,x]));b.forEach(x=>{if(x&&x.id&&JSON.stringify(x).length<40000){const o=m.get(x.id);if(!o||(x.u||0)>=(o.u||0))m.set(x.id,x)}});return[...m.values()].slice(0,100)};
const out=u=>{roll(u);return{d:u.d,b:u.b,day:u.day,sk:u.sk||0,ld:u.ld||'',up:u.up||{},lic:lic(u),adm:!!u.adm,pr:PR,custom:u.custom,cars:u.cars,best:u.best,del:u.del}};
const J=u=>fetch(u).then(r=>r.json());
const mail=async(to,sub,txt)=>{const k=process.env.RESEND_API_KEY;if(!k){console.log('[E-MAIL non configuré — RESEND_API_KEY manquant]',to,txt);return}try{await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+k,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.MAIL_FROM||'Turbo Circuits <onboarding@resend.dev>',to:[to],subject:sub,text:txt})})}catch(e){console.log('Erreur e-mail',e.message)}};
async function verify(pv,cr){
 if(pv=='google'){const G=process.env.GOOGLE_CLIENT_ID;if(!G)return null;const t=await J('https://oauth2.googleapis.com/tokeninfo?id_token='+encodeURIComponent(cr));return t.aud===G&&String(t.email_verified)==='true'?{sub:t.sub,email:t.email,name:t.name}:null}
 if(pv=='facebook'){const I=process.env.FACEBOOK_APP_ID;if(!I)return null;const a=await J('https://graph.facebook.com/app?access_token='+encodeURIComponent(cr));if(a.id!==I)return null;const m=await J('https://graph.facebook.com/me?fields=id,name,email&access_token='+encodeURIComponent(cr));return m.id?{sub:m.id,email:m.email,name:m.name}:null}
 if(pv=='apple'){const I=process.env.APPLE_CLIENT_ID;if(!I)return null;const[h,pl,sg]=cr.split('.');if(!sg)return null;const H=JSON.parse(Buffer.from(h,'base64url')),P=JSON.parse(Buffer.from(pl,'base64url')),k=(await J('https://appleid.apple.com/auth/keys')).keys.find(x=>x.kid===H.kid);if(!k)return null;
  const ok=C.verify('RSA-SHA256',Buffer.from(h+'.'+pl),C.createPublicKey({key:k,format:'jwk'}),Buffer.from(sg,'base64url'));return ok&&P.iss=='https://appleid.apple.com'&&P.aud===I&&P.exp*1000>Date.now()?{sub:P.sub,email:String(P.email_verified)=='true'?P.email:'',name:P.email}:null}
 return null}
module.exports=async(req,res)=>{
 res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','Content-Type,Authorization');res.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,OPTIONS');
 const send=(c,o)=>{res.statusCode=c;res.end(JSON.stringify(o))};if(req.method=='OPTIONS')return send(204,{});
 try{if(!DB||!TK){if(String(req.query&&req.query.r)=='ping')return send(200,{tc:1,db:0});return send(500,{e:'Base de données non configurée'})}await init();PR=(await gj('pr'))||{};
  const p=String((req.query&&req.query.r)||''),b=typeof req.body=='string'?JSON.parse(req.body||'{}'):(req.body||{}),M=req.method;
  if(p=='ping')return send(200,{tc:1,db:1,pub:KEY.pub,gid:process.env.GOOGLE_CLIENT_ID||'',soc:{google:process.env.GOOGLE_CLIENT_ID||'',facebook:process.env.FACEBOOK_APP_ID||'',apple:process.env.APPLE_CLIENT_ID||''},pr:PR});
  const EM=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  if(p=='register'){const n=String(b.u||'').trim().toLowerCase(),em=String(b.email||'').trim().toLowerCase(),pw=String(b.p||'');
   if(!/^[a-z0-9_.-]{3,20}$/.test(n))return send(400,{e:'Nom : 3 à 20 caractères (lettres, chiffres, _ . -)'});if(!EM.test(em)||em.length>120)return send(400,{e:'Adresse e-mail invalide'});if(pw.length<6)return send(400,{e:'Mot de passe : 6 caractères minimum'});
   if(!await R('SET','e:'+em,n,'NX'))return send(400,{e:'Cette adresse e-mail est déjà utilisée'});const sl=C.randomBytes(8).toString('hex');
   if(!await R('SET','u:'+n,JSON.stringify(newU(n,{email:em,salt:sl,h:hp(pw,sl)})),'NX')){await R('DEL','e:'+em);return send(400,{e:'Ce nom d’utilisateur est déjà pris'})}
   await R('SADD','users',n);return send(200,{tok:mkTok(n),u:n})}
  if(p=='login'){const n=String(b.u||'').trim().toLowerCase();let u=await gj('u:'+n);if(!u&&n.includes('@')){const nm=await R('GET','e:'+n);if(nm)u=await gj('u:'+nm)}
   if(!u||!u.h||hp(String(b.p||''),u.salt)!==u.h)return send(400,{e:'Nom d’utilisateur ou mot de passe incorrect'});return send(200,{tok:mkTok(u.name),u:u.disp||u.name})}
  if(p=='forgot'){const em=String(b.email||'').trim().toLowerCase(),nm=EM.test(em)&&await R('GET','e:'+em),u=nm&&await gj('u:'+nm);
   if(u&&u.h&&Date.now()-(u.rl||0)>60000){u.rl=Date.now();await sj('u:'+u.name,u);const t=C.randomBytes(24).toString('hex');await R('SET','r:'+C.createHash('sha256').update(t).digest('hex'),u.name,'EX',3600);
    await mail(em,'Turbo Circuits — nouveau mot de passe','Bonjour '+u.name+',\n\nPour choisir un nouveau mot de passe, ouvre ce lien (valable 1 heure) :\n'+(process.env.PUBLIC_URL||'https://'+req.headers.host)+'/#reset='+t+'\n\nSi tu n’as rien demandé, ignore ce message.')}
   return send(200,{ok:1})}
  if(p=='reset'){const k='r:'+C.createHash('sha256').update(String(b.token||'')).digest('hex'),nm=await R('GET',k),u=nm&&await gj('u:'+nm),pw=String(b.p||'');if(!u)return send(400,{e:'Lien expiré ou invalide : refais une demande'});if(pw.length<6)return send(400,{e:'Mot de passe : 6 caractères minimum'});
   u.salt=C.randomBytes(8).toString('hex');u.h=hp(pw,u.salt);await sj('u:'+u.name,u);await R('DEL',k);return send(200,{tok:mkTok(u.name),u:u.disp||u.name})}
  if(p=='social'){const id=await verify(String(b.provider),String(b.cred||'')).catch(()=>null);if(!id||!id.sub)return send(400,{e:'Connexion refusée'});const key=String(b.provider)[0]+id.sub,em=String(id.email||'').toLowerCase();
   let u=await gj('u:'+key);if(!u&&em){const nm=await R('GET','e:'+em);if(nm)u=await gj('u:'+nm)}
   if(!u){u=newU(key,{disp:em||id.name||key,email:em});if(await R('SET','u:'+key,JSON.stringify(u),'NX'))await R('SADD','users',key);if(em)await R('SET','e:'+em,key,'NX')}
   return send(200,{tok:mkTok(u.name),u:u.disp||u.name})}
  const u=await who(req);if(!u)return send(401,{e:'Non connecté'});
  if(p=='sync'){roll(u);const sp=Math.max(-2e6,Math.min(1e6,+b.spent||0));if(sp<0)u.d+=-sp;else{const f=Math.min(u.d,sp);u.d-=f;u.b=Math.max(0,u.b-(sp-f))}
   if(typeof b.ld=='string'&&b.ld.length==10&&(!u.ld||b.ld>u.ld)){u.ld=b.ld;u.sk=Math.min(9999,Math.max(0,Math.round(+b.sk)||0))}
   u.up=u.up||{};if(b.up&&typeof b.up=='object')for(const k of Object.keys(b.up).slice(0,200)){const a=Array.isArray(b.up[k])?b.up[k]:[],o=u.up[k]||[0,0,0,0,0];u.up[k]=[0,1,2,3,4].map(i=>Math.min(5,Math.max(o[i]||0,Math.round(+a[i])||0)))}
   u.del=[...new Set(u.del.concat((Array.isArray(b.del)?b.del:[]).map(String)))].slice(-500);
   u.custom=mrg(u.custom,Array.isArray(b.custom)?b.custom:[]).filter(x=>!u.del.includes(x.id));u.cars=mrg(u.cars,Array.isArray(b.cars)?b.cars:[]).filter(x=>!u.del.includes(x.id));
   if(b.best&&typeof b.best=='object')for(const k in b.best){const v=+b.best[k];if(isFinite(v)&&(u.best[k]==null||v<u.best[k]))u.best[k]=v}
   const o=JSON.stringify(u);if(o.length>900000)return send(400,{e:'Trop de données : supprime d’anciens circuits'});await R('SET','u:'+u.name,o);return send(200,out(u))}
  if(p=='redeem'){const cd=String(b.code||'').trim().toUpperCase(),k=cd.length<40&&await gj('c:'+cd);if(!k)return send(400,{e:'Code invalide'});
   if(!await R('SADD','cb:'+cd,u.name))return send(400,{e:'Déjà utilisé sur ce compte'});if(await R('INCR','cu:'+cd)>k.uses){await R('DECR','cu:'+cd);await R('SREM','cb:'+cd,u.name);return send(400,{e:'Code déjà utilisé'})}
   let msg;if(k.type=='premium'){u.prem=1;msg='★ Premium activé !';if(k.adm){u.adm=1;msg='★ Premium et administration activés !'}}else{u.b+=k.credits;msg='+'+k.credits+' crédits !'}await sj('u:'+u.name,u);return send(200,{msg})}
  if(!u.adm)return send(403,{e:'Réservé à l’administrateur'});
  if(p=='admin/prices'&&M=='PUT'){const o={};for(const k in b){const v=+b[k];if(isFinite(v)&&v>=0&&v<1e7)o[k]=Math.round(v)}await sj('pr',o);return send(200,{pr:o})}
  if(p=='admin/users'){const ns=(await R('SMEMBERS','users')).slice(0,300),vs=ns.length?await R('MGET',...ns.map(n=>'u:'+n)):[];return send(200,{users:vs.filter(Boolean).map(x=>{const y=JSON.parse(x);roll(y);return{name:y.disp||y.name,c:y.d+y.b,prem:!!y.prem,adm:!!y.adm}})})}
  if(p=='admin/grant'){const k=String(b.u||'').trim().toLowerCase();let t=await gj('u:'+k);if(!t&&k.includes('@')){const nm=await R('GET','e:'+k);if(nm)t=await gj('u:'+nm)}const n=Math.round(+b.credits);if(!t)return send(400,{e:'Joueur introuvable'});if(!isFinite(n)||!n)return send(400,{e:'Montant invalide'});roll(t);t.b=Math.max(0,t.b+n);await sj('u:'+t.name,t);return send(200,{c:t.d+t.b})}
  if(p=='admin/codes'){if(M=='GET'){const cs=(await R('SMEMBERS','codes')).slice(0,200);const L=await Promise.all(cs.map(async c=>{const k=await gj('c:'+c);if(!k)return null;const[n,by]=await Promise.all([R('GET','cu:'+c),R('SMEMBERS','cb:'+c)]);return{...k,used:+n||0,by:by||[]}}));return send(200,{codes:L.filter(Boolean).sort((a,b)=>(b.t||0)-(a.t||0))})}
   const L=[],add=async k=>{if(await R('SET','c:'+k.code,JSON.stringify({...k,t:Date.now()}),'NX')){await R('SADD','codes',k.code);L.push(k.code);return 1}};
   if(b.type=='promo'){const cr=Math.round(+b.credits);if(!(cr>0))return send(400,{e:'Crédits invalides'});const cd=String(b.code||'').toUpperCase()||gen();if(!await add({code:cd,type:'promo',credits:cr,uses:Math.max(1,Math.round(+b.uses)||1)}))return send(400,{e:'Code déjà existant'})}
   else for(let i=0;i<Math.min(50,Math.max(1,+b.n||1));i++)await add({code:gen(),type:'premium',uses:1});
   return send(200,{codes:L})}
  send(404,{e:'?'})}catch(e){console.log('ERR',e);send(500,{e:'Erreur serveur'})}};
