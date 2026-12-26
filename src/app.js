(function(){'use strict';
const CK='strikingscout_currency',RK='strikingscout_region',TK='strikingscout_tape',PK='strikingscout_pref_size';
const CURS=['USD','EUR','GBP','CAD','AUD'],REGS=['usca','uk','eu','au','th'];
const SYM={USD:'$',EUR:'€',GBP:'£',CAD:'CA$',AUD:'A$',THB:'฿'};
const REG={usca:'US,CA',uk:'GB',eu:'EU,NL,IT,ES,AT,DE,FR,PL,BE,PT,SE,NO,CH',au:'AU,NZ',th:'TH'};
const RL={usca:'US & CA',uk:'UK',eu:'Europe',au:'Australia',th:'Thailand'};
const USE={'Muay Thai':'Clinch & Kicks',Sparring:'Sparring',Bag:'Heavy Bag & Pads',MMA:'Open-Palm MMA',Boxing:'All-Around Boxing'};
const ML={leather:'Genuine Leather',microfiber:'Pro Microfiber',synthetic:'Synthetic PU',unknown:'Check shop specs'};
const MR={leather:3,microfiber:3,unknown:2,synthetic:1},MP={leather:28,microfiber:26,unknown:16,synthetic:12};
const rates=(window.__SS_RATES__?.rates)||{EUR:1,USD:1.058,GBP:.832,CAD:1.482,AUD:1.628,THB:36.45};
const D=document,M=Math,N=Number,pf=parseFloat,pi=(v)=>parseInt(v,10)||0,up=(s)=>String(s||'USD').toUpperCase(),lo=(s)=>String(s||'').toLowerCase();
const $=(s,r=D)=>r.querySelector(s),$$=(s,r=D)=>[...r.querySelectorAll(s)];
const on=(e,v,f)=>e&&e.addEventListener(v,f),ga=(e,k)=>e?e.getAttribute(k):'',sa=(e,k,v)=>e&&e.setAttribute(k,String(v));
const gd=(e,k)=>ga(e,'data-'+k),sd=(e,k,v)=>sa(e,'data-'+k,v),df=(e,k)=>gd(e,'default-'+k),dg=(e,k)=>gd(e,'def-'+k),sh=(e,b)=>{if(e)e.style.display=b?'':'none';};
const tg=(e,c,b)=>e&&e.classList.toggle(c,b),rmC=(e,c)=>e&&e.classList.remove(c),adC=(e,c)=>e&&e.classList.add(c);
const jp=(s,d)=>{try{return s?JSON.parse(s):d;}catch(_){return d;}};
const mk=(t,c,x)=>{const e=D.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
const st=(s,k,v)=>{try{if(v===undefined)return s.getItem(k)||'';v?s.setItem(k,v):s.removeItem(k);}catch(_){return '';}};
const ls=(k,v)=>st(localStorage,k,v),ss=(k,v)=>st(sessionStorage,k,v);
const getReg=()=>{const r=ls(RK);return REGS.includes(r)?r:'';},setReg=(r)=>ls(RK,REGS.includes(r)?r:'');
const syncReg=(r)=>$$('[data-global-region]').forEach((s)=>{if(s.value!==r)s.value=r;});
const shTxt=(n)=>n>=2?n+' shops':n===1?'1 shop':'Sold out';
const pick=(l,o)=>l.forEach((x)=>tg(x,'active',x===o));
let cur=CURS.includes(ls(CK))?ls(CK):'USD';
const conv=(a,f,t)=>{const n=N(a);if(!N.isFinite(n))return NaN;const fc=up(f),tc=up(t);if(fc===tc)return n;const rf=fc==='EUR'?1:N(rates[fc]),rt=tc==='EUR'?1:N(rates[tc]);return rf&&rt?(n/rf)*rt:n;};
const fmt=(a,c)=>{const n=N(a);if(!N.isFinite(n))return '';const cd=up(c),sy=SYM[cd]||cd+' ';return cd==='THB'?sy+M.round(n).toLocaleString('en-US'):sy+(M.round(n*100)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});};
const fmtU=(u)=>fmt(conv(u,'USD',cur),cur),setPA=(e,a,c)=>{sd(e,'price-amount',a);sd(e,'price-currency',c);};
function syncP(){$$('[data-currency-select]').forEach((s)=>{if(s.value!==cur)s.value=cur;});$$('[data-price-amount][data-price-currency]').forEach((e)=>{const a=pf(gd(e,'price-amount'));if(N.isFinite(a))e.textContent=fmt(conv(a,gd(e,'price-currency'),cur),cur);});$$('[data-native-note]').forEach((e)=>{const sc=gd(e,'store-currency'),na=pf(gd(e,'native-amount'));if(sc&&N.isFinite(na))e.textContent=sc===cur?'Exact checkout currency ('+sc+')':'Checkout in '+sc+': '+fmt(na,sc);});}
$$('[data-currency-select]').forEach((s)=>on(s,'change',(e)=>{const v=e.target.value;if(CURS.includes(v)){cur=v;ls(CK,v);syncP();applyGrid();renderTape();}}));
on(D,'keydown',(e)=>{if(e.key==='Escape'){rmC($('#tape-backdrop'),'open');$$('.search-dropdown.open').forEach((d)=>rmC(d,'open'));return;}
if(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(D.activeElement?.tagName||''))return;const i=$('[data-global-search] input');if(i){e.preventDefault();i.focus();}});
$$('.swatch-dot[data-swatch-image]').forEach((d)=>{const src=gd(d,'swatch-image'),img=src?d.closest('.product-card')?.querySelector('.card-media img'):null;if(!img)return;const sw=()=>{img.removeAttribute('srcset');img.src=src;};on(d,'mouseenter',sw);on(d,'click',(e)=>{e.preventDefault();e.stopPropagation();sw();});});
const hGrid=$('[data-home-grid]');
function syncHome(rg){if(!hGrid)return;$$('[data-product-card]',hGrid).forEach((c)=>{let pA=pf(dg(c,'amt')||dg(c,'usd')||'0'),pC=dg(c,'cur')||'USD',sC=pi(dg(c,'stores')),sF=dg(c,'from')==='1';if(rg){const rh=jp(gd(c,'region-offers'),{})[rg];if(rh){pA=rh[1];pC=rh[2];sC=rh[3];sF=!!rh[5];}}
setPA($('.card-price [data-price-amount]',c),pA,pC);sh($('.card-price small',c),sF);const sb=$('.card-stores',c);if(sb){sb.textContent=shTxt(sC);tg(sb,'single',sC<2);}});syncP();}
let setPdpReg=null;
const tb=$('#offers-tbody');
if(tb){let sc='all',ssz='all',sr='all';const mImg=$('#product-main-image'),defS=df(mImg,'src'),stEl=$('#pdp-filter-status'),eRow=$('#offers-empty-row'),bLbl=$('#best-price-label'),bVal=$('#best-price-value'),bSub=$('#best-price-sub'),bCta=$('#best-price-cta');
const applyPdp=()=>{const rows=$$('tr[data-offer-row]',tb),alw=REG[sr]?REG[sr].split(','):null;let vis=0;
rows.forEach((r)=>{const hd=()=>{sh(r,0);r.dataset.sStk='-1';};if(alw&&!alw.includes(gd(r,'store-country')))return hd();const rC=gd(r,'store-currency');let nat=pf(df(r,'native')),mxN=pf(df(r,'max-native')||nat),usd=pf(df(r,'usd')),stk=df(r,'instock')==='1',szs=df(r,'sizes').split('|').filter(Boolean),oth=df(r,'other-sizes').split('|').filter(Boolean),cL=df(r,'color-label')||'',url=df(r,'url');
if(sc!=='all'&&ssz!=='all'){const cl=jp(gd(r,'variant-matrix'),{})[sc]?.[ssz];if(!cl)return hd();nat=mxN=cl[0];usd=cl[1];stk=true;szs=[ssz];oth=[];url=cl[2]||url;cL=cl[3]||'';}
else if(sc!=='all'){const co=jp(gd(r,'color-offers'),[]).find((c)=>c.colorKey===sc);if(!co)return hd();nat=co.minPriceNative;mxN=co.maxPriceNative??nat;usd=co.minPriceUsd;stk=!!co.inStock;szs=stk?(co.bestPriceSizes?.length?co.bestPriceSizes:(co.sizes||[])):[];oth=stk?(co.sizes||[]).filter((z)=>!szs.includes(z)):[];url=co.url||url;cL=co.colorLabel||'';}
else if(ssz!=='all'){const so=jp(gd(r,'size-offers'),[]).find((s)=>s.size===ssz);if(!so)return hd();nat=mxN=so.minPriceNative;usd=so.minPriceUsd;stk=true;szs=[ssz];oth=[];url=so.url||url;cL=so.colorLabel||'';}
const spr=stk&&mxN>nat+.02;sh(r,1);vis++;Object.assign(r.dataset,{sUsd:usd,sStk:stk?'1':'0',aNat:nat,aMax:mxN,aUrl:url,aSz:szs.join(', '),aCol:cL});tg(r,'is-oos',!stk);sh($('[data-row-from]',r),spr);setPA($('[data-row-price]',r),nat,rC);sd($('[data-native-note]',r),'native-amount',nat);
const zC=$('[data-row-sizes]',r),dB=$('[data-row-deal]',r);
if(zC){zC.textContent='';if(!stk||!szs.length)zC.append(mk('span','offer-price-native',stk?'In stock':'Sold out'));else{const w=mk('div','size-tags');szs.forEach((z)=>w.append(mk('span','size-tag',z)));zC.append(w);if(oth.length){const nt=mk('div','other-sizes-note','+ '+oth.join(', '));if(spr){const u=mk('span');setPA(u,mxN,rC);nt.append(' (up to ',u,')');}zC.append(nt);}}}
if(dB){dB.href=url;dB.textContent=stk?'View deal →':'Out of stock';tg(dB,'oos',!stk);}});
rows.sort((a,b)=>(N(b.dataset.sStk||0)-N(a.dataset.sStk||0))||(N(a.dataset.sUsd||999999)-N(b.dataset.sUsd||999999)));rows.forEach((r)=>tb.append(r));if(eRow){sh(eRow,!vis);tb.append(eRow);}
let win=null;rows.forEach((r)=>{rmC(r,'is-best');const b=$('[data-best-badge]',r);if(r.style.display!=='none'&&r.dataset.sStk==='1'&&!win){adC(r,'is-best');sh(b,1);win=r;}else sh(b,0);});
if(win&&bVal&&bCta&&bLbl){const sn=gd(win,'store-name')||'Shop',sC=gd(win,'store-currency')||'USD',iv=rows.filter((r)=>r.style.display!=='none'&&r.dataset.sStk==='1').length;bLbl.textContent=iv>=2?'Lowest across '+iv+' matching shops':'In stock at '+sn;setPA(bVal,win.dataset.aNat||df(win,'native'),sC);bCta.href=win.dataset.aUrl||df(win,'url');bCta.textContent='Best deal at '+sn+' →';rmC(bCta,'oos');if(bSub){let tx=df(bSub,'sub')||'';if(sc!=='all'||ssz!=='all'||sr!=='all'){const wS=win.dataset.aSz||'',wSp=pf(win.dataset.aMax)>pf(win.dataset.aNat)+.02,rT=sr!=='all'?'Ships from '+(RL[sr]||up(sr)):'',sT=ssz!=='all'?ssz:(wS&&!wS.includes(',')?wS+' only':(wSp?wS:'')),p=[win.dataset.aCol||'',sT,rT].filter(Boolean);tx=p.length?'This price: '+p.join(' · '):'';}bSub.textContent=tx;sh(bSub,tx);}}
else if(bLbl&&!vis){bLbl.textContent='No shops match those exact filters';sh(bSub,0);}
if(stEl){const p=[sc!=='all'?sc:'',ssz!=='all'?ssz:'',sr!=='all'?(RL[sr]||up(sr)):''].filter(Boolean);stEl.textContent=p.length?' · '+p.join(' + ')+' ('+vis+')':'';}
syncP();};
const actP=(k,v,cb)=>{const ls=$$(`[data-${k}]`),b=v&&ls.find((x)=>gd(x,k)===v);if(!b)return false;pick(ls,b);cb(v,b);return true;};
const bindP=(k,cb)=>{const ls=$$(`[data-${k}]`);ls.forEach((b)=>on(b,'click',()=>{pick(ls,b);cb(gd(b,k)||'all',b);applyPdp();}));};
bindP('color-select',(v,b)=>{sc=v;if(mImg){const nx=v==='all'?defS:(gd(b,'color-image')||defS);if(nx){mImg.removeAttribute('srcset');mImg.src=nx;}}});
bindP('size-select',(v)=>{ssz=v;});bindP('region-select',(v)=>{sr=v;const cr=v==='all'?'':v;setReg(cr);syncReg(cr);});
setPdpReg=(nr)=>{if(actP('region-select',nr||'all',(v)=>{sr=v;}))applyPdp();};
on($('#pdp-reset-filters'),'click',()=>{sc=ssz=sr='all';setReg('');syncReg('');['color-select','size-select','region-select'].forEach((k)=>$$(`[data-${k}]`).forEach((b)=>tg(b,'active',gd(b,k)==='all')));if(mImg&&defS){mImg.removeAttribute('srcset');mImg.src=defS;}applyPdp();});
const pr=ss(PK),iR=getReg();if(pr)ss(PK,'');let dr=0;if(pr&&actP('size-select',pr,(v)=>{ssz=v;}))dr=1;if(iR&&actP('region-select',iR,(v)=>{sr=v;}))dr=1;if(dr)applyPdp();}
const fB=$('[data-filter-bar]'),grid=$('[data-product-grid]');
const setSel=(s,v)=>{if(!s||v==null)return;if(v&&![...s.options].some((o)=>o.value===v))s.append(new Option(v,v));s.value=v;};
function applyGrid(){if(!fB||!grid)return;const fv=(k)=>($(`[data-f-${k}]`,fB)?.value||'');const q=lo(fv('query').trim()),sz=fv('size'),rg=fv('region'),cl=fv('color'),br=fv('brand'),cs=fv('closure'),mt=fv('material'),mx=pf(fv('maxprice')),oc=!!$('[data-f-compared]',fB)?.checked,so=fv('sort')||'stores',cards=$$('[data-product-card]',grid);let n=0;
cards.forEach((c)=>{let pU=pf(dg(c,'usd')||gd(c,'price-usd')||'0'),pA=pf(dg(c,'amt')||pU),pC=dg(c,'cur')||'USD',sC=pi(dg(c,'stores')||gd(c,'stores')),iC=dg(c,'compared')||gd(c,'compared')||'0',sF=dg(c,'from')==='1',hS=1,hR=1;
if(rg){const rh=jp(gd(c,'region-offers'),{})[rg];if(!rh)hR=0;else{pU=rh[0];pA=rh[1];pC=rh[2];sC=rh[3];iC=rh[4]?'1':'0';sF=!!rh[5];}}
if(sz){const sO=jp(gd(c,'size-offers'),{})[sz];if(!sO)hS=0;else if(!rg){pU=sO[0];sC=sO[3];pA=sC===1?sO[1]:sO[0];pC=sC===1?sO[2]:'USD';iC=sO[4]?'1':(sC>=2?'1':'0');sF=sC>=2;}else if(hR){const rm=jp(gd(c,'region-sizes'),null),rs=rm&&rm[rg]?rm[rg][sz]:(rm?null:sO);if(!rs)hS=0;else{pU=rs[0];sC=rs[3];pA=sC===1?rs[1]:rs[0];pC=sC===1?rs[2]:'USD';iC=rs[4]?'1':'0';sF=sC>=2;}}}
sd(c,'price-usd',pU);sd(c,'stores',sC);sd(c,'compared',iC);setPA($('.card-price [data-price-amount]',c),pA,pC);sh($('.card-price small',c),sF);const sB=$('.card-stores',c);if(sB){sB.textContent=shTxt(sC);tg(sB,'single',sC<2);}
const cm=gd(c,'material'),pc=conv(pU,'USD',cur),ok=hS&&hR&&(!q||gd(c,'title').includes(q))&&(!oc||iC==='1')&&(!cl||gd(c,'colors').split(',').includes(cl))&&(!br||gd(c,'brand')===br)&&(!cs||gd(c,'closure')===cs)&&(!mt||(mt==='synthetic'?['synthetic','microfiber'].includes(cm):cm===mt))&&!(N.isFinite(mx)&&mx>0&&pc>mx);
sh(c,ok);if(ok)n++;});
const gn=(e,k)=>pf(gd(e,k))||0;cards.sort((a,b)=>so==='price-asc'?gn(a,'price-usd')-gn(b,'price-usd'):so==='price-desc'?gn(b,'price-usd')-gn(a,'price-usd'):so==='saving'?(gn(b,'compared')-gn(a,'compared'))||(gn(b,'saving')-gn(a,'saving')):(gn(b,'compared')-gn(a,'compared'))||(gn(b,'stores')-gn(a,'stores'))||(gn(b,'saving')-gn(a,'saving')));cards.forEach((c)=>grid.append(c));
const cnt=$('[data-filter-count]',fB);if(cnt)cnt.textContent=n===cards.length?cards.length+' gloves':n+' / '+cards.length+' gloves';syncP();}
if(grid)on(grid,'click',(e)=>{if(!e.target.closest('a[href^="/p/"]'))return;const s=fB?$('[data-f-size]',fB):null;ss(PK,(s&&s.value)||gd(grid,'preset-size')||'');});
if(fB){const rS=$('[data-f-region]',fB);on(rS,'change',()=>{setReg(rS.value);syncReg(rS.value);});$$('input,select',fB).forEach((el)=>{on(el,'input',applyGrid);on(el,'change',applyGrid);});
const pSz=gd(grid,'preset-size'),sR=getReg();try{const sp=new URLSearchParams(location.search);let d=0;if(pSz&&!sp.get('size')){setSel($('[data-f-size]',fB),pSz);d=1;}
if(sp.toString()){const qi=$('[data-f-query]',fB);if(qi&&sp.get('q'))qi.value=sp.get('q');['size','region','color','brand','closure','material','maxprice','sort'].forEach((k)=>{if(sp.get(k))setSel($(`[data-f-${k}]`,fB),sp.get(k));});if(sp.get('region'))setReg(sp.get('region'));else if(sR)setSel(rS,sR);const cc=$('[data-f-compared]',fB);if(cc&&sp.get('compared')==='1')cc.checked=true;d=1;}else if(sR){setSel(rS,sR);d=1;}if(d)applyGrid();}catch(_){}}
$$('[data-global-region]').forEach((s)=>on(s,'change',(e)=>{const r=REGS.includes(e.target.value)?e.target.value:'';setReg(r);syncReg(r);if(fB){setSel($('[data-f-region]',fB),r);applyGrid();}if(setPdpReg)setPdpReg(r);if(hGrid)syncHome(r);}));
const normIt=(x)=>({slug:x.slug,title:x.title||x.slug,brand:x.brand||'',cat:x.cat||'Boxing',usd:N(x.usd)||0,saving:N(x.saving)||0,stores:pi(x.stores),beststore:x.beststore||'',besturl:x.besturl||'/p/'+x.slug+'/',instock:x.instock!==false&&x.instock!=='0',closure:x.closure||'velcro',material:lo(x.material||'unknown'),sizes:x.sizes||'',img:x.img||''});
const getT=()=>{const a=jp(ss(TK),[]);return Array.isArray(a)?a.slice(0,3).map(normIt):[];},setT=(a)=>ss(TK,a.length?JSON.stringify(a.slice(0,3)):'');
const cB=$('#compare-bar'),cC=$('#compare-chips'),oB=$('#btn-open-tape'),tB=$('#tape-backdrop'),tG=$('#tape-grid'),tV=$('#tape-verdict');
const dropS=(sl)=>{setT(getT().filter((x)=>x.slug!==sl));syncT();renderTape();};
function syncT(){const it=getT(),sl=new Set(it.map((x)=>x.slug));$$('[data-compare-btn]').forEach((b)=>{const v=sl.has(gd(b,'compare-slug'));tg(b,'active',v);b.textContent=v?'Comparing':'+ Compare';});if(!cB||!cC||!oB)return;if(!it.length){rmC(cB,'open');rmC(tB,'open');return;}
adC(cB,'open');cC.textContent='';it.forEach((x)=>{const ch=mk('span','compare-chip'),rm=mk('button','','×');rm.type='button';sa(rm,'aria-label','Remove '+x.title);on(rm,'click',()=>dropS(x.slug));ch.append(mk('span','',x.title.length>26?x.title.slice(0,25)+'…':x.title),rm);cC.append(ch);});
const w=it.length<2;if(w)cC.append(mk('span','compare-hint','Pick 1 more glove to compare'));oB.disabled=w;tg(oB,'is-waiting',w);oB.textContent=w?'Select 1 more glove':'Compare '+it.length+' Gloves →';}
function renderTape(){if(!tG)return;tG.textContent='';if(tV)tV.textContent='';const raw=getT();if(!raw.length)return;const pool=raw.filter((x)=>x.instock&&x.usd>0),ref=pool.length?pool:raw,mnU=M.min(...ref.map((x)=>x.usd||9999)),mxU=M.max(...ref.map((x)=>x.usd||0));
const it=raw.map((x)=>{const z=x.sizes?x.sizes.split(',').filter(Boolean).length:0,pts=M.round(45*(mnU/M.max(x.usd,1)))-(x.instock?0:20)+(MP[x.material]||16)+M.min(11,x.stores*2)+M.min(6,M.round(z*1.5))+M.min(10,M.round((x.saving||0)/3));return{...x,score:M.max(42,M.min(98,pts)),mR:MR[x.material]||2};});
const best=[...it].sort((a,b)=>b.score-a.score||(N(b.instock)-N(a.instock))||a.usd-b.usd||b.stores-a.stores)[0],chS=[...ref].sort((a,b)=>a.usd-b.usd||b.stores-a.stores)[0]?.slug,chp=it.find((x)=>x.slug===chS)||it[0],mul=it.length>=2;
const vC=(cl,bC,bT,pT)=>{const c=mk('div','verdict-card '+cl);c.append(mk('div','verdict-badge '+bC,bT),mk('p','',pT));return c;};
if(tV){if(!mul)tV.append(vC('','neutral','PICK 1 MORE GLOVE','Click "+ Compare" on another glove to see the winner.'));
else if(best.slug===chp.slug){const rv=it.filter((x)=>x.slug!==best.slug).sort((a,b)=>b.usd-a.usd)[0],df=rv?M.max(0,rv.usd-best.usd):0;tV.append(vC('best','win','BEST VALUE & LOWEST ('+best.score+'/100)',best.title+' wins at '+fmtU(best.usd)+(df>=.5?', saving '+fmtU(df)+' vs '+rv.title:'')+(best.stores>=2?' across '+best.stores+' shops.':'.')));}
else{const vg=mk('div','verdict-grid'),df=M.max(0,best.usd-chp.usd);vg.append(vC('best','win','BEST VALUE ('+best.score+'/100)',best.title+': '+(ML[best.material]||'top build')+' at '+fmtU(best.usd)+'.'),vC('cheap','cheap','LOWEST PRICE',chp.title+' saves '+fmtU(df)+' upfront ('+fmtU(chp.usd)+' vs '+fmtU(best.usd)+').'));tV.append(vg);}}
const mx=(k)=>M.max(...it.map((x)=>x[k])),mn=(k)=>M.min(...it.map((x)=>x[k])),mSv=mx('saving'),nSv=mn('saving'),mSt=mx('stores'),nSt=mn('stores'),mMt=mx('mR'),nMt=mn('mR');
it.forEach((x)=>{const w=mul&&x.slug===best.slug,c=mul&&x.slug===chp.slug,col=mk('div','tape-col'+(w?' is-winner':'')),top=mk('div','tape-col-top'),cr=mk('span','tape-crown '+(w?'win':c?'cheap':'neutral'),w?'BEST VALUE · '+x.score+'/100':c?'LOWEST · '+x.score+'/100':mul?'Score · '+x.score+'/100':'Selected'),rm=mk('button','tape-remove','Remove ×');rm.type='button';on(rm,'click',()=>dropS(x.slug));top.append(cr,rm);col.append(top);
if(x.img){const im=mk('img');im.src=x.img;im.alt=x.title;col.append(im);}if(x.brand)col.append(mk('div','card-brand',x.brand));const h=mk('a','tape-title',x.title);h.href='/p/'+x.slug+'/';col.append(h);
[['Lowest Price',fmtU(x.usd),mul&&c&&(mxU-x.usd)>=1?'Save '+fmtU(mxU-x.usd):''],['Biggest Deal',x.saving>=5?'Up to '+x.saving+'% off':'Regular price',mul&&x.saving>=5&&x.saving===mSv&&nSv<mSv?'Best Deal':''],['Best For',USE[x.cat]||'Boxing',''],['Material',ML[x.material]||'Check specs',mul&&x.mR===3&&x.mR===mMt&&nMt<mMt?'Best Material':''],['Closure',x.closure==='lace-up'?'Lace-Up':'Velcro',''],['Shops',shTxt(x.stores),mul&&x.stores>=2&&x.stores===mSt&&nSt<mSt?'Most Stock':''],['Sizes',x.sizes||'See page','']].forEach(([k,v,t])=>{const r=mk('div','tape-row'+(t?' is-win':'')),vb=mk('div','tape-val');vb.append(mk('strong','',v));if(t)vb.append(mk('span','tape-win-pill',t));r.append(mk('span','tape-key',k),vb);col.append(r);});
const ft=mk('div','tape-foot'),okU=x.instock&&x.beststore&&/^https?:\/\//i.test(x.besturl),a=mk('a','tape-cta '+(okU&&w?'primary':'outline'),okU?'Best deal at '+x.beststore+' →':'Check stores →');a.href=okU?x.besturl:'/p/'+x.slug+'/';if(okU){a.target='_blank';a.rel='sponsored nofollow noopener';}
const sA=mk('a','tape-sublink',x.stores>=2?'All '+x.stores+' store prices →':'Full details →');sA.href='/p/'+x.slug+'/';ft.append(a,sA);col.append(ft);tG.append(col);});}
const KEYS=['slug','title','brand','cat','usd','saving','stores','beststore','besturl','instock','closure','material','sizes','img'];
$$('[data-compare-btn]').forEach((b)=>on(b,'click',(e)=>{e.preventDefault();e.stopPropagation();const sl=gd(b,'compare-slug'),l=getT();if(l.some((x)=>x.slug===sl))setT(l.filter((x)=>x.slug!==sl));else{if(l.length>=3)l.shift();const o={};KEYS.forEach((k)=>{o[k]=gd(b,'compare-'+k);});l.push(normIt(o));setT(l);}syncT();}));
on(oB,'click',()=>{if(!oB.disabled){renderTape();adC(tB,'open');}});on($('#btn-clear-tape'),'click',()=>{setT([]);syncT();});on($('#btn-close-tape'),'click',()=>rmC(tB,'open'));on(tB,'click',(e)=>{if(e.target===tB)rmC(tB,'open');});
let idxP=null;const loadIdx=()=>idxP||(idxP=fetch('/search-index.json').then((r)=>r.ok?r.json():[]).catch(()=>[]));
$$('[data-global-search]').forEach((w)=>{const inp=$('input',w),dd=$('[data-search-dropdown]',w);if(!inp||!dd)return;const run=async()=>{const q=lo(inp.value.trim());if(q.length<2){rmC(dd,'open');dd.textContent='';return;}
const tk=q.split(/\s+/).filter(Boolean),ht=(await loadIdx()).filter((x)=>tk.every((t)=>(x.s||'').includes(t))).slice(0,8);dd.textContent='';if(!ht.length)dd.append(mk('div','search-item','No matching gloves found.'));else ht.forEach((m)=>{const a=mk('a','search-item');a.href=m.u;if(m.i){const im=mk('img');im.src=m.i;im.alt='';im.loading='lazy';a.append(im);}const mt=mk('div','search-item-meta');mt.append(mk('div','search-item-title',m.t),mk('div','search-item-sub',m.p!=null?'From '+fmtU(m.p)+' · '+(m.c>0?shTxt(m.c):'View'):(m.k||'Collection')));a.append(mt);dd.append(a);});adC(dd,'open');};
on(inp,'focus',()=>{loadIdx();if(inp.value.trim().length>=2)run();});on(inp,'input',run);on(D,'click',(e)=>{if(!w.contains(e.target))rmC(dd,'open');});});
const hF=$('[data-hero-search-form]');if(hF)on(hF,'submit',async(e)=>{e.preventDefault();const q=($('input[name="q"]',hF)?.value||'').trim(),rS=$('[data-global-region]',hF),r=rS&&REGS.includes(rS.value)?rS.value:getReg();setReg(r);syncReg(r);if(!q){location.href='/deals/'+(r?'?region='+encodeURIComponent(r):'');return;}
const tk=lo(q).split(/\s+/).filter(Boolean),ht=(await loadIdx()).filter((x)=>tk.every((t)=>(x.s||'').includes(t)));if(ht.length===1){location.href=ht[0].u;return;}
const bS=lo(q).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),bH=ht.find((h)=>h.k==='Brand'&&h.u==='/brands/'+bS+'/');if(bH){location.href=bH.u+(r?'?region='+encodeURIComponent(r):'');return;}
const pH=ht.find((h)=>h.g),sp=new URLSearchParams({q});if(r)sp.set('region',r);location.href=(pH?'/'+pH.g+'/':'/deals/')+'?'+sp.toString();});
const sR=getReg();syncReg(sR);if(sR&&hGrid)syncHome(sR);syncT();syncP();
})();
