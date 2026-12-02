// Shared by the Explorer and Trends pages so their controls match: material groups and their streams,
// default shares and sources, polymers, group colours, the Resolve by methods and their "How each works" pop-out.
(function(){
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const GEM="Global E-waste Monitor 2024 (Baldé et al. 2024), p. 11: 31 of the 62 Mt of e-waste generated in 2022 were metals.";
const GER="Gerassimidou et al. 2020, Waste Management & Research 38(9), Table 1";
// Non-plastic content of HS 3915 plastic scrap (Ed, 27 Nov and 2 Dec 2026): per cent of traded weight by polymer code and
// period, as [last year, paper and labels, metal, other non-plastic (glass, dirt, moisture and the rest)]. Fixed and shown
// read-only. Counting material content takes it out of Plastics: paper goes to Paper and card, metal to Metals, and
// other non-plastic sits in no group. Whole shipments count plastic scrap at its full weight.
const NP={pe:[[9999,2,.5,4.5]],ps:[[9999,1,.5,3.5]],pvc:[[9999,.5,1,1.5]],pother:[[2020,4,2.5,8.5],[9999,3,1.5,5.5]]};
const NPWHY={pe:"Assumption, from film bale audits (about 6% loose non-plastic) and stuck-on residue on LDPE film (about 8%), set lower because much PE scrap is clean industrial film (CEC 2024; Schmuck et al. 2026).",
  ps:"Assumption: mostly industrial scrap and foam; no bale audit found.",pvc:"Assumption: mostly industrial scrap such as profiles, pipe and cable; no bale audit found.",
  pother:"Assumption, from mixed rigid bale audits (13 to 18% loose non-plastic) plus stuck-on residue, lower from 2021 as fewer mixed bales were traded (CEC 2024; Schmuck et al. 2026)."};
const NPREF=[["Commission for Environmental Cooperation (CEC) (2024) Milestone study on plastics waste management in the US and Canada. Montreal: CEC.","https://www.cec.org/wp-content/uploads/Plastics_Full-Study.pdf"],
  ["Schmuck, A. et al. (2026) Analysis of trade-offs of post-sorting plastic packaging. Nature 654, 383–390.","https://doi.org/10.1038/s41586-026-10606-4"]];
const NPSRC="Assumption, by polymer and year, from hand-sort audits of plastic bales (Commission for Environmental Cooperation 2024) and stuck-on residue (Schmuck et al. 2026, Nature 654).";
// Shares (0 to 1) of polymer p's scrap in year y: {paper, metal, other, np: all non-plastic}.
const npOf=(p,y)=>{const r=(NP[p]||NP.pother).find(r=>y<=r[0]);return {paper:r[1]/100,metal:r[2]/100,other:r[3]/100,np:(r[1]+r[2]+r[3])/100}};
const MCFG={
  plastic:{n:"Plastics",noun:"plastic",word:"plastic waste",core:"Plastic scrap",emb:"Plastic in other materials",embHead:"Other and embedded plastics",only:"Plastic scrap only",
    embTip:"Plastic carried inside other traded wastes. Each stream's tonnage is multiplied by its plastic share.",
    hs:{
  fibre:{n:"Synthetic fibres",codes:"HS 5505.10",f:100,shape:true,src:"Assumption: synthetic fibre is plastic."},
  clothing:{n:"Used clothing (plastic fraction)",codes:"HS 6309",f:65,shape:true,src:"Source: Textile Exchange, Materials Market Report 2023, p10 (synthetic share of global fibre production, 2022)."},
  rags:{n:"Rags, twine and rope (plastic fraction)",codes:"HS 6310",f:65,shape:true,src:"Assumption, using Textile Exchange, Materials Market Report 2023, p10 (synthetic share of global fibre production, 2022)."},
  weee:{n:"Electronic waste (plastic fraction)",codes:"HS 8549.31, 8549.39",f:24.7,shape:true,src:"Source: OECD Global Plastics Outlook 2022 (e-waste plastics, 2022) ÷ Global E-waste Monitor 2024, Table A2.2 (e-waste, 2022)."},
  weeeo:{n:"Electrical waste (plastic fraction)",codes:"HS 8549.91, 8549.99",f:24.7,shape:false,src:"Assumption, using OECD Global Plastics Outlook 2022 (e-waste plastics, 2022) ÷ Global E-waste Monitor 2024, Table A2.2 (e-waste, 2022)."},
  rdf:{n:"Refuse-derived fuel (plastic fraction)",codes:"HS 3825.10",f:33.25,shape:true,src:"Source: Gerassimidou et al. 2020, Waste Management & Research 38(9), Table 1 (30% plastic, 5% textiles × 65% synthetic)."},
  tyres:{n:"Used tyres",codes:"HS 4012.20",f:100,core:true,shape:false,src:"Assumption: the whole tyre (natural and synthetic rubber, fillers, additives and cords) is counted in the plastics family."},
  rubber:{n:"Rubber waste and scrap",codes:"HS 4004",f:100,core:true,shape:false,src:"Assumption: all rubber, natural and synthetic, is counted in the plastics family."},
  hardrubber:{n:"Hard rubber",codes:"HS 4017",f:100,core:true,shape:false,src:"Assumption: all rubber is counted in the plastics family, and the whole code is treated as waste."},
  paper:{n:"Paper and card (plastic contamination)",codes:"HS 4707",f:2,shape:false,src:"Assumption, for illustration."}},
    col:{scrap:"#0f7f86",fibre:"#b07aa1",clothing:"#e15759",rags:"#ff9da7",weee:"#4e79a7",weeeo:"#a0cbe8",rdf:"#9c755f",tyres:"#3d3d3d",rubber:"#8a8a8a",hardrubber:"#5f5f5f",paper:"#edc948"},
    grp:[["Textiles",["clothing","rags","fibre"]],["E-waste",["weee","weeeo"]],["Refuse-derived fuel",["rdf"]],["Rubber and tyres",["tyres","rubber","hardrubber"]],["Paper and card",["paper"]]],
    dlk:{}},
  paper:{n:"Paper and card",noun:"paper",word:"recovered paper",core:"Recovered paper",emb:"Paper in other materials",embHead:"Other and embedded paper",only:"Paper and card only",
    embTip:"Paper carried inside other traded wastes. Each stream's tonnage is multiplied by its paper share.",
    hs:{pkraft:{n:"Kraft and corrugated",codes:"HS 4707.10",f:100,core:true},pbleach:{n:"Bleached paper and board",codes:"HS 4707.20",f:100,core:true},
      pmech:{n:"Newspapers and magazines",codes:"HS 4707.30",f:100,core:true},pmixed:{n:"Mixed and unsorted",codes:"HS 4707.90",f:100,core:true},
      rdf:{n:"Refuse-derived fuel (paper fraction)",codes:"HS 3825.10",f:50,src:"Source: "+GER+" (50% paper and card)."},
      scrap:{n:"Paper and labels in plastic scrap",codes:"HS 3915",f:null,np:"paper",src:NPSRC}},
    col:{pkraft:"#9c755f",pbleach:"#edc948",pmech:"#76b7b2",pmixed:"#bab0ac",rdf:"#59a14f",scrap:"#0f7f86"},
    grp:[["Grades",["pkraft","pbleach","pmech","pmixed"],1],["Refuse-derived fuel",["rdf"]],["Plastic scrap",["scrap"]]],
    dlk:{plastic_scrap_t:"recovered_paper_t",hidden_plastic_t:"paper_in_other_materials_t",hidden_detail:"by_stream"}},
  metals:{n:"Metals",noun:"metal",word:"metal scrap",core:"Metal scrap",emb:"Metal in other materials",embHead:"Other and embedded metals",only:"Metal scrap only",
    embTip:"Metal carried inside other traded wastes. Each stream's tonnage is multiplied by its metal share.",
    hs:{fe:{n:"Iron and steel",codes:"HS 7204 (not 7204.21)",f:100,core:true},ss:{n:"Stainless steel",codes:"HS 7204.21",f:100,core:true},
      al:{n:"Aluminium",codes:"HS 7602",f:100,core:true},cu:{n:"Copper",codes:"HS 7404",f:100,core:true},pb:{n:"Lead",codes:"HS 7802",f:100,core:true},
      zn:{n:"Zinc",codes:"HS 7902",f:100,core:true},ni:{n:"Nickel",codes:"HS 7503",f:100,core:true},sn:{n:"Tin",codes:"HS 8002",f:100,core:true},
      pm:{n:"Precious metals",codes:"HS 7112.91, 7112.92; HS 7112.99 outside US$1 to 15 per kg",f:100,core:true},om:{n:"Other metals",codes:"HS 81 waste and scrap",f:100,core:true},
      omix:{n:"Minor metals with unwrought metal and articles",codes:"HS 8106, 8111, 8112.31, 8112.41, 8112.92, 8113 (codes include products)",f:100,core:true},
      weee:{n:"Electronic assemblies and boards (metal fraction)",codes:"HS 8549.31, 8549.39",f:50,src:"Source: "+GEM},
      weeeo:{n:"Other electrical scrap (metal fraction)",codes:"HS 8549.91, 8549.99",f:50,src:"Assumption, using "+GEM},
      scrap:{n:"Metal in plastic scrap",codes:"HS 3915",f:null,np:"metal",src:NPSRC}},
    col:{fe:"#4e79a7",ss:"#a0cbe8",al:"#bab0ac",cu:"#e15759",pb:"#5f5f5f",zn:"#76b7b2",ni:"#59a14f",sn:"#8cd17d",pm:"#edc948",om:"#9c755f",omix:"#d7b5a6",weee:"#b07aa1",weeeo:"#ff9da7",scrap:"#0f7f86"},
    grp:[["Ferrous",["fe","ss"],1],["Non-ferrous",["al","cu","pb","zn","ni","sn"],1],["Precious and other",["pm","om","omix"],1],["E-waste",["weee","weeeo"]],["Plastic scrap",["scrap"]]],
    dlk:{plastic_scrap_t:"metal_scrap_t",hidden_plastic_t:"metal_in_other_materials_t",hidden_detail:"by_stream"}},
  textiles:{n:"Textiles",noun:"textiles",word:"used textiles",core:"Used textiles",emb:"Textiles in other materials",embHead:"Other and embedded textiles",only:"Textiles only",
    embTip:"Textiles carried inside other traded wastes. Each stream's tonnage is multiplied by its textile share.",
    hs:{clothing:{n:"Used clothing",codes:"HS 6309",f:100,core:true},rags:{n:"Rags, twine and rope",codes:"HS 6310",f:100,core:true},
      fibre:{n:"Synthetic fibres",codes:"HS 5505.10",f:100,core:true},tartif:{n:"Artificial fibres",codes:"HS 5505.20",f:100,core:true},
      tcotton:{n:"Cotton",codes:"HS 5202",f:100,core:true},twool:{n:"Wool and animal hair",codes:"HS 5103, 5104",f:100,core:true},
      tsilk:{n:"Silk and flax",codes:"HS 5003, 5301.30",f:100,core:true},
      tplant:{n:"Hemp, jute, coir and other plant fibres",codes:"HS 5302.90, 5303.90, 5305 (codes include processed fibre)",f:100,core:true},
      rdf:{n:"Refuse-derived fuel (textile fraction)",codes:"HS 3825.10",f:5,src:"Source: "+GER+" (5% textiles)."}},
    col:{clothing:"#e15759",rags:"#ff9da7",fibre:"#b07aa1",tartif:"#d4a6c8",tcotton:"#4e79a7",twool:"#9c755f",tsilk:"#edc948",tplant:"#8cd17d",rdf:"#59a14f"},
    grp:[["Clothing and rags",["clothing","rags"],1],["Fibres",["fibre","tartif","tcotton","twool","tsilk","tplant"],1],["Refuse-derived fuel",["rdf"]]],
    dlk:{plastic_scrap_t:"used_textiles_t",hidden_plastic_t:"textiles_in_other_materials_t",hidden_detail:"by_stream"}},
  ewaste:{n:"E-waste",noun:"e-waste",word:"e-waste",core:"E-waste",emb:"",embHead:"",only:"",embTip:"",
    hs:{eprec:{n:"Scrap for precious-metal recovery",codes:"HS 8549.21, 8549.29",f:100,core:true},epcb:{n:"Circuit-board scrap",codes:"HS 7112.99 at US$1 to 15 per kg",f:100,core:true},
      weee:{n:"Electronic assemblies and boards",codes:"HS 8549.31, 8549.39",f:100,core:true},weeeo:{n:"Other electrical and electronic scrap",codes:"HS 8549.91, 8549.99",f:100,core:true}},
    col:{eprec:"#edc948",epcb:"#9d7660",weee:"#4e79a7",weeeo:"#a0cbe8"},
    grp:[["Electrical and electronic",["eprec","weee","weeeo"],1],["Circuit boards in precious-metal scrap",["epcb"],1]],
    dlk:{plastic_scrap_t:"ewaste_t",hidden_plastic_t:"other_t",hidden_detail:"by_stream"}},
  batteries:{n:"Batteries",noun:"batteries",word:"waste batteries",core:"Waste batteries",emb:"",embHead:"",only:"",embTip:"",
    hs:{bpba:{n:"Lead-acid batteries",codes:"HS 8549.11",f:100,core:true},bpbo:{n:"Other batteries with lead, cadmium or mercury",codes:"HS 8549.12",f:100,core:true},
      bsort:{n:"Sorted by type, no lead, cadmium or mercury",codes:"HS 8549.13",f:100,core:true},bunsort:{n:"Unsorted, no lead, cadmium or mercury",codes:"HS 8549.14",f:100,core:true},
      both:{n:"Other battery waste",codes:"HS 8549.19",f:100,core:true},ball:{n:"All waste batteries (to 2021)",codes:"HS 8548.10",f:100,core:true}},
    col:{bpba:"#5f5f5f",bpbo:"#e15759",bsort:"#59a14f",bunsort:"#edc948",both:"#bab0ac",ball:"#8a8a8a"},
    grp:[["From 2022",["bpba","bpbo","bsort","bunsort","both"],1],["To 2021",["ball"],1]],
    dlk:{plastic_scrap_t:"batteries_t",hidden_plastic_t:"other_t",hidden_detail:"by_stream"}},
  glass:{n:"Glass",noun:"glass",word:"glass cullet",core:"Glass",emb:"",embHead:"",only:"",embTip:"",
    hs:{gcullet:{n:"Cullet and glass scrap",codes:"HS 7001",f:100,core:true}},
    col:{gcullet:"#76b7b2"},
    grp:[["Glass",["gcullet"],1]],
    dlk:{plastic_scrap_t:"glass_t",hidden_plastic_t:"other_t",hidden_detail:"by_stream"}},
  wood:{n:"Wood",noun:"wood",word:"wood waste",core:"Wood",emb:"Wood in other materials",embHead:"Other and embedded wood",only:"Wood only",
    embTip:"Wood carried inside other traded wastes. Each stream's tonnage is multiplied by its wood share.",
    hs:{wsaw:{n:"Sawdust and wood scrap",codes:"HS 4401.41, 4401.49 (4401.40 in HS 2017; 4401.30 before 2012)",f:100,core:true},
      wpellet:{n:"Wood pellets",codes:"HS 4401.31",f:100,core:true},
      wagglo:{n:"Briquettes, logs and other agglomerated wood",codes:"HS 4401.32, 4401.39 (4401.39 also loose sawdust and scrap in HS 2012)",f:100,core:true},
      wcork:{n:"Cork",codes:"HS 4501.90",f:100,core:true},
      rdf:{n:"Refuse-derived fuel (wood fraction)",codes:"HS 3825.10",f:5,src:"Source: "+GER+" (5% wood)."}},
    col:{wsaw:"#9c755f",wpellet:"#b6992d",wagglo:"#d4a6c8",wcork:"#f1ce63",rdf:"#59a14f"},
    grp:[["Wood and cork",["wsaw","wpellet","wagglo","wcork"],1],["Refuse-derived fuel",["rdf"]]],
    dlk:{plastic_scrap_t:"wood_t",hidden_plastic_t:"wood_in_other_materials_t",hidden_detail:"by_stream"}},
  slag:{n:"Slag and ash",noun:"slag and ash",word:"slag and ash",core:"Slag and ash",emb:"",embHead:"",only:"",embTip:"",
    hs:{sgran:{n:"Granulated slag",codes:"HS 2618",f:100,core:true},sslag:{n:"Slag, dross and scale from iron and steel",codes:"HS 2619",f:100,core:true},
      sash:{n:"Metal-bearing ash and residues",codes:"HS 2620, 7112.30",f:100,core:true},sinc:{n:"Ash from municipal waste incineration",codes:"HS 2621.10",f:100,core:true},
      sother:{n:"Other slag and ash",codes:"HS 2621.90",f:100,core:true},smac:{n:"Slag macadam",codes:"HS 2517.20",f:100,core:true},
      smica:{n:"Mica",codes:"HS 2525.30",f:100,core:true}},
    col:{sgran:"#4e79a7",sslag:"#a0cbe8",sash:"#e15759",sinc:"#f28e2b",sother:"#bab0ac",smac:"#79706e",smica:"#d7b5a6"},
    grp:[["Iron and steel",["sgran","sslag","smac"],1],["Metal-bearing",["sash"],1],["Incineration and other",["sinc","sother","smica"],1]],
    dlk:{plastic_scrap_t:"slag_and_ash_t",hidden_plastic_t:"other_t",hidden_detail:"by_stream"}},
  hazardous:{n:"Hazardous",noun:"hazardous waste",word:"hazardous waste",core:"Hazardous",emb:"",embHead:"",only:"",embTip:"",
    hs:{zoil:{n:"Waste oils",codes:"HS 2710.91, 2710.99",f:100,core:true},zsludge:{n:"Sewage sludge",codes:"HS 3825.20",f:100,core:true},
      zclin:{n:"Clinical waste",codes:"HS 3825.30",f:100,core:true},zsolv:{n:"Solvents",codes:"HS 3825.41, 3825.49",f:100,core:true},
      zfluid:{n:"Pickling liquors, hydraulic, brake and anti-freeze fluids",codes:"HS 3825.50",f:100,core:true},
      zchem:{n:"Chemical industry wastes",codes:"HS 3825.61, 3825.69",f:100,core:true},zpharm:{n:"Pharmaceuticals",codes:"HS 3006.92",f:100,core:true},
      zrad:{n:"Radioactive",codes:"HS 2844.44 (from 2022), 2844.50",f:100,core:true}},
    col:{zoil:"#3d3d3d",zsludge:"#9c755f",zclin:"#e15759",zsolv:"#4e79a7",zfluid:"#76b7b2",zchem:"#b07aa1",zpharm:"#ff9da7",zrad:"#edc948"},
    grp:[["Oils and chemicals",["zoil","zsolv","zfluid","zchem"],1],["Sludge, clinical and pharmaceutical",["zsludge","zclin","zpharm"],1],["Radioactive",["zrad"],1]],
    dlk:{plastic_scrap_t:"hazardous_t",hidden_plastic_t:"other_t",hidden_detail:"by_stream"}},
  organic:{n:"Animal and organic",noun:"animal and organic",word:"animal and organic waste",core:"Animal and organic",emb:"",embHead:"",only:"",embTip:"",
    hs:{ohair:{n:"Human hair",codes:"HS 0501, 80% counted (assumption)",f:100,core:true},ofeath:{n:"Feathers and down",codes:"HS 0505.90, 80% counted (assumption)",f:100,core:true},
      obone:{n:"Bones and horn",codes:"HS 0506.90, 80% counted (assumption)",f:100,core:true},oanim:{n:"Other animal products",codes:"HS 0511.99, 80% counted (assumption)",f:100,core:true},
      odegras:{n:"Degras and fat residues",codes:"HS 1522",f:100,core:true},oleather:{n:"Leather",codes:"HS 4115.20",f:100,core:true}},
    col:{ohair:"#9c755f",ofeath:"#bab0ac",obone:"#f1ce63",oanim:"#e15759",odegras:"#b6992d",oleather:"#8c564b"},
    grp:[["Animal",["ohair","ofeath","obone","oanim"],1],["Fats and leather",["odegras","oleather"],1]],
    dlk:{plastic_scrap_t:"animal_and_organic_t",hidden_plastic_t:"other_t",hidden_detail:"by_stream"}},
  ships:{n:"Ships for breaking",noun:"ships",word:"ships for breaking",core:"Ships for breaking",emb:"",embHead:"",only:"",embTip:"",
    hs:{vship:{n:"Vessels for breaking up",codes:"HS 8908",f:100,core:true}},
    col:{vship:"#4e79a7"},
    grp:[["Ships",["vship"],1]],
    dlk:{plastic_scrap_t:"ships_t",hidden_plastic_t:"other_t",hidden_detail:"by_stream"}},
  rdf:{n:"Refuse-derived fuel",noun:"refuse-derived fuel",word:"refuse-derived fuel",core:"Refuse-derived fuel",emb:"",embHead:"",only:"",embTip:"",
    hs:{rdf:{n:"Refuse-derived fuel",codes:"HS 3825.10",f:100,core:true}},
    col:{rdf:"#a0522d"},
    grp:[["Refuse-derived fuel",["rdf"],1]],
    dlk:{plastic_scrap_t:"refuse_derived_fuel_t",hidden_plastic_t:"other_t",hidden_detail:"by_stream"}}};
// HS 3915 by polymer: the four six-digit codes under plastic scrap.
const POLY={pe:{n:"Ethylene polymers (PE)",s:"PE",codes:"HS 3915.10",col:"#0f7f86"},ps:{n:"Styrene polymers (PS)",s:"PS",codes:"HS 3915.20",col:"#86bcb6"},
  pvc:{n:"Vinyl chloride polymers (PVC)",s:"PVC",codes:"HS 3915.30",col:"#b6992d"},pother:{n:"Other plastics (incl. PET and PP)",s:"other plastics",codes:"HS 3915.90",col:"#59a14f"}},PKEYS=Object.keys(POLY);
const GORD=["plastic","paper","metals","textiles","ewaste","batteries","glass","wood","slag","hazardous","organic","ships","rdf"];
const GCOL={plastic:"#0f7f86",paper:"#c9a227",metals:"#4e79a7",textiles:"#b07aa1",ewaste:"#e15759",batteries:"#8a6d3b",glass:"#76b7b2",wood:"#9c755f",slag:"#79706e",hazardous:"#6b4fb3",organic:"#59a14f",ships:"#3d5a73",rdf:"#a0522d"};
// Each stream's home group is the group whose shipments it is.
const HOME={scrap:"plastic",paper:"paper"};
for(const g of GORD)for(const k in MCFG[g].hs)if(MCFG[g].hs[k].core)HOME[k]=g;
// A group's claim on its own material inside another group's stream. Plastic in paper is one claim for every grade.
const claimKey=(k,c)=>c==="plastic"&&HOME[k]==="paper"?"paper-plastic":k+"-"+c;
const RMETH={rel:"reliability-weighted mean",mean:"mean of export and import reports",imp:"importer report preferred",exp:"exporter report preferred",high:"high case: mean plus persistent one-way gaps",max:"larger report (ceiling)"};
// The parts of stream k, each with its share f and the groups that can count it; sh(group, stream) gives a group's share (0 to 1).
function atoms(k,sh){const h=HOME[k]||null,P=sh("plastic",k),T=sh("textiles",k),W=sh("wood",k);let Q=sh("paper",k),M=sh("metals",k);
  if(h==="paper")Q=Math.max(0,1-P);if(h==="metals")M=Math.max(0,1-P);
  const o=h==="textiles"?Math.min(P,1):k==="rdf"?Math.min(.65*T,P,T):0;
  const A=[{n:"synthetic textile",f:o,p:1,g:["plastic","textiles"]},{n:"plastic",f:P-o,p:1,g:["plastic"]},{n:h==="textiles"?"natural and other textile":"other textile",f:T-o,p:0,g:["textiles"]},{n:"paper",f:Q,p:0,g:["paper"]},{n:"metal",f:M,p:0,g:["metals"]},{n:"wood",f:W,p:0,g:["wood"]}].filter(a=>a.f>1e-9);
  const s=A.reduce((s,a)=>s+a.f,0);if(s>1)A.forEach(a=>a.f/=s);A.push({n:"other",f:Math.max(0,1-s),p:0,g:[]});
  if(h)A.forEach(a=>{if(!a.g.includes(h))a.g=a.g.concat(h)});
  return A.filter(a=>a.f>1e-9)}
// The parts of polymer p's scrap in year y, in the same form as atoms(): plastic, then paper, metal and other non-plastic.
const scrapAtoms=(p,y)=>{const o=npOf(p,y);return atoms("scrap",g=>g==="plastic"?1-o.np:g==="paper"?o.paper:g==="metals"?o.metal:0)};
// The range of a non-plastic part's share across polymers and years, for its pop-out.
const npRange=n=>{const i=n==="paper"?1:2,v=Object.values(NP).flat().map(r=>r[i]),a=Math.min(...v),b=Math.max(...v);return a===b?a+"%":a+" to "+b+"%"};
// How each Resolve by method works: a pop-out with the same worked example for every method, and its sources.
// Each method names who used it ("Method used by") apart from sources it only borrows an idea from ("Idea drawn from").
function resolveHelp(pop,btn,sel){const SRCS=[["Gaulier, G. and Zignago, S. (2010) BACI: international trade database at the product-level. The 1994–2007 version. CEPII Working Paper 2010-23.","https://www.cepii.fr/PDF_PUB/wp/2010/wp2010-23.pdf"],
  ["Bustos, S. et al. (2025) Tackling discrepancies in trade data: the Harvard Growth Lab international trade datasets. Growth Lab Working Paper 251. Harvard Kennedy School.","https://growthlab.hks.harvard.edu/wp-content/uploads/2025/10/2025-07-glwp-251-tackling-discrepancies-in-trade-data.pdf"],
  ["Feenstra, R.C., Lipsey, R.E., Deng, H., Ma, A.C. and Mo, H. (2005) World trade flows: 1962–2000. NBER Working Paper 11040.","https://www.nber.org/papers/w11040"],
  ["Baldé, C.P., D'Angelo, E., Luda, V., Deubzer, O. and Kuehr, R. (2022) Global Transboundary E-waste Flows Monitor 2022. Bonn: UNITAR.","https://ewastemonitor.info/gtf-2022/"],
  ["Park, B.C., Brown, A., Laubinger, F. and Börkey, P. (2024) Monitoring trade in plastic waste and scrap. OECD Environment Working Papers No. 233.","https://doi.org/10.1787/013bcfdd-en"],
  ["Wang, C., Zhao, L., Lim, M.K., Chen, W.-Q. and Sutherland, J.W. (2020) Structure of the global plastic waste trade network and the impact of China's import ban. Resources, Conservation and Recycling 153, 104591.","https://doi.org/10.1016/j.resconrec.2019.104591"]];
 // [value, name, how it works, example, method used by [[source, note]], idea drawn from [[source, note]]]
 const HOW=[["rel","Reliability-weighted mean","The two reports for the same route, weighted by how well each country's reports agree with its partners' reports, across every waste on this site over five years. Reports often disagree for ordinary reasons, such as goods sent on through a hub, shipments that cross the year end or different codes at each border, so weaker agreement is no judgement on a country. Where only one side reports, that report is used.","90 t, if A's reports usually agree with its partners' and B's less often",[[1,"for values and weights, scored across all goods"],[2,"for values"]],[]],
  ["mean","Mean of export and import reports","The two reports for the same route, added and halved. Where only one side reports, that report is used.","80 t",[],[[1,"which weights the two reports by agreement"],[2,"likewise"]]],
  ["imp","Importer report preferred","The importer's report where both sides report, otherwise the one report. Customs often check imports more closely, because duties are paid on them.","60 t",[[3,"for all goods"]],[]],
  ["exp","Exporter report preferred","The exporter's report where both sides report, otherwise the one report.","100 t",[[4,"for circuit-board scrap"]],[[5,"which takes world totals from exporters' reports alone"]]],
  ["high","High case: mean plus persistent one-way gaps","The mean of the two reports, plus the part of the gap that points the same way on that route year after year. Gaps that swing both ways over the years add nothing. Routes to or from China or Hong Kong and routes between two EU members keep the mean, because their gaps mostly come from the same goods booked to different routes. So do reports with weights estimated from value.","80 t to 100 t",[],[]],
  ["max","Larger report (ceiling)","The larger of the two reports, which gives a ceiling. Where the two sides name different partners for the same shipment, as with waste sent on through Hong Kong, the same tonnes are counted twice.","100 t",[[6,"for its trade network totals only"]],[]]];
 const SHORT=["BACI (CEPII)","Harvard Growth Lab","NBER-UN World Trade Flows","Global E-waste Flows Monitor","OECD","Wang et al. (2020)"];
 const who=(lab,a)=>a.length?`<span class="src">${lab}: ${a.map(([n,note])=>`${SHORT[n-1]}, ${esc(note)} <sup>${n}</sup>`).join("; ")}.</span>`:"";
 for(const h of HOW){const o=sel.querySelector(`option[value="${h[0]}"]`);if(o)o.title=h[2]}
 const close=()=>{pop.hidden=true;btn.setAttribute("aria-expanded","false")};
 const open=()=>{const cur=sel.value;
  pop.innerHTML=`<button type="button" class="linkbtn x" aria-label="Close">Close</button><p class="ex">Example: country A reports 100 t sent to country B, and B reports 60 t received.</p><dl>`+
   HOW.map(h=>`<dt${h[0]===cur?' class="on"':""}>${esc(h[1])}</dt><dd>${esc(h[2])} Example: <b>${esc(h[3])}</b>.${who("Method used by",h[4])}${who("Idea drawn from",h[5])}${h[4].length||h[5].length?"":`<span class="src">Developed for this site.</span>`}</dd>`).join("")+
   `</dl><ol>${SRCS.map(s=>`<li>${esc(s[0])} <a href="${s[1]}" target="_blank" rel="noopener">Open source</a></li>`).join("")}</ol>`;
  pop.hidden=false;btn.setAttribute("aria-expanded","true");const r=btn.getBoundingClientRect(),w=pop.offsetWidth,hh=pop.offsetHeight;
  pop.style.left=Math.max(16,Math.min(r.left,innerWidth-w-16))+"px";pop.style.top=Math.max(16,Math.min(r.bottom+6,innerHeight-hh-16))+"px";pop.querySelector(".x").onclick=close};
 btn.onclick=e=>{e.stopPropagation();pop.hidden?open():close()};
 document.addEventListener("click",e=>{if(!pop.hidden&&!pop.contains(e.target))close()});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!pop.hidden){close();btn.focus()}});
 addEventListener("resize",close)}
