// Test na żywo: dopisuje linie prawdziwego logu do pliku tak jak robi to gra, robi zrzuty
const fs = require('fs'), path = require('path'); const out = process.env.OH_OUT;
module.exports = ({ main, hud, tags, H, setLock, mouse, S }) => { const wait = ms => new Promise(r => setTimeout(r, ms));
  const shot = async (w, n) => fs.writeFileSync(path.join(out, n + '.png'), (await w.webContents.capturePage()).toPNG());
  for (const [n, w] of [['main', main], ['hud', hud], ['tags', tags]]) w.webContents.on('console-message', e => console.log('[' + n + ']', e.message));
  (async () => { await wait(1500);
    const src = fs.readFileSync(process.env.OH_SRC, 'utf8').split('\n'), T0 = Date.UTC(...process.env.OH_FROM.split(',').map(Number)); const L = [];
    for (const l of src) { const m = l.match(/^\[ (\d+)\.(\d+)\.(\d+) (\d+):(\d+):(\d+) \](.*)/); if (m) { const t = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - T0; if (t >= 0 && t < 45000) L.push([t, m[7]]); } }
    const p2 = n => String(n).padStart(2, '0'), f = process.env.OH_LIVE, s0 = Date.now(); let i = 0; const lat = [];
    while (Date.now() - s0 < 42000) { while (i < L.length && L[i][0] <= Date.now() - s0) { const d = new Date(); fs.appendFileSync(f, `[ ${d.getUTCFullYear()}.${p2(d.getUTCMonth() + 1)}.${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} ]${L[i][1]}\n`); i++; } await wait(50); }
    console.log('dopisano', i, 'linii'); await shot(main, 'live'); await shot(hud, 'hud'); await shot(tags, 'tags');
    const {screen}=require('electron'); const real=screen.getCursorScreenPoint, at=(x,y)=>{screen.getCursorScreenPoint=()=>({x,y});};
    const log=[]; const oh=hud.setIgnoreMouseEvents.bind(hud), ot=tags.setIgnoreMouseEvents.bind(tags); const st={}; hud.setIgnoreMouseEvents=v=>{st.hud=v;oh(v)}; tags.setIgnoreMouseEvents=v=>{st.tags=v;ot(v)};
    const js=(w,c)=>w.webContents.executeJavaScript(c), click=(w)=>js(w,"document.getElementById('lock').click()"), hb=hud.getBounds();
    const lr=await js(hud,"(r=>[r.x+12,r.y+12])(document.getElementById('lock').getBoundingClientRect())");
    at(hb.x+lr[0],hb.y+lr[1]); await wait(150); console.log('HUD nad kłódką, przepuszcza:',st.hud); at(hb.x+60,hb.y+100); await wait(150); console.log('HUD obok, przepuszcza:',st.hud);
    await click(hud); await wait(300); console.log('HUD odblokowany, przepuszcza:',st.hud); await shot(hud,'hud-open');
    await js(hud,"api.call('hudDrag',true,false)"); at(hb.x+260,hb.y-100); await wait(150); await js(hud,"api.call('hudDrag',false)"); const nb=hud.getBounds(); console.log('przesunięcie',nb.x-hb.x,nb.y-hb.y,nb.width===hb.width);
    await click(hud); await wait(200); await js(hud,"api.call('hudDrag',true,false)"); at(10,10); await wait(150); console.log('po zablokowaniu stoi:',hud.getBounds().x===nb.x, 'przepuszcza:',st.hud);
    await click(tags); await js(tags,"document.getElementById('flock').click()"); await wait(400); await shot(tags,'tags-open');
    at(900,900); await wait(120); console.log('puste miejsce przepuszcza:',st.tags!==false); const rg=await js(tags,"(r=>[r.x+20,r.y+20])(document.querySelector('.ring.a').getBoundingClientRect())"); at(...rg.map(Math.round)); await wait(120); console.log('nad pierścieniem przepuszcza:',st.tags);
    const pull=(q,x0,y0,x1,y1)=>js(tags,`(async()=>{const h=document.querySelector('${q}');const ev=(k,x,y)=>h.dispatchEvent(new PointerEvent(k,{clientX:x,clientY:y,bubbles:true}));ev('pointerdown',${x0},${y0});ev('pointermove',${x1},${y1});ev('pointerup',${x1},${y1});await new Promise(r=>setTimeout(r,350));return JSON.stringify([A(),F(),slots])})()`);
    console.log('ring1 +48,+30:',await pull('.ring.a',0,0,48,30)); console.log('ring2 -8:',await pull('.ring.a[data-i="1"]',0,0,-8,3)); console.log('lista:',await pull('#fh',0,0,-900,300));
    console.log('nad kółkami:',await js(tags,"JSON.stringify([...els].map(([n,e])=>{const r=e.getBoundingClientRect(),p=at(slots.indexOf(n));return [n,Math.round(r.x+r.width/2-p.x),Math.round(p.y-rad()-r.bottom)]}))"));
    tags.webContents.send('push:pinat',await js(tags,"({name:slots[0],...at(3)})")); await wait(300); console.log('F11 na slot 4:',await js(tags,'JSON.stringify(slots)'));
    await click(tags); await js(tags,"document.getElementById('flock').click()"); await wait(300); await shot(tags,'tags-locked'); console.log('anchor zapisany:',JSON.stringify(S.anchor));
    const seen=()=>[hud.isVisible(),tags.isVisible()].join(); await click(hud); await wait(200); await shot(hud,'hud-open'); await js(hud,"document.getElementById('x').click()"); await wait(300); console.log('x na HUD (false,true):',seen()); await shot(main,'hdr');
    const w=n=>js(main,`document.querySelector('[data-w=${n}]').click()`); await w('tags'); await wait(500); console.log('moje cele ukryte, zostaje rząd atakujących:',await js(tags,"[...document.querySelectorAll('.tag')].length+' '+[...document.querySelectorAll('.r')].length"),seen()); await w('tagsIncoming'); await wait(300); console.log('oba (false,false):',seen());
    await w('hud'); await wait(200); await js(main,"document.getElementById('bShow').click()"); await wait(200); console.log('hide all (false,false):',seen()); await w('tags'); await wait(300); console.log('tylko cele (false,true):',seen()); await w('hud'); await wait(200); console.log('oba (true,true):',seen());
    await js(main,"document.querySelector('[data-v=fleet]').click()"); await wait(400); await shot(main,'fleet'); await js(main,"document.querySelector('[data-v=set]').click()"); await wait(300); await shot(main,'set'); process.exit(0); })().catch(e => { console.log('BŁĄD', e); process.exit(1); }); };
