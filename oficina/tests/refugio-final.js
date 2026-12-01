// v714: refugio con el estado de las 23:44 del 30/11 (recortado a los campos que lee lectura()):
// comedor y despacho fuera de horario, tema cerrado e informe interno sin sala, etiqueta de Marta y title completo.
const fs=require("fs"), path=require("path"), assert=require("assert");
const src=fs.readFileSync(path.join(__dirname,"..","public","refugio-vivo.js"),"utf8");
const ini=src.indexOf("const PESO="), fin=src.indexOf("/* ---------- geometría");
const estDe=h=>h.dueno&&h.dueno.etiqueta||"";
const window={__temas:[]};
const mod=new Function("window","estDe","EQUIPO",src.slice(ini,fin)+"\nreturn {lectura,genteDeHilos,fueraDeSalas:typeof fueraDeSalas==='function'?fueraDeSalas:null};")(window,estDe,["Claude","Cursor","Charla","Gus"]);
const J={t:Date.parse("2026-11-30T23:44:00+01:00"),horarioLaboral:{fuera:true,abreTxt:"mañana 8:30",n:10},deTi:[],monis:[{ia:"Claude",estado:"libre"},{ia:"Cursor",estado:"libre"}],
  hilos:[
    {ts:"h0",titulo:"Cierre de coordinación 30/11",proyecto:"Canal e IAs",estado:"pausa",dueno:{tipo:"humano"}},
    {ts:"h6",titulo:"Marta · BDXN-417",estado:"espera_ia",dueno:{etiqueta:"Fuera de «Te toca»"},cajaPor:"⚠ comprobación sin llegar: falta Cursor",motivo:"el auditor lo sacó de «Te toca»: b) encargo abierto a Claude"},
    {ts:"h11",titulo:"Mejoras del Edificio · feedback del equipo",estado:"cerrado",caja:"cerrado"}]};
const temas=[{ts:"h0",titulo:"Cierre de coordinación 30/11",proyecto:"Canal e IAs",estado:"pausa",vivos:1,hilos:["h0"]},
  {ts:"h6",titulo:"Marta · BDXN-417",proyecto:"Proyecto Z",estado:"espera_ia",vivos:1,hilos:["h6"]},
  {ts:"h11",titulo:"Mejoras del Edificio · feedback del equipo",proyecto:"Edificio",estado:"cerrado",vivos:0,hilos:["h11"]}];
window.__temas=temas;
let ok=0, mal=0; const t=(n,f)=>{ try{ f(); ok++; console.log("ok  ",n); }catch(e){ mal++; console.log("MAL ",n,"-",e.message); } };
const salas=[{id:"comedor",kind:"comedor"},{id:"despacho",kind:"despacho"},{id:"t:h6",kind:"tema",abrir:"h6"}];
const L=mod.lectura(J,salas);
t("comedor fuera de horario dice cuándo empieza",()=>{ assert.match(L.comedor.chip,/Empieza mañana 8:30/); assert.doesNotMatch(L.comedor.chip,/libres?/); });
t("despacho no dice «al día» con 10 aparcadas",()=>{ assert.notStrictEqual(L.despacho.chip,"al día"); assert.match(L.despacho.chip,/10/); });
t("cerrado e informe interno no tienen sala",()=>{ assert.ok(mod.fueraDeSalas,"falta fueraDeSalas"); assert.ok(mod.fueraDeSalas(temas[2])); assert.ok(mod.fueraDeSalas(temas[0])); assert.ok(!mod.fueraDeSalas(temas[1])); });
t("Marta: espera a Claude y falta Cursor, no «Nadie trabajando»",()=>{ assert.match(L["t:h6"].chip,/Claude/); assert.match(L["t:h6"].chip,/Cursor/); });
t("botón de sala con title completo",()=>{ assert.match(src,/class="rv-sala"[^>]*title="\$\{attr\(s\.titulo\)\}"/); });
t("olvidado o aparcado sin vivos sigue en el edificio (solo sale lo cerrado)",()=>{ assert.ok(mod.fueraDeSalas,"falta fueraDeSalas"); assert.ok(!mod.fueraDeSalas({titulo:"Persona B · pide llamarte",estado:"olvidado",vivos:0})); });
t("título de sala en 2 líneas, sin «…» a una línea",()=>{ const c=(/.rv-nom{[^}]*}/.exec(src)||[""])[0]; assert.match(c,/line-clamp:2/); assert.doesNotMatch(c,/nowrap/); });
t("las plantas se compactan: el corte no dibuja la sala que sale",()=>{ const h=fs.readFileSync(path.join(__dirname,"..","public","index.html"),"utf8"); assert.ok(h.includes("refugioVivo.fueraDeSalas(t)"),"el corte no filtra"); assert.match(src,/fueraDeSalas,/); });
t("Gus: el nombre del personaje no queda bajo la franja del título de la sala (2 líneas, a cualquier zoom)",()=>{ const f=(/const franjaTitulo=([^;]+);/.exec(src)||[])[1]; assert.ok(f,"falta franjaTitulo"); const fr=new Function("clampN","ROT_MIN","ROT_MAX","return "+f)((v,a,b)=>Math.max(a,Math.min(b,v)),.7,1.8); for(const z of [.6,1,1.4,2.5]){ const e=Math.max(.7,Math.min(1.8,z)), tit=(5+2*18)*e/z; assert.ok(fr(z)>=tit,`franja ${fr(z)} < título ${tit} a z ${z}`); } assert.ok(src.includes("y=Math.max(y,s.y+franjaTitulo(cam.z)+6*e)"),"etiqueta no baja el nombre bajo la franja"); });
console.log(`refugio-final: ${ok}/${mal}`); process.exitCode=mal?1:0;