// Group colours: the site-wide material colours (matcol.js) where loaded, else the fallback above. Read at render time,
// since they follow the light or dark theme.
const gcol=g=>window.matCol?window.matCol(g):GCOL[g];
// Material group buttons, the same on every page.
const GLAB={plastic:"Plastics",paper:"Paper &amp; card",metals:"Metals",textiles:"Textiles",ewaste:"E-waste",batteries:"Batteries",glass:"Glass",wood:"Wood",slag:"Slag &amp; ash",hazardous:"Hazardous",organic:"Animal &amp; organic",ships:"Ships for breaking",rdf:"Refuse-derived fuel"};
const groupButtons=on=>GORD.map(g=>`<button data-mat="${g}" aria-pressed="${on.includes(g)}"><i style="background:${gcol(g)}"></i>${GLAB[g]}</button>`).join("");
// The pop-out for a share of material found in other shipments. Shares are fixed (Ed, 30 Nov 2026): it shows the
// value and its source, and only the Include tick can change.
const sharePop=(k,h,noun,on)=>`<div class="ph"><b>${esc(h.n)}</b><button type="button" class="x" data-close aria-label="Close">×</button></div>
    <small>${esc(h.codes)} · <span id="hpt"></span></small>
    <label class="incl"><input type="checkbox" data-k="${k}" ${on?"checked":""}> Include</label>
    <div class="shv"><span>${esc(noun.charAt(0).toUpperCase()+noun.slice(1))} share</span><b>${h.np?npRange(h.np):+h.f+"%"}</b></div>
    <small class="src">${esc(h.src||"")}</small>
    <div class="add"><span id="hpal"></span><b id="hpa"></b></div>`;
