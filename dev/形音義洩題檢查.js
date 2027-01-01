// 形音義講義的洩題檢查：每一題畫出來之後、作答之前，畫面上看得到的字不能有答案。
// 看詞選字的提示只能是注音（2027-01-01 回饋，見 CLAUDE.md）。新的一課做完跑一次。
// 用法：node dev/形音義洩題檢查.js [放教材的資料夾]   （預設是 lessons/國語文，會檢查裡面所有「形音義_*.html」）
const {chromium}=require('playwright');
const fs=require('fs'), path=require('path');
const base=path.resolve(process.argv[2]||path.join(__dirname,'..','lessons','國語文'));
const files=fs.readdirSync(base).filter(f=>/^形音義_.*\.html$/.test(f)).map(f=>f.replace(/\.html$/,'')).sort();
let bad=0;
(async()=>{
  const b=await chromium.launch();
  for(const f of files){
    const pg=await b.newPage({viewport:{width:820,height:1000}});
    const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
    await pg.goto('file://'+base+'/'+f+'.html');
    const r=await pg.evaluate(()=>{
      const $=s=>document.querySelector(s);
      const oldEngine = !('zt' in ITEMS[0]);
      const card=$('#pQuiz .card');
      showPanel('pQuiz');
      // 作答前看得到的字（不含選項按鈕）
      // 固定的介面文字（題目問句、手寫格的按鈕）不算：裡面的「個」「了」剛好是某些字的通用寫法
      const seen=()=>{ const hide=[...card.querySelectorAll('#qOpts, .hwrow, #hwTip, #btnNext')]; const ds=hide.map(e=>e.style.display); hide.forEach(e=>e.style.display='none');
        const t=card.innerText.replace('要填哪一個字',''); hide.forEach((e,i)=>e.style.display=ds[i]); return t; };
      const run=(q)=>{ quiz={list:[q],i:0,score:0,wrong:[],answered:false,hintUsed:false}; renderQ(); return seen(); };
      const out={c:0,z:0,s:0,p:0,m:0,leaks:[],clueBad:[],modes:[]};
      const modes = oldEngine ? ['mc','tp'] : ['mc','hw','tp'];
      const canCf = typeof canC==='function' ? canC : (it=> oldEngine ? true : (it.f && it.w.some(w=>!w.nc)));
      const canZf = typeof canZ==='function' ? canZ : (()=>true);
      for(const mode of modes){
        cfg.mode=mode; out.modes.push(mode);
        for(const it of ITEMS){ if(!canCf(it)) continue;
          const ans=[it.c,...(it.alt||[])];
          const ws = oldEngine ? [null] : it.w.filter(w=>!w.nc);
          for(const w of ws){
            const t=run(oldEngine?{kind:'c',item:it}:{kind:'c',item:it,word:w}); out.c++;
            if(ans.some(ch=>t.includes(ch))) out.leaks.push(`c/${mode} ${it.c} ${w?w.t:''}`);
            if(mode==='hw' && getComputedStyle($('#hwAns')).display!=='none') out.leaks.push(`手寫格答案沒藏好 ${it.c}`);
            const clue=$('#qClue').innerText.replace(/\s/g,'');
            if(clue!=='注音：'+it.z) out.clueBad.push(`${it.c}:${clue}`);
            if(!it.z) out.clueBad.push('沒有注音 '+it.c);
          }
        }
      }
      cfg.mode='mc';
      // 選注音：看得到的字不能有這個讀音
      for(const it of ITEMS){ if(!canZf(it)) continue;
        const ws = it.w.filter(w=>!w.nz);
        for(const w of ws){
          let t;
          if(oldEngine){ // 舊版隨機挑詞：同一個字多畫幾次，把每個詞都碰到
            for(let k=0;k<12;k++){ t=run({kind:'z',item:it}); out.z++; if(t.includes(it.z)) out.leaks.push(`z ${it.c} ${it.z}`); }
            break;
          }
          t=run({kind:'z',item:it,word:w}); out.z++;
          if(t.includes(it.z)) out.leaks.push(`z ${it.c} ${w.t}`);
        }
      }
      if(oldEngine){
        for(const it of ITEMS) for(const w of it.w){
          const t=run({kind:'m',item:it,word:w}); out.m++;
          if(t.includes(w.t)) out.leaks.push(`m詞 ${w.t}`);
          if([it.c,...(it.alt||[])].some(ch=>$('#qStem').innerText.includes(ch))) out.leaks.push(`m字 ${w.t}`);
        }
      }else{
        for(const s of SENSES){ const t=run({kind:'s',sense:s}); out.s++; if(t.includes(s.m)) out.leaks.push(`s ${s.t}`); }
        for(const d of IDIOMS){ const t=run({kind:'p',idiom:d}); out.p++; if(t.includes(d.m)) out.leaks.push(`p ${d.t}`); }
      }
      out.hasHint = !!document.querySelector('#btnHint, #hintTxt, .hintline');
      return out;
    });
    const ok = r.leaks.length===0 && r.clueBad.length===0 && !r.hasHint && errs.length===0;
    if(!ok) bad++;
    console.log(`${ok?'✓':'✗'} ${f}：選字 ${r.c} 題次（${r.modes.join('/')}）、選注音 ${r.z}、一字多義 ${r.s}、成語 ${r.p}、看解釋選詞 ${r.m}；洩題 ${r.leaks.length}、提示不是注音 ${r.clueBad.length}、舊提示鈕 ${r.hasHint}、JS 錯誤 ${errs.length}`);
    if(r.leaks.length) console.log('   洩題：',r.leaks.slice(0,12).join('｜'));
    if(r.clueBad.length) console.log('   提示：',r.clueBad.slice(0,8).join('｜'));
    if(errs.length) console.log('   錯誤：',errs.slice(0,3));
    await pg.close();
  }
  await b.close();
  console.log(bad?`有 ${bad} 課沒過`:`${files.length} 課全部通過`);
  process.exit(bad?1:0);
})();
