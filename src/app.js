(function(){
  'use strict';
  const CUR_KEY='strikingscout_currency',REG_KEY='strikingscout_region',TAPE_KEY='strikingscout_tape',PREF_SZ='strikingscout_pref_size';
  const CURS=['USD','EUR','GBP','CAD','AUD'],REGS=['usca','uk','eu','au','th'];
  const SYM={USD:'$',EUR:'€',GBP:'£',CAD:'CA$',AUD:'A$',THB:'฿'};
  const REGIONS={all:null,usca:['US','CA'],uk:['GB'],eu:['EU','NL','IT','ES','AT','DE','FR','PL','BE','PT','SE','NO','CH'],au:['AU','NZ'],th:['TH']};
  const RL={usca:'US & CA',uk:'UK',eu:'Europe',au:'Australia',th:'Thailand'};
  const USE_MAP={'Muay Thai':'Clinch & Kicks (Muay Thai)',Sparring:'Partner Sparring',Bag:'Heavy Bag & Pads',MMA:'Open-Palm MMA',Boxing:'All-Around Boxing'};
  const MAT_LABEL={leather:'Genuine Leather',microfiber:'Pro Microfiber',synthetic:'Synthetic PU',unknown:'Check shop specs'};
  const MAT_RANK={leather:3,microfiber:3,unknown:2,synthetic:1},MAT_PTS={leather:28,microfiber:26,unknown:16,synthetic:12};
  const rates=(window.__SS_RATES__&&window.__SS_RATES__.rates)||{EUR:1,USD:1.058,GBP:0.832,CAD:1.482,AUD:1.628,THB:36.45};
  const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const ga=(e,k)=>e?e.getAttribute(k):'',sa=(e,k,v)=>{if(e)e.setAttribute(k,String(v));};
  const gd=(e,k)=>ga(e,'data-'+k),sd=(e,k,v)=>sa(e,'data-'+k,v);
  const jp=(s,d)=>{try{return s?JSON.parse(s):d;}catch(_){return d;}};
  const mk=(t,c,tx)=>{const e=document.createElement(t);if(c)e.className=c;if(tx!=null)e.textContent=tx;return e;};
  const lsG=(k)=>{try{return localStorage.getItem(k)||'';}catch(_){return '';}};
  const lsS=(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k);}catch(_){}};
  const ssG=(k)=>{try{return sessionStorage.getItem(k)||'';}catch(_){return '';}};
  const ssS=(k,v)=>{try{v?sessionStorage.setItem(k,v):sessionStorage.removeItem(k);}catch(_){}};
  const getReg=()=>{const r=lsG(REG_KEY);return REGS.includes(r)?r:'';};
  const setReg=(r)=>lsS(REG_KEY,REGS.includes(r)?r:'');
  const syncRegSelects=(r)=>$$('[data-global-region]').forEach((s)=>{if(s.value!==r)s.value=r;});
  const shopsTxt=(n)=>n>=2?n+' shops':n===1?'1 shop':'Sold out';
  const pick=(ls,on)=>ls.forEach((x)=>x.classList.toggle('active',x===on));

  let cur=CURS.includes(lsG(CUR_KEY))?lsG(CUR_KEY):'USD';
  const conv=(a,f,t)=>{const n=Number(a);if(!Number.isFinite(n))return NaN;const fc=String(f||'USD').toUpperCase(),tc=String(t||'USD').toUpperCase();if(fc===tc)return n;const rf=fc==='EUR'?1:Number(rates[fc]),rt=tc==='EUR'?1:Number(rates[tc]);return rf&&rt?(n/rf)*rt:n;};
  const fmt=(a,c)=>{const n=Number(a);if(!Number.isFinite(n))return '';const cd=String(c||'USD').toUpperCase(),sy=SYM[cd]||cd+' ';return cd==='THB'?sy+Math.round(n).toLocaleString('en-US'):sy+(Math.round(n*100)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});};
  const fmtUsd=(u)=>fmt(conv(u,'USD',cur),cur);
  const setPA=(e,a,c)=>{sd(e,'price-amount',a);sd(e,'price-currency',c);};

  function syncPrices(){
    $$('[data-currency-select]').forEach((s)=>{if(s.value!==cur)s.value=cur;});
    $$('[data-price-amount][data-price-currency]').forEach((el)=>{const a=parseFloat(gd(el,'price-amount'));if(Number.isFinite(a))el.textContent=fmt(conv(a,gd(el,'price-currency'),cur),cur);});
    $$('[data-native-note]').forEach((el)=>{const sc=gd(el,'store-currency'),na=parseFloat(gd(el,'native-amount'));if(sc&&Number.isFinite(na))el.textContent=sc===cur?'Exact checkout currency ('+sc+')':'Checkout in '+sc+': '+fmt(na,sc);});
  }

  $$('[data-currency-select]').forEach((sel)=>sel.addEventListener('change',(e)=>{const v=e.target.value;if(CURS.includes(v)){cur=v;lsS(CUR_KEY,v);syncPrices();applyGridFilters();renderTapeModal();}}));

  document.addEventListener('keydown',(e)=>{
    if(e.key==='Escape'){$('#tape-backdrop')?.classList.remove('open');$$('.search-dropdown.open').forEach((d)=>d.classList.remove('open'));return;}
    if(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||''))return;
    const inp=$('[data-global-search] input');if(inp){e.preventDefault();inp.focus();}
  });

  $$('.swatch-dot[data-swatch-image]').forEach((d)=>{
    const src=gd(d,'swatch-image'),img=src?d.closest('.product-card')?.querySelector('.card-media img'):null;
    if(!img)return;
    const sw=()=>{img.removeAttribute('srcset');img.src=src;};
    d.addEventListener('mouseenter',sw);
    d.addEventListener('click',(e)=>{e.preventDefault();e.stopPropagation();sw();});
  });

  const homeGrid=$('[data-home-grid]');
  function syncHomeRegion(rg){
    if(!homeGrid)return;
    $$('[data-product-card]',homeGrid).forEach((c)=>{
      let pA=parseFloat(gd(c,'def-amt')||gd(c,'def-usd')||'0'),pC=gd(c,'def-cur')||'USD',sC=parseInt(gd(c,'def-stores')||'0',10),sF=gd(c,'def-from')==='1';
      if(rg){const rh=jp(gd(c,'region-offers'),{})[rg];if(rh){pA=rh[1];pC=rh[2];sC=rh[3];sF=Boolean(rh[5]);}}
      setPA($('.card-price [data-price-amount]',c),pA,pC);
      const fr=$('.card-price small',c),sb=$('.card-stores',c);
      if(fr)fr.style.display=sF?'':'none';
      if(sb){sb.textContent=shopsTxt(sC);sb.classList.toggle('single',sC<2);}
    });
    syncPrices();
  }

  let setPdpRegionExternal=null;
  const tbody=$('#offers-tbody');
  if(tbody){
    let sc='all',ss='all',sr='all';
    const mainImg=$('#product-main-image'),defSrc=gd(mainImg,'default-src');
    const stEl=$('#pdp-filter-status'),emptyRow=$('#offers-empty-row');
    const bLbl=$('#best-price-label'),bVal=$('#best-price-value'),bSub=$('#best-price-sub'),bCta=$('#best-price-cta');

    const applyPdp=()=>{
      const rows=$$('tr[data-offer-row]',tbody),allow=REGIONS[sr]||null;
      let vis=0;
      rows.forEach((r)=>{
        const hide=()=>{r.style.display='none';r.dataset.sortStock='-1';};
        if(allow&&!allow.includes(gd(r,'store-country')))return hide();
        const rCur=gd(r,'store-currency');
        let nat=parseFloat(gd(r,'default-native')),maxNat=parseFloat(gd(r,'default-max-native')||nat),usd=parseFloat(gd(r,'default-usd'));
        let stk=gd(r,'default-instock')==='1',szs=gd(r,'default-sizes').split('|').filter(Boolean);
        let otherSzs=gd(r,'default-other-sizes').split('|').filter(Boolean),cLbl=gd(r,'default-color-label')||'',url=gd(r,'default-url');

        if(sc!=='all'&&ss!=='all'){
          const cell=jp(gd(r,'variant-matrix'),{})[sc]?.[ss];
          if(!cell)return hide();
          nat=maxNat=cell[0];usd=cell[1];stk=true;szs=[ss];otherSzs=[];url=cell[2]||url;cLbl=cell[3]||'';
        }else if(sc!=='all'){
          const co=jp(gd(r,'color-offers'),[]).find((c)=>c.colorKey===sc);
          if(!co)return hide();
          nat=co.minPriceNative;maxNat=co.maxPriceNative??nat;usd=co.minPriceUsd;stk=Boolean(co.inStock);
          szs=stk?(co.bestPriceSizes?.length?co.bestPriceSizes:(co.sizes||[])):[];
          otherSzs=stk?(co.sizes||[]).filter((z)=>!szs.includes(z)):[];
          url=co.url||url;cLbl=co.colorLabel||'';
        }else if(ss!=='all'){
          const so=jp(gd(r,'size-offers'),[]).find((s)=>s.size===ss);
          if(!so)return hide();
          nat=maxNat=so.minPriceNative;usd=so.minPriceUsd;stk=true;szs=[ss];otherSzs=[];url=so.url||url;cLbl=so.colorLabel||'';
        }

        const hasSpread=stk&&maxNat>nat+0.02;
        r.style.display='';vis++;
        Object.assign(r.dataset,{sortUsd:usd,sortStock:stk?'1':'0',activeNative:nat,activeMaxNative:maxNat,activeUrl:url,activeSizes:szs.join(', '),activeColor:cLbl});
        r.classList.toggle('is-oos',!stk);
        const fEl=$('[data-row-from]',r),dBtn=$('[data-row-deal]',r),zCell=$('[data-row-sizes]',r);
        if(fEl)fEl.style.display=hasSpread?'':'none';
        setPA($('[data-row-price]',r),nat,rCur);
        sd($('[data-native-note]',r),'native-amount',nat);
        if(zCell){
          zCell.textContent='';
          if(!stk||!szs.length)zCell.appendChild(mk('span','offer-price-native',stk?'In stock':'Sold out'));
          else{
            const w=mk('div','size-tags');szs.forEach((z)=>w.appendChild(mk('span','size-tag',z)));zCell.appendChild(w);
            if(otherSzs.length){
              const nt=mk('div','other-sizes-note','+ '+otherSzs.join(', '));
              if(hasSpread){const up=mk('span');setPA(up,maxNat,rCur);nt.append(' (up to ',up,')');}
              zCell.appendChild(nt);
            }
          }
        }
        if(dBtn){dBtn.href=url;dBtn.textContent=stk?'View deal →':'Out of stock';dBtn.classList.toggle('oos',!stk);}
      });

      rows.sort((a,b)=>(Number(b.dataset.sortStock||0)-Number(a.dataset.sortStock||0))||(Number(a.dataset.sortUsd||999999)-Number(b.dataset.sortUsd||999999)));
      rows.forEach((r)=>tbody.appendChild(r));
      if(emptyRow){emptyRow.style.display=vis===0?'':'none';tbody.appendChild(emptyRow);}

      let win=null;
      rows.forEach((r)=>{
        r.classList.remove('is-best');const b=$('[data-best-badge]',r);
        if(r.style.display!=='none'&&r.dataset.sortStock==='1'&&!win){r.classList.add('is-best');if(b)b.style.display='';win=r;}
        else if(b)b.style.display='none';
      });

      if(win&&bVal&&bCta&&bLbl){
        const sn=gd(win,'store-name')||'Shop',sCur=gd(win,'store-currency')||'USD';
        const iv=rows.filter((r)=>r.style.display!=='none'&&r.dataset.sortStock==='1').length;
        bLbl.textContent=iv>=2?'Lowest across '+iv+' matching shops':'In stock at '+sn;
        setPA(bVal,win.dataset.activeNative||gd(win,'default-native'),sCur);
        bCta.href=win.dataset.activeUrl||gd(win,'default-url');
        bCta.textContent='Best deal at '+sn+' →';bCta.classList.remove('oos');
        if(bSub){
          let tx=gd(bSub,'default-sub')||'';
          if(sc!=='all'||ss!=='all'||sr!=='all'){
            const wSzs=win.dataset.activeSizes||'',wSpr=parseFloat(win.dataset.activeMaxNative)>parseFloat(win.dataset.activeNative)+0.02;
            const rTxt=sr!=='all'?'Ships from '+(RL[sr]||sr.toUpperCase()):'';
            const szTxt=ss!=='all'?ss:(wSzs&&!wSzs.includes(',')?wSzs+' only':(wSpr?wSzs:''));
            const pts=[win.dataset.activeColor||'',szTxt,rTxt].filter(Boolean);
            tx=pts.length?'This price: '+pts.join(' · '):'';
          }
          bSub.textContent=tx;bSub.style.display=tx?'':'none';
        }
      }else if(bLbl&&vis===0){
        bLbl.textContent='No shops match those exact filters';
        if(bSub)bSub.style.display='none';
      }

      if(stEl){
        const pts=[sc!=='all'?sc:'',ss!=='all'?ss:'',sr!=='all'?(RL[sr]||sr.toUpperCase()):''].filter(Boolean);
        stEl.textContent=pts.length?' · '+pts.join(' + ')+' ('+vis+')':'';
      }
      syncPrices();
    };

    const actP=(k,v,cb)=>{const ls=$$(`[data-${k}]`),b=v&&ls.find((x)=>gd(x,k)===v);if(!b)return false;pick(ls,b);cb(v,b);return true;};
    const bindPdp=(k,cb)=>{const ls=$$(`[data-${k}]`);ls.forEach((b)=>b.addEventListener('click',()=>{pick(ls,b);cb(gd(b,k)||'all',b);applyPdp();}));};
    bindPdp('color-select',(v,b)=>{sc=v;if(mainImg){const nx=v==='all'?defSrc:(gd(b,'color-image')||defSrc);if(nx){mainImg.removeAttribute('srcset');mainImg.src=nx;}}});
    bindPdp('size-select',(v)=>{ss=v;});
    bindPdp('region-select',(v)=>{sr=v;const cr=v==='all'?'':v;setReg(cr);syncRegSelects(cr);});
    setPdpRegionExternal=(nr)=>{if(actP('region-select',nr||'all',(v)=>{sr=v;}))applyPdp();};
    $('#pdp-reset-filters')?.addEventListener('click',()=>{
      sc=ss=sr='all';setReg('');syncRegSelects('');
      ['color-select','size-select','region-select'].forEach((k)=>$$(`[data-${k}]`).forEach((b)=>b.classList.toggle('active',gd(b,k)==='all')));
      if(mainImg&&defSrc){mainImg.removeAttribute('srcset');mainImg.src=defSrc;}
      applyPdp();
    });
    const pref=ssG(PREF_SZ),initRg=getReg();
    if(pref)ssS(PREF_SZ,'');
    let dirty=false;
    if(pref&&actP('size-select',pref,(v)=>{ss=v;}))dirty=true;
    if(initRg&&actP('region-select',initRg,(v)=>{sr=v;}))dirty=true;
    if(dirty)applyPdp();
  }

  const fBar=$('[data-filter-bar]'),grid=$('[data-product-grid]');
  const setSel=(s,v)=>{if(!s||v==null)return;if(v&&!Array.from(s.options).some((o)=>o.value===v))s.appendChild(new Option(v,v));s.value=v;};

  function applyGridFilters(){
    if(!fBar||!grid)return;
    const fv=(k)=>($(`[data-f-${k}]`,fBar)?.value||'');
    const q=fv('query').trim().toLowerCase(),sz=fv('size'),rg=fv('region'),cl=fv('color'),br=fv('brand'),cs=fv('closure'),mt=fv('material');
    const mx=parseFloat(fv('maxprice')),oc=Boolean($('[data-f-compared]',fBar)?.checked),so=fv('sort')||'stores';
    const cards=$$('[data-product-card]',grid);
    let shown=0;
    cards.forEach((c)=>{
      let pU=parseFloat(gd(c,'def-usd')||gd(c,'price-usd')||'0'),pA=parseFloat(gd(c,'def-amt')||pU),pC=gd(c,'def-cur')||'USD';
      let sC=parseInt(gd(c,'def-stores')||gd(c,'stores')||'0',10),iC=gd(c,'def-compared')||gd(c,'compared')||'0',sF=gd(c,'def-from')==='1',hS=true,hR=true;

      if(rg){
        const rh=jp(gd(c,'region-offers'),{})[rg];
        if(!rh)hR=false;else{pU=rh[0];pA=rh[1];pC=rh[2];sC=rh[3];iC=rh[4]?'1':'0';sF=Boolean(rh[5]);}
      }
      if(sz){
        const sh=jp(gd(c,'size-offers'),{})[sz];
        if(!sh)hS=false;
        else if(!rg){pU=sh[0];sC=sh[3];pA=sC===1?sh[1]:sh[0];pC=sC===1?sh[2]:'USD';iC=sh[4]?'1':(sC>=2?'1':'0');sF=sC>=2;}
        else if(hR){const rsm=jp(gd(c,'region-sizes'),null),rsh=rsm&&rsm[rg]?rsm[rg][sz]:(rsm?null:sh);if(!rsh)hS=false;else{pU=rsh[0];sC=rsh[3];pA=sC===1?rsh[1]:rsh[0];pC=sC===1?rsh[2]:'USD';iC=rsh[4]?'1':'0';sF=sC>=2;}}
      }
      sd(c,'price-usd',pU);sd(c,'stores',sC);sd(c,'compared',iC);
      setPA($('.card-price [data-price-amount]',c),pA,pC);
      const frEl=$('.card-price small',c),stBadge=$('.card-stores',c);
      if(frEl)frEl.style.display=sF?'':'none';
      if(stBadge){stBadge.textContent=shopsTxt(sC);stBadge.classList.toggle('single',sC<2);}

      const cm=gd(c,'material'),pc=conv(pU,'USD',cur);
      const ok=hS&&hR&&(!q||gd(c,'title').includes(q))&&(!oc||iC==='1')&&(!cl||gd(c,'colors').split(',').includes(cl))&&(!br||gd(c,'brand')===br)&&(!cs||gd(c,'closure')===cs)&&(!mt||(mt==='synthetic'?['synthetic','microfiber'].includes(cm):cm===mt))&&!(Number.isFinite(mx)&&mx>0&&pc>mx);
      c.style.display=ok?'':'none';if(ok)shown++;
    });
    const gn=(e,k)=>parseFloat(gd(e,k))||0;
    cards.sort((a,b)=>so==='price-asc'?gn(a,'price-usd')-gn(b,'price-usd'):so==='price-desc'?gn(b,'price-usd')-gn(a,'price-usd'):so==='saving'?(gn(b,'compared')-gn(a,'compared'))||(gn(b,'saving')-gn(a,'saving')):(gn(b,'compared')-gn(a,'compared'))||(gn(b,'stores')-gn(a,'stores'))||(gn(b,'saving')-gn(a,'saving')));
    cards.forEach((c)=>grid.appendChild(c));
    const cnt=$('[data-filter-count]',fBar);if(cnt)cnt.textContent=shown===cards.length?cards.length+' gloves':shown+' / '+cards.length+' gloves';
    syncPrices();
  }

  if(grid){
    grid.addEventListener('click',(e)=>{
      if(!e.target.closest('a[href^="/p/"]'))return;
      const szSel=fBar?$('[data-f-size]',fBar):null,actSz=(szSel&&szSel.value)||gd(grid,'preset-size');
      ssS(PREF_SZ,actSz||'');
    });
  }

  if(fBar){
    const rSel=$('[data-f-region]',fBar);
    rSel?.addEventListener('change',()=>{setReg(rSel.value);syncRegSelects(rSel.value);});
    $$('input,select',fBar).forEach((el)=>{el.addEventListener('input',applyGridFilters);el.addEventListener('change',applyGridFilters);});
    const presetSz=gd(grid,'preset-size'),sRg=getReg();
    try{
      const sp=new URLSearchParams(window.location.search);
      let dirty=false;
      if(presetSz&&!sp.get('size')){setSel($('[data-f-size]',fBar),presetSz);dirty=true;}
      if(sp.toString()){
        const qi=$('[data-f-query]',fBar);if(qi&&sp.get('q'))qi.value=sp.get('q');
        ['size','region','color','brand','closure','material','maxprice','sort'].forEach((k)=>{if(sp.get(k))setSel($(`[data-f-${k}]`,fBar),sp.get(k));});
        if(sp.get('region'))setReg(sp.get('region'));else if(sRg)setSel(rSel,sRg);
        const cc=$('[data-f-compared]',fBar);if(cc&&sp.get('compared')==='1')cc.checked=true;
        dirty=true;
      }else if(sRg){
        setSel(rSel,sRg);dirty=true;
      }
      if(dirty)applyGridFilters();
    }catch(_){}
  }

  $$('[data-global-region]').forEach((s)=>s.addEventListener('change',(e)=>{
    const r=REGS.includes(e.target.value)?e.target.value:'';
    setReg(r);syncRegSelects(r);
    if(fBar){setSel($('[data-f-region]',fBar),r);applyGridFilters();}
    if(setPdpRegionExternal)setPdpRegionExternal(r);
    if(homeGrid)syncHomeRegion(r);
  }));

  const normItem=(x)=>({
    slug:x.slug,title:x.title||x.slug,brand:x.brand||'',cat:x.cat||'Boxing',
    usd:Number(x.usd)||0,saving:Number(x.saving)||0,stores:parseInt(x.stores,10)||0,
    beststore:x.beststore||'',besturl:x.besturl||'/p/'+x.slug+'/',
    instock:x.instock!==false&&x.instock!=='0',closure:x.closure||'velcro',
    material:String(x.material||'unknown').toLowerCase(),sizes:x.sizes||'',img:x.img||''
  });
  const getTape=()=>{const a=jp(ssG(TAPE_KEY),[]);return Array.isArray(a)?a.slice(0,3).map(normItem):[];};
  const setTape=(a)=>ssS(TAPE_KEY,a.length?JSON.stringify(a.slice(0,3)):'');
  const cBar=$('#compare-bar'),cChips=$('#compare-chips'),oBtn=$('#btn-open-tape'),tBack=$('#tape-backdrop'),tGrid=$('#tape-grid'),tVerd=$('#tape-verdict');
  const dropSlug=(sl)=>{setTape(getTape().filter((x)=>x.slug!==sl));syncTape();renderTapeModal();};

  function syncTape(){
    const items=getTape(),slugs=new Set(items.map((x)=>x.slug));
    $$('[data-compare-btn]').forEach((b)=>{const on=slugs.has(gd(b,'compare-slug'));b.classList.toggle('active',on);b.textContent=on?'Comparing':'+ Compare';});
    if(!cBar||!cChips||!oBtn)return;
    if(!items.length){cBar.classList.remove('open');tBack?.classList.remove('open');return;}
    cBar.classList.add('open');cChips.textContent='';
    items.forEach((it)=>{
      const ch=mk('span','compare-chip'),rm=mk('button','','×');rm.type='button';sa(rm,'aria-label','Remove '+it.title);
      rm.addEventListener('click',()=>dropSlug(it.slug));
      ch.append(mk('span','',it.title.length>26?it.title.slice(0,25)+'…':it.title),rm);cChips.appendChild(ch);
    });
    const wait=items.length<2;
    if(wait)cChips.appendChild(mk('span','compare-hint','Pick 1 or 2 more gloves to compare head-to-head'));
    oBtn.disabled=wait;oBtn.classList.toggle('is-waiting',wait);
    oBtn.textContent=wait?'Select 1 more glove':'Compare '+items.length+' Gloves →';
  }

  function renderTapeModal(){
    if(!tGrid)return;
    tGrid.textContent='';if(tVerd)tVerd.textContent='';
    const raw=getTape();if(!raw.length)return;
    const pool=raw.filter((x)=>x.instock&&x.usd>0),ref=pool.length?pool:raw;
    const minUsd=Math.min(...ref.map((x)=>x.usd||9999)),maxUsd=Math.max(...ref.map((x)=>x.usd||0));

    const items=raw.map((it)=>{
      const szCnt=it.sizes?it.sizes.split(',').filter(Boolean).length:0;
      const pts=Math.round(45*(minUsd/Math.max(it.usd,1)))-(it.instock?0:20)+(MAT_PTS[it.material]||16)+Math.min(11,it.stores*2)+Math.min(6,Math.round(szCnt*1.5))+Math.min(10,Math.round((it.saving||0)/3));
      return{...it,score:Math.max(42,Math.min(98,pts)),matRank:MAT_RANK[it.material]||2};
    });

    const bestVal=[...items].sort((a,b)=>b.score-a.score||(Number(b.instock)-Number(a.instock))||a.usd-b.usd||b.stores-a.stores)[0];
    const chpSlug=[...ref].sort((a,b)=>a.usd-b.usd||b.stores-a.stores)[0]?.slug;
    const cheapest=items.find((x)=>x.slug===chpSlug)||items[0],multi=items.length>=2;
    const vCard=(cls,bCls,bTxt,pTxt)=>{const c=mk('div','verdict-card '+cls);c.append(mk('div','verdict-badge '+bCls,bTxt),mk('p','',pTxt));return c;};

    if(tVerd){
      if(!multi){
        tVerd.appendChild(vCard('','neutral','PICK 1 MORE GLOVE','Close this window and click "+ Compare" on another glove to see the head-to-head winner.'));
      }else if(bestVal.slug===cheapest.slug){
        const rival=items.filter((x)=>x.slug!==bestVal.slug).sort((a,b)=>b.usd-a.usd)[0],diff=rival?Math.max(0,rival.usd-bestVal.usd):0;
        const mNote=bestVal.material==='leather'?'real leather, ':bestVal.material==='microfiber'?'pro microfiber, ':'';
        const sfx=bestVal.stores>=2?' across '+bestVal.stores+' in-stock shops.':'.';
        const msg=diff>=0.5?bestVal.title+' wins on both price ('+fmtUsd(bestVal.usd)+') and specs: '+mNote+'saving you '+fmtUsd(diff)+' vs '+rival.title+sfx:bestVal.title+' takes the win ('+bestVal.score+'/100) at '+fmtUsd(bestVal.usd)+sfx;
        tVerd.appendChild(vCard('best','win','CLEAR WINNER · BEST VALUE & LOWEST ('+bestVal.score+'/100)',msg));
      }else{
        const vg=mk('div','verdict-grid'),diff=Math.max(0,bestVal.usd-cheapest.usd);
        const why=bestVal.material==='leather'?'real leather':bestVal.material==='microfiber'?'pro microfiber':'wider shop stock';
        vg.append(
          vCard('best','win','OVERALL BEST VALUE ('+bestVal.score+'/100)',bestVal.title+' wins on value: '+(MAT_LABEL[bestVal.material]||'strong build').toLowerCase()+' at '+fmtUsd(bestVal.usd)+(bestVal.stores>=2?', in stock across '+bestVal.stores+' shops.':'.')),
          vCard('cheap','cheap','LOWEST PRICE RIGHT NOW',cheapest.title+' saves you '+fmtUsd(diff)+' upfront ('+fmtUsd(cheapest.usd)+' vs '+fmtUsd(bestVal.usd)+'), while '+bestVal.title+' gives you '+why+'.')
        );
        tVerd.appendChild(vg);
      }
    }

    const maxSav=Math.max(...items.map((x)=>x.saving)),minSav=Math.min(...items.map((x)=>x.saving));
    const maxSt=Math.max(...items.map((x)=>x.stores)),minSt=Math.min(...items.map((x)=>x.stores));
    const maxMat=Math.max(...items.map((x)=>x.matRank)),minMat=Math.min(...items.map((x)=>x.matRank));

    items.forEach((it)=>{
      const isWin=multi&&it.slug===bestVal.slug,isChp=multi&&it.slug===cheapest.slug;
      const col=mk('div','tape-col'+(isWin?' is-winner':'')),top=mk('div','tape-col-top');
      const crown=isWin?mk('span','tape-crown win','BEST VALUE · '+it.score+'/100'):isChp?mk('span','tape-crown cheap','LOWEST · '+it.score+'/100'):mk('span','tape-crown neutral',multi?'Score · '+it.score+'/100':'Selected');
      const rm=mk('button','tape-remove','Remove ×');rm.type='button';rm.addEventListener('click',()=>dropSlug(it.slug));
      top.append(crown,rm);col.appendChild(top);
      if(it.img){const im=mk('img');im.src=it.img;im.alt=it.title;col.appendChild(im);}
      if(it.brand)col.appendChild(mk('div','card-brand',it.brand));
      const h=mk('a','tape-title',it.title);h.href='/p/'+it.slug+'/';col.appendChild(h);

      [
        ['Lowest Price',fmtUsd(it.usd),multi&&isChp&&(maxUsd-it.usd)>=1?'Save '+fmtUsd(maxUsd-it.usd):''],
        ['Biggest Deal',it.saving>=5?'Up to '+it.saving+'% off':'Regular price',multi&&it.saving>=5&&it.saving===maxSav&&minSav<maxSav?'Best Deal':''],
        ['Best Used For',USE_MAP[it.cat]||'All-Around Boxing',''],
        ['Shell Material',MAT_LABEL[it.material]||'Check shop specs',multi&&it.matRank===3&&it.matRank===maxMat&&minMat<maxMat?'Best Material':''],
        ['Wrist Closure',it.closure==='lace-up'?'Lace-Up (Max wrist lock)':'Velcro (Fast solo strap)',''],
        ['Shops in Stock',shopsTxt(it.stores),multi&&it.stores>=2&&it.stores===maxSt&&minSt<maxSt?'Most Stock':''],
        ['Sizes Available',it.sizes||'See page','']
      ].forEach(([k,v,wTag])=>{
        const r=mk('div','tape-row'+(wTag?' is-win':'')),vb=mk('div','tape-val');
        vb.appendChild(mk('strong','',v));if(wTag)vb.appendChild(mk('span','tape-win-pill',wTag));
        r.append(mk('span','tape-key',k),vb);col.appendChild(r);
      });

      const foot=mk('div','tape-foot');
      if(it.instock&&it.beststore&&/^https?:\/\//i.test(it.besturl)){
        const dA=mk('a','tape-cta '+(isWin?'primary':'outline'),'Best deal at '+it.beststore+' →');
        dA.href=it.besturl;dA.target='_blank';dA.rel='sponsored nofollow noopener';foot.appendChild(dA);
      }else{
        const fA=mk('a','tape-cta outline','Check stores →');fA.href='/p/'+it.slug+'/';foot.appendChild(fA);
      }
      const sA=mk('a','tape-sublink',it.stores>=2?'All '+it.stores+' store prices →':'Full glove breakdown →');
      sA.href='/p/'+it.slug+'/';foot.appendChild(sA);col.appendChild(foot);tGrid.appendChild(col);
    });
  }

  const KEYS=['slug','title','brand','cat','usd','saving','stores','beststore','besturl','instock','closure','material','sizes','img'];
  $$('[data-compare-btn]').forEach((b)=>b.addEventListener('click',(e)=>{
    e.preventDefault();e.stopPropagation();
    const slug=gd(b,'compare-slug'),list=getTape();
    if(list.some((x)=>x.slug===slug))setTape(list.filter((x)=>x.slug!==slug));
    else{
      if(list.length>=3)list.shift();
      const o={};KEYS.forEach((k)=>{o[k]=gd(b,'compare-'+k);});
      list.push(normItem(o));setTape(list);
    }
    syncTape();
  }));
  oBtn?.addEventListener('click',()=>{if(!oBtn.disabled){renderTapeModal();tBack?.classList.add('open');}});
  $('#btn-clear-tape')?.addEventListener('click',()=>{setTape([]);syncTape();});
  $('#btn-close-tape')?.addEventListener('click',()=>tBack?.classList.remove('open'));
  tBack?.addEventListener('click',(e)=>{if(e.target===tBack)tBack.classList.remove('open');});

  let idxP=null;
  const loadIdx=()=>{if(!idxP)idxP=fetch('/search-index.json').then((r)=>r.ok?r.json():[]).catch(()=>[]);return idxP;};
  $$('[data-global-search]').forEach((w)=>{
    const inp=$('input',w),dd=$('[data-search-dropdown]',w);
    if(!inp||!dd)return;
    const run=async()=>{
      const q=inp.value.trim().toLowerCase();
      if(q.length<2){dd.classList.remove('open');dd.textContent='';return;}
      const toks=q.split(/\s+/).filter(Boolean),hits=(await loadIdx()).filter((it)=>toks.every((t)=>(it.s||'').includes(t))).slice(0,8);
      dd.textContent='';
      if(!hits.length)dd.appendChild(mk('div','search-item','No matching gloves found.'));
      else hits.forEach((m)=>{
        const a=mk('a','search-item');a.href=m.u;
        if(m.i){const im=mk('img');im.src=m.i;im.alt='';im.loading='lazy';a.appendChild(im);}
        const meta=mk('div','search-item-meta');
        meta.append(mk('div','search-item-title',m.t),mk('div','search-item-sub',m.p!=null?'From '+fmtUsd(m.p)+' · '+(m.c>0?shopsTxt(m.c):'View'):(m.k||'Collection')));
        a.appendChild(meta);dd.appendChild(a);
      });
      dd.classList.add('open');
    };
    inp.addEventListener('focus',()=>{loadIdx();if(inp.value.trim().length>=2)run();});
    inp.addEventListener('input',run);
    document.addEventListener('click',(e)=>{if(!w.contains(e.target))dd.classList.remove('open');});
  });

  const heroForm=$('[data-hero-search-form]');
  if(heroForm){
    heroForm.addEventListener('submit',async(e)=>{
      e.preventDefault();
      const q=($('input[name="q"]',heroForm)?.value||'').trim(),rSel=$('[data-global-region]',heroForm);
      const r=rSel&&REGS.includes(rSel.value)?rSel.value:getReg();
      setReg(r);syncRegSelects(r);
      if(!q){window.location.href='/deals/'+(r?'?region='+encodeURIComponent(r):'');return;}
      const toks=q.toLowerCase().split(/\s+/).filter(Boolean),hits=(await loadIdx()).filter((it)=>toks.every((t)=>(it.s||'').includes(t)));
      if(hits.length===1){window.location.href=hits[0].u;return;}
      const bSlug=q.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),bHit=hits.find((h)=>h.k==='Brand'&&h.u==='/brands/'+bSlug+'/');
      if(bHit){window.location.href=bHit.u+(r?'?region='+encodeURIComponent(r):'');return;}
      const pHit=hits.find((h)=>h.g),sp=new URLSearchParams({q});
      if(r)sp.set('region',r);
      window.location.href=(pHit?'/'+pHit.g+'/':'/deals/')+'?'+sp.toString();
    });
  }

  const startRg=getReg();
  syncRegSelects(startRg);
  if(startRg&&homeGrid)syncHomeRegion(startRg);
  syncTape();syncPrices();
})();