// The pop-out for the non-plastic content of plastic scrap in year y: the shares by polymer, their basis and sources.
const npPop=y=>{const pc=x=>d3f(x*100)+"%",d3f=x=>String(Math.round(x*10)/10);
  return `<div class="ph"><b>Non-plastic in plastic scrap</b><button type="button" class="x" data-close aria-label="Close">×</button></div>
    <small>HS 3915 · ${y} · per cent of traded weight</small>
    <table class="nptab"><thead><tr><th>Polymer</th><th>Paper</th><th>Metal</th><th>Other</th><th>Total</th></tr></thead><tbody>${PKEYS.map(p=>{const o=npOf(p,y);
      return `<tr><td title="${esc(NPWHY[p])}">${esc(POLY[p].s==="other plastics"?"Other":POLY[p].s)} <small>${POLY[p].codes.slice(3)}</small></td><td>${pc(o.paper)}</td><td>${pc(o.metal)}</td><td>${pc(o.other)}</td><td><b>${pc(o.np)}</b></td></tr>`}).join("")}</tbody></table>
    <small class="src">${PKEYS.map(p=>`${esc(POLY[p].s==="other plastics"?"Other plastics":POLY[p].s)}: ${esc(NPWHY[p])}`).join(" ")}</small>
    <ol class="npref">${NPREF.map(r=>`<li>${esc(r[0])} <a href="${r[1]}" target="_blank" rel="noopener">Open source</a></li>`).join("")}</ol>`};
// Info icon on each share's button.
const INFO=`<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4"/><circle cx="8" cy="4.9" r=".4" fill="currentColor"/></svg>`;
window.GWTC={MCFG,POLY,PKEYS,GORD,GCOL,gcol,GLAB,groupButtons,HOME,claimKey,RMETH,atoms,resolveHelp,sharePop,INFO,NP,NPWHY,NPREF,npOf,npPop,scrapAtoms};
})();
