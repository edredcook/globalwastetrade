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
// Other material inside other groups' own shipments (Ed, 2 Dec 2026): per cent of traded weight that is neither the
// stream's own material nor claimed by another group (dirt, stones, ceramics, acid, excess water and the rest). With
// material content counted it sits in no group, unless ticked back into its home group. Fixed, one share for all years.
const OTH={fe:.8,ss:.5,al:1.5,cu:.5,pb:1,ni:1,sn:1,pm:1,om:1,omix:1,zn:2,pkraft:.5,pbleach:.5,pmech:.5,pmixed:.5,
  clothing:.5,rags:2,gcullet:.2,wsaw:.2,bpba:28.5,vship:7.3};
// 95% ranges of those shares (Ed, 2 Dec 2026), per cent of traded weight: [low (2.5th percentile), most likely, high
// (97.5th percentile)]. nh: all of the stream that is not its own material, its parts moving together in proportion;
// otherwise by part (a claiming group's key, "other" or "footwear"). shape: "right" is a right-tailed beta curve from
// zero fitted to the three values (contamination), "pert" a PERT curve (what a product is made of). The site shows the
// most likely value; the ranges are for uncertainty.
const NFR={nh:[.2,1,3]},PAPR={plastic:[.5,2,4.5],metals:[.1,.5,1.5],other:[.1,.5,1.5]};
const RNG={fe:{nh:[.3,1,3]},ss:{nh:[.1,.5,1.5]},al:{nh:[1,3,8]},cu:{nh:[.5,2,6]},zn:{nh:[.5,2,5]},pb:NFR,ni:NFR,sn:NFR,pm:NFR,om:NFR,omix:NFR,
  pkraft:PAPR,pbleach:PAPR,pmech:PAPR,pmixed:PAPR,clothing:{other:[.1,.5,1.5],footwear:[3,8,15]},rags:{nh:[.5,2,5]},
  gcullet:{nh:[.1,.5,5]},wsaw:{nh:[.2,1,4]},rubber:{metals:[.5,5,15]},tyres:{metals:[14,20,24],shape:"pert"},
  bpba:{metals:[59,64,67],plastic:[5,7.5,10],shape:"pert"},vship:{metals:[80,90,94],shape:"pert"}};
// Worn footwear in used clothing (HS 6309): its share of the weight and the plastic share of the footwear.
const FOOT={f:8,p:62};
const EFR="EU-27 Steel Scrap Specification (EFR, 2007, Table 1): loose non-metallic material at most 0.3 to 1.5% by grade; shredded scrap under 2% (BIR).";
const ISRI="ISRI Scrap Specifications Circular 2022";
const NFE="China's 2018 import limit for non-ferrous scrap was 1% (BIR, 2018).";
const PAPW="EN 643 allows at most 1.5% non-paper components for most grades (CEPI, 2013); US limits are 1 to 2% prohibitive material ("+ISRI+", pp. 30 to 33). Plastic 2%, metal 0.5% and other 0.5% are assumptions.";
const JAIN="Jain et al. 2016, Resources, Conservation and Recycling, Table 5";
const VEST="Vest 2002, GTZ";
// Where each share inside a group's own shipments comes from, for the pop-out.
const OWHY={fe:EFR+" Plastic 0.2% and other 0.8% are assumptions.",ss:"Assumption: stainless scrap is sorted and clean.",
  al:ISRI+", p. 12: shredded grades allow 2% (Twitch) or 5% (Tweak) non-metallics, at most 1% rubber and plastics. Plastic 1.5% includes coatings (assumption).",
  cu:"Japan's trade statistics (e-Stat, August to October 2026): insulated wire is about 2% of Japan's copper scrap exports; cable is 30 to 48% insulation by weight (Wędrychowicz et al., 2023).",
  zn:ISRI+", p. 13: shredder zinc ('Scroll') allows trash, dirt, glass, rubber, oil and iron up to 5%.",
  pb:NFE,ni:NFE,sn:NFE,pm:NFE,om:NFE,omix:NFE,pkraft:PAPW,pbleach:PAPW,pmech:PAPW,pmixed:PAPW,
  clothing:"Worn footwear is about 10% of French used-textile collections (Refashion, 2023) and 19% in another French study (Watson et al., 2020); 8% is used. Footwear is 62% plastic (UNIDO, 2003, Table 23). Other 0.5% is an assumption.",
  rags:"Assumption.",gcullet:ISRI+", p. 25: paper labels at most 0.2%; a cullet plant's impurities were about 3% before cleaning (Bellopede et al., 2020). Split by material is an assumption.",
  wsaw:"Assumption: no audit of traded loads found.",tyres:"PAS 107:2012: steel is 16.5% of a car tyre and 25% of a lorry tyre by weight.",rubber:"Assumption: steel wire left in rubber waste.",
  bpba:VEST+": lead parts 63.9%, polypropylene case 5%, separators 2.5%, acid 28.6%.",vship:JAIN+": ferrous metal, non-ferrous metal and machinery 93% of a bulk carrier's lightweight, plastics 1.2%, joinery 1.3%."};
// Shares (0 to 1) of polymer p's scrap in year y: {paper, metal, other, np: all non-plastic}.
const npOf=(p,y)=>{const r=(NP[p]||NP.pother).find(r=>y<=r[0]);return {paper:r[1]/100,metal:r[2]/100,other:r[3]/100,np:(r[1]+r[2]+r[3])/100}};
// Source text for packaging streams scaled by packaging percentages (pipeline/build_packaging.py)
const PKSRC=(m,hs)=>`We multiplied each ${hs} route by the exporter's ${m} packaging percentage for that year and destination (EU countries, including the UK to 2020, or other countries), from the exporter's first report with that split (one country from 2010, most from 2018). EU and EFTA exporters: ${m} packaging recycled in other EU countries and outside the EU (Eurostat, env_waspac), divided by the exporter's ${hs} exports to each. UK: ${m} packaging exported (Environment Agency, National Packaging Waste Database), divided by UK ${hs} exports. Where a destination percentage was missing or above 100%, we used the percentage for all destinations together, capped at 100%. For years after an exporter's latest report, we used that report. Before reference year 2020, EU countries counted recycling at an earlier point than the input to the recycling process. We excluded ${hs} from every other exporter.`;
const MCFG={
  plastic:{n:"Plastics",noun:"plastic",word:"plastic waste",core:"Plastic scrap",emb:"Embedded plastic",embHead:"Embedded plastic",only:"Plastic scrap only",
    embTip:"Plastic traded inside other wastes. Its weight was estimated by multiplying each waste's traded weight by the percentage of plastic in that waste.",
    hs:{
  fibre:{n:"Synthetic fibres",codes:"HS 5505.10",f:100,shape:true,src:"Assumption: synthetic fibre is plastic."},
  clothing:{n:"Used clothing (embedded plastic)",codes:"HS 6309",f:65,shape:true,src:"Source: Textile Exchange, Materials Market Report 2023, p10 (synthetic share of global fibre production, 2022)."},
  rags:{n:"Rags, twine and rope (embedded plastic)",codes:"HS 6310",f:65,shape:true,src:"Assumption, using Textile Exchange, Materials Market Report 2023, p10 (synthetic share of global fibre production, 2022)."},
  weee:{n:"Electronic waste (embedded plastic)",codes:"HS 8549.31, 8549.39",f:24.7,shape:true,src:"Source: OECD Global Plastics Outlook 2022 (e-waste plastics, 2022) ÷ Global E-waste Monitor 2024, Table A2.2 (e-waste, 2022)."},
  weeeo:{n:"Electrical waste (embedded plastic)",codes:"HS 8549.91, 8549.99",f:24.7,shape:false,src:"Assumption, using OECD Global Plastics Outlook 2022 (e-waste plastics, 2022) ÷ Global E-waste Monitor 2024, Table A2.2 (e-waste, 2022)."},
  rdf:{n:"Refuse-derived fuel (embedded plastic)",codes:"HS 3825.10",f:33.25,shape:true,src:"Source: Gerassimidou et al. 2020, Waste Management & Research 38(9), Table 1 (30% plastic, 5% textiles × 65% synthetic)."},
  tyres:{n:"Used tyres",codes:"HS 4012.20",f:100,core:true,shape:false,src:"Assumption: the whole tyre (natural and synthetic rubber, fillers, additives and cords) is counted in the plastics family."},
  rubber:{n:"Rubber waste and scrap",codes:"HS 4004",f:100,core:true,shape:false,src:"Assumption: all rubber, natural and synthetic, is counted in the plastics family."},
  paper:{n:"Paper and card (embedded plastic)",codes:"HS 4707",f:2,shape:false,src:"Assumption, for illustration."},
  fe:{n:"Iron and steel scrap (embedded plastic)",codes:"HS 7204 (not 7204.21)",f:.2,shape:false,src:"Assumption, within 1% non-metal: "+EFR},
  al:{n:"Aluminium scrap (embedded plastic)",codes:"HS 7602",f:1.5,shape:false,src:"Source: "+ISRI+", p. 12: at most 1% rubber and plastics in shredded grades; coatings added (assumption)."},
  cu:{n:"Copper scrap (embedded plastic)",codes:"HS 7404",f:1.5,shape:false,src:"Source: Japan's trade statistics (e-Stat, August to October 2026): insulated wire is about 2% of Japan's copper scrap exports; cable is 30 to 48% insulation (Wędrychowicz et al., 2023)."},
  gcullet:{n:"Glass cullet (embedded plastic)",codes:"HS 7001",f:.15,shape:false,src:"Assumption: caps, closures and labels. "+ISRI+", p. 25, caps paper labels at 0.2%."},
  wsaw:{n:"Sawdust and wood scrap (embedded plastic)",codes:"HS 4401.41, 4401.49",f:.3,shape:false,src:"Assumption: no audit of traded loads found."},
  bpba:{n:"Lead-acid batteries (embedded plastic)",codes:"HS 8549.11",f:7.5,shape:false,src:"Source: "+VEST+": polypropylene case 5% and separators 2.5% of a lead-acid battery."},
  vship:{n:"Ships for breaking (embedded plastic)",codes:"HS 8908",f:1.2,shape:false,src:"Source: "+JAIN+": plastics 1.2% of a bulk carrier's lightweight."}},
    col:{scrap:"#0f7f86",fibre:"#b07aa1",clothing:"#e15759",rags:"#ff9da7",weee:"#4e79a7",weeeo:"#a0cbe8",rdf:"#9c755f",tyres:"#3d3d3d",rubber:"#8a8a8a",paper:"#edc948",fe:"#76b7b2",al:"#bab0ac",cu:"#e15759",gcullet:"#86bcb6",wsaw:"#9c755f",bpba:"#5f5f5f",vship:"#3d5a73"},
    grp:[["Textiles",["clothing","rags","fibre"]],["E-waste",["weee","weeeo"]],["Refuse-derived fuel",["rdf"]],["Rubber and tyres",["tyres","rubber"]],["Paper and card",["paper"]],["Metal scrap",["fe","al","cu"]],["Glass and wood",["gcullet","wsaw"]],["Batteries and ships",["bpba","vship"]]],
    dlk:{}},
  paper:{n:"Paper and card",noun:"paper",word:"recovered paper",core:"Recovered paper",emb:"Embedded paper",embHead:"Embedded paper",only:"Paper and card only",
    embTip:"Paper traded inside other wastes. Its weight was estimated by multiplying each waste's traded weight by the percentage of paper in that waste.",
    hs:{pkraft:{n:"Kraft and corrugated",codes:"HS 4707.10",f:100,core:true},pbleach:{n:"Bleached paper and board",codes:"HS 4707.20",f:100,core:true},
      pmech:{n:"Newspapers and magazines",codes:"HS 4707.30",f:100,core:true},pmixed:{n:"Mixed and unsorted",codes:"HS 4707.90",f:100,core:true},
      rdf:{n:"Refuse-derived fuel (embedded paper)",codes:"HS 3825.10",f:50,src:"Source: "+GER+" (50% paper and card)."},
      scrap:{n:"Paper and labels in plastic scrap",codes:"HS 3915",f:null,np:"paper",src:NPSRC},
      gcullet:{n:"Glass cullet (paper labels)",codes:"HS 7001",f:.05,src:"Assumption, below the 0.2% limit for paper labels in "+ISRI+", p. 25."}},
    col:{pkraft:"#9c755f",pbleach:"#edc948",pmech:"#76b7b2",pmixed:"#bab0ac",rdf:"#59a14f",scrap:"#0f7f86",gcullet:"#86bcb6"},
    grp:[["Grades",["pkraft","pbleach","pmech","pmixed"],1],["Refuse-derived fuel",["rdf"]],["Plastic scrap",["scrap"]],["Glass",["gcullet"]]],
    dlk:{plastic_scrap_t:"recovered_paper_t",hidden_plastic_t:"embedded_paper_t",hidden_detail:"by_stream"}},
  metals:{n:"Metals",noun:"metal",word:"metal scrap",core:"Metal scrap",emb:"Embedded metal",embHead:"Embedded metal",only:"Metal scrap only",
    embTip:"Metal traded inside other wastes. Its weight was estimated by multiplying each waste's traded weight by the percentage of metal in that waste.",
    hs:{fe:{n:"Iron and steel",codes:"HS 7204 (not 7204.21)",f:100,core:true},ss:{n:"Stainless steel",codes:"HS 7204.21",f:100,core:true},
      al:{n:"Aluminium",codes:"HS 7602",f:100,core:true},cu:{n:"Copper",codes:"HS 7404",f:100,core:true},pb:{n:"Lead",codes:"HS 7802",f:100,core:true},
      zn:{n:"Zinc",codes:"HS 7902",f:100,core:true},ni:{n:"Nickel",codes:"HS 7503",f:100,core:true},sn:{n:"Tin",codes:"HS 8002",f:100,core:true},
      pm:{n:"Precious metals",codes:"HS 7112.91, 7112.92; HS 7112.99 outside US$1 to 15 per kg",f:100,core:true},om:{n:"Other metals",codes:"HS 81 waste and scrap",f:100,core:true},
      omix:{n:"Minor metals with unwrought metal and articles",codes:"HS 8106, 8111, 8112.31, 8112.41, 8112.92, 8113 (codes include products)",f:100,core:true},
      weee:{n:"Electronic assemblies and boards (embedded metal)",codes:"HS 8549.31, 8549.39",f:50,src:"Source: "+GEM},
      weeeo:{n:"Other electrical scrap (embedded metal)",codes:"HS 8549.91, 8549.99",f:50,src:"Assumption, using "+GEM},
      scrap:{n:"Metal in plastic scrap",codes:"HS 3915",f:null,np:"metal",src:NPSRC},
      paper:{n:"Paper and card (embedded metal)",codes:"HS 4707",f:.5,src:"Assumption: staples, foil and wire. "+PAPW},
      gcullet:{n:"Glass cullet (embedded metal)",codes:"HS 7001",f:.1,src:"Assumption: caps and rings, which specifications require removed ("+ISRI+", p. 25)."},
      wsaw:{n:"Sawdust and wood scrap (embedded metal)",codes:"HS 4401.41, 4401.49",f:.5,src:"Assumption: nails and fixings; no audit of traded loads found."},
      tyres:{n:"Used tyres (steel)",codes:"HS 4012.20",f:20,off:true,src:"Source: PAS 107:2012: steel is 16.5% of a car tyre and 25% of a lorry tyre by weight."},
      rubber:{n:"Rubber waste and scrap (steel)",codes:"HS 4004",f:5,off:true,src:"Assumption: steel wire left in rubber waste."},
      bpba:{n:"Lead-acid batteries (embedded metal)",codes:"HS 8549.11",f:64,src:"Source: "+VEST+": lead grids, posts and paste are 63.9% of a lead-acid battery's weight."},
      vship:{n:"Ships for breaking (embedded metal)",codes:"HS 8908",f:90,src:"Source: "+JAIN+": ferrous metal, non-ferrous metal and machinery are 93% of a bulk carrier's lightweight; 90% for ships in general is an assumption."}},
    col:{fe:"#4e79a7",ss:"#a0cbe8",al:"#bab0ac",cu:"#e15759",pb:"#5f5f5f",zn:"#76b7b2",ni:"#59a14f",sn:"#8cd17d",pm:"#edc948",om:"#9c755f",omix:"#d7b5a6",weee:"#b07aa1",weeeo:"#ff9da7",scrap:"#0f7f86",paper:"#c9a227",gcullet:"#86bcb6",wsaw:"#9c755f",tyres:"#3d3d3d",rubber:"#8a8a8a",bpba:"#8a6d3b",vship:"#3d5a73"},
    grp:[["Ferrous",["fe","ss"],1],["Non-ferrous",["al","cu","pb","zn","ni","sn"],1],["Precious and other",["pm","om","omix"],1],["E-waste",["weee","weeeo"]],["Plastic scrap",["scrap"]],["Paper, glass and wood",["paper","gcullet","wsaw"]],["Tyres and rubber",["tyres","rubber"]],["Batteries and ships",["bpba","vship"]]],
    dlk:{plastic_scrap_t:"metal_scrap_t",hidden_plastic_t:"embedded_metal_t",hidden_detail:"by_stream"}},
  textiles:{n:"Textiles",noun:"textiles",word:"used textiles",core:"Used textiles",emb:"Embedded textiles",embHead:"Embedded textiles",only:"Textiles only",
    embTip:"Textiles traded inside other wastes. Their weight was estimated by multiplying each waste's traded weight by the percentage of textiles in that waste.",
    hs:{clothing:{n:"Used clothing",codes:"HS 6309",f:100,core:true},rags:{n:"Rags, twine and rope",codes:"HS 6310",f:100,core:true},
      fibre:{n:"Synthetic fibres",codes:"HS 5505.10",f:100,core:true},tartif:{n:"Artificial fibres",codes:"HS 5505.20",f:100,core:true},
      tcotton:{n:"Cotton",codes:"HS 5202",f:100,core:true},twool:{n:"Wool and animal hair",codes:"HS 5103, 5104",f:100,core:true},
      tsilk:{n:"Silk and flax",codes:"HS 5003, 5301.30",f:100,core:true},
      rdf:{n:"Refuse-derived fuel (embedded textiles)",codes:"HS 3825.10",f:5,src:"Source: "+GER+" (5% textiles)."}},
    col:{clothing:"#e15759",rags:"#ff9da7",fibre:"#b07aa1",tartif:"#d4a6c8",tcotton:"#4e79a7",twool:"#9c755f",tsilk:"#edc948",rdf:"#59a14f"},
    grp:[["Clothing and rags",["clothing","rags"],1],["Fibres",["fibre","tartif","tcotton","twool","tsilk"],1],["Refuse-derived fuel",["rdf"]]],
    dlk:{plastic_scrap_t:"used_textiles_t",hidden_plastic_t:"embedded_textiles_t",hidden_detail:"by_stream"}},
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
  wood:{n:"Wood",noun:"wood",word:"wood waste",core:"Wood",emb:"Embedded wood",embHead:"Embedded wood",only:"Wood only",
    embTip:"Wood traded inside other wastes. Its weight was estimated by multiplying each waste's traded weight by the percentage of wood in that waste.",
    hs:{wsaw:{n:"Sawdust and wood scrap",codes:"HS 4401.41, 4401.49 (4401.40 in HS 2017; 4401.30 before 2012)",f:100,core:true},
      wpellet:{n:"Wood pellets",codes:"HS 4401.31",f:100,core:true},
      wagglo:{n:"Briquettes, logs and other agglomerated wood",codes:"HS 4401.32, 4401.39 (4401.39 also loose sawdust and scrap in HS 2012)",f:100,core:true},
      wcork:{n:"Cork",codes:"HS 4501.90",f:100,core:true},
      rdf:{n:"Refuse-derived fuel (embedded wood)",codes:"HS 3825.10",f:5,src:"Source: "+GER+" (5% wood)."},
      vship:{n:"Ships for breaking (embedded wood)",codes:"HS 8908",f:1.5,src:"Source: "+JAIN+": joinery 1.3% of a bulk carrier's lightweight; older cargo ships carry more wood."}},
    col:{wsaw:"#9c755f",wpellet:"#b6992d",wagglo:"#d4a6c8",wcork:"#f1ce63",rdf:"#59a14f",vship:"#3d5a73"},
    grp:[["Wood and cork",["wsaw","wpellet","wagglo","wcork"],1],["Refuse-derived fuel",["rdf"]],["Ships",["vship"]]],
    dlk:{plastic_scrap_t:"wood_t",hidden_plastic_t:"embedded_wood_t",hidden_detail:"by_stream"}},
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
    dlk:{plastic_scrap_t:"refuse_derived_fuel_t",hidden_plastic_t:"other_t",hidden_detail:"by_stream"}},
  // Packaging only (Explorer Count > Packaging): not a material group of its own, so it is outside GORD and never added
  // to the other groups. Built by pipeline/build_packaging.py from the paper, plastic, glass and aluminium routes.
  packaging:{n:"Packaging",noun:"packaging",word:"packaging waste",core:"Packaging",emb:"",embHead:"",only:"",embTip:"",
    hs:{pkpap:{n:"Paper and card packaging",codes:"HS 4707.10",f:100,core:true,src:"HS 4707.10 is kraft and corrugated paper and board. We counted every HS 4707.10 route as packaging. In 2021 to 2024, paper packaging that EU countries reported as recycled in other EU countries came to 99% to 114% of their HS 4707.10 exports to the EU (Eurostat, env_waspac; exporter reports)."},
      pkpla:{n:"Plastic packaging",codes:"Part of HS 3915",f:100,core:true,src:PKSRC("plastic","HS 3915")},
      pkgla:{n:"Glass packaging",codes:"Part of HS 7001",f:100,core:true,src:PKSRC("glass","HS 7001")+" UK: 'Glass Re-melt' only, because the database does not split 'Glass Other' between exporters and reprocessors."},
      pkalu:{n:"Aluminium packaging",codes:"Part of HS 7602",f:100,core:true,src:PKSRC("aluminium","HS 7602")}},
    col:{pkpap:"#c9a227",pkpla:"#0f7f86",pkgla:"#5cc3c6",pkalu:"#4e79a7"},
    grp:[["Packaging",["pkpap","pkpla","pkgla","pkalu"],1]],
    dlk:{plastic_scrap_t:"packaging_t",hidden_plastic_t:"other_t",hidden_detail:"by_stream"}}};
// HS 3915 by polymer: the four six-digit codes under plastic scrap.
const POLY={pe:{n:"Ethylene polymers (PE)",s:"PE",codes:"HS 3915.10",col:"#0f7f86"},ps:{n:"Styrene polymers (PS)",s:"PS",codes:"HS 3915.20",col:"#86bcb6"},
  pvc:{n:"Vinyl chloride polymers (PVC)",s:"PVC",codes:"HS 3915.30",col:"#b6992d"},pother:{n:"Other plastics (incl. PET and PP)",s:"other plastics",codes:"HS 3915.90",col:"#59a14f"}},PKEYS=Object.keys(POLY);
const GORD=["plastic","paper","metals","textiles","ewaste","batteries","glass","wood","slag","hazardous","organic","ships","rdf"];
const GCOL={plastic:"#0f7f86",paper:"#c9a227",metals:"#4e79a7",textiles:"#b07aa1",ewaste:"#e15759",batteries:"#8a6d3b",glass:"#76b7b2",wood:"#9c755f",slag:"#79706e",hazardous:"#6b4fb3",organic:"#59a14f",ships:"#3d5a73",rdf:"#a0522d",packaging:"#8c6bb1"};
// Each stream's home group is the group whose shipments it is.
const HOME={scrap:"plastic",paper:"paper"};
for(const g of GORD.concat("packaging"))for(const k in MCFG[g].hs)if(MCFG[g].hs[k].core)HOME[k]=g;
// A group's claim on its own material inside another group's stream. Plastic in paper is one claim for every grade.
// Metal in paper likewise.
const claimKey=(k,c)=>(c==="plastic"||c==="metals")&&HOME[k]==="paper"?"paper-"+c:k+"-"+c;
// A group's share (0 to 1) of stream k at the published values: 1 for its own streams, its claim's share otherwise.
const defSh=(g,k)=>{if(k==="scrap")return g==="plastic"?1:0;const kk=(g==="plastic"||g==="metals")&&HOME[k]==="paper"?"paper":k,h=MCFG[g].hs[kk];return !h?0:h.core?1:h.f/100};
// Streams whose metal is steel, so their metal part is named apart from metal in plastic scrap.
const STEEL=new Set(["tyres","rubber"]);
const RMETH={rel:"reliability-weighted mean",mean:"mean of export and import reports",imp:"importer report preferred",exp:"exporter report preferred",high:"high case: mean plus persistent one-way gaps",max:"larger report (ceiling)"};
// The parts of stream k, each with its share f and the groups that can count it; sh(group, stream) gives a group's share
// (0 to 1). The home group's own material, where it counts the whole stream, is what the other groups' shares and the
// other material (OTH) leave. Parts
// that share a tick on the page carry the tick's name as t (both parts of worn footwear).
function atoms(k,sh){const h=HOME[k]||null,X=(OTH[k]||0)/100;
  const v={plastic:sh("plastic",k),textiles:sh("textiles",k),paper:sh("paper",k),metals:sh("metals",k),wood:sh("wood",k),glass:h==="glass"?1:0};
  let A;
  if(h==="textiles"){const F=k==="clothing"?FOOT.f/100:0,tf=Math.max(0,1-F-X),syn=Math.min(v.plastic,1)*tf;
    A=[{n:"synthetic textile",f:syn,g:["plastic","textiles"]},{n:"natural and other textile",f:tf-syn,g:["textiles"]}];
    if(F)A.push({n:"plastic footwear",t:"footwear",f:F*FOOT.p/100,g:["plastic"]},{n:"other footwear",t:"footwear",f:F*(1-FOOT.p/100),g:[]})}
  else{const o=k==="rdf"?Math.min(.65*v.textiles,v.plastic,v.textiles):0;
    if(v[h]>=1){let s=-o;for(const g in v)if(g!==h)s+=v[g];v[h]=Math.max(0,1-s-X)}
    A=[{n:"synthetic textile",f:o,g:["plastic","textiles"]},{n:"plastic",f:v.plastic-o,g:["plastic"]},{n:"other textile",f:v.textiles-o,g:["textiles"]},{n:"paper",f:v.paper,g:["paper"]},
      {n:STEEL.has(k)?"steel":"metal",f:v.metals,g:["metals"]},{n:"wood",f:v.wood,g:["wood"]},{n:"glass",f:v.glass,g:["glass"]}]}
  A=A.filter(a=>a.f>1e-9);
  const s=A.reduce((s,a)=>s+a.f,0);if(s>1)A.forEach(a=>a.f/=s);A.push({n:"other",f:Math.max(0,1-s),g:[]});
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
  pop.innerHTML=`<button type="button" class="x" aria-label="Close">×</button><p class="ex">Example: country A reports 100 t sent to country B, and B reports 60 t received.</p><dl>`+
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
const GLAB={plastic:"Plastics",paper:"Paper &amp; card",metals:"Metals",textiles:"Textiles",ewaste:"E-waste",batteries:"Batteries",glass:"Glass",wood:"Wood",slag:"Slag &amp; ash",hazardous:"Hazardous",organic:"Animal &amp; organic",ships:"Ships for breaking",rdf:"Refuse-derived fuel",packaging:"Packaging"};
const groupButtons=on=>GORD.map(g=>`<button data-mat="${g}" aria-pressed="${on.includes(g)}"><i style="background:${gcol(g)}"></i>${GLAB[g]}</button>`).join("");
// The pop-out for the percentage of an embedded material. Shares are fixed (Ed, 30 Nov 2026): it shows the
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
// The pop-out for what a group's own shipments contain: each stream's parts (per cent of traded weight) and where
// the shares come from. ks: the group's streams on the page.
const partName=(n,g)=>n==="other"?(g==="plastic"?"Other non-plastic":g==="metals"?"Other non-metal":g==="paper"?"Other non-paper":g==="textiles"?"Other non-textile":g==="glass"?"Other non-glass":g==="wood"?"Other non-wood":"Other materials"):n.charAt(0).toUpperCase()+n.slice(1);
const inRows=(g,ks)=>ks.map(k=>[k,atoms(k,defSh)]).filter(([,A])=>A.length>1);
const inPop=(g,ks)=>{const R=inRows(g,ks),pc=x=>String(Math.round(x*1000)/10)+"%",hs=MCFG[g].hs;
  return `<div class="ph"><b>Inside ${esc(MCFG[g].n.toLowerCase())} shipments</b><button type="button" class="x" data-close aria-label="Close">×</button></div>
    <small>Per cent of traded weight, all years</small>
    <table class="nptab"><thead><tr><th>Stream</th><th>Parts</th></tr></thead><tbody>${R.map(([k,A])=>`<tr><td>${esc(hs[k].n)} <small>${esc(hs[k].codes.replace(/^HS /,""))}</small></td><td>${A.map(a=>`${esc(partName(a.n,g))} ${pc(a.f)}`).join("; ")}</td></tr>`).join("")}</tbody></table>
    <small class="src">${R.map(([k])=>`${esc(hs[k].n)}: ${esc(OWHY[k]||"Assumption.")}`).join(" ")}</small>`};
// Info icon on each share's button.
const INFO=`<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4"/><circle cx="8" cy="4.9" r=".4" fill="currentColor"/></svg>`;
// A US$ per tonne price is shown only where at least this many tonnes were traded (Ed, 2026-12-12):
// below it, prices swing widely (Saudi Arabia's rubber waste in 2010: 67 t at US$1,460 a tonne).
// Readers can lower the minimum (Explorer > More settings > Price minimum, address pm=, Ed 2026-12-12) to see small
// traders such as Pacific islands; a price from under PMIN tonnes is then a 'small trade', shown faded and labelled.
const PMIN=500,PMINS=[500,50,10,0];
const pminTxt=m=>m?`${m} t`:"None";
// The price minimum in words, for chart notes and download notes; m = the minimum in force
const pminNote=m=>m>=PMIN?`US$ per tonne shown only where at least ${PMIN} tonnes were traded`
  :`US$ per tonne shown where ${m?`at least ${m} tonnes were`:"any quantity was"} traded (price minimum lowered from ${PMIN} t); prices from under ${PMIN} tonnes traded are small trades, shown faded in charts`;
// The materials in a chart title, naming the streams shown (Ed, 12 Dec 2026). A group with every stream ticked is named
// by full(g); a group narrowed to some of its streams is named by those streams, or "<group> except ..." when only one or
// two of four or more are unticked. o: {groups, full(g), has(k) (core stream k has data), on(k) (ticked), scrap (plastic
// scrap ticked, or null), poly (true for every polymer, else the ticked polymer keys), content, claims(g) (any embedded
// stream of g ticked), many (how many full groups are named one by one)}. Returns {t: the phrase, many: plural verb}.
const lc1=t=>/^.[A-Z]/.test(t)?t:t.charAt(0).toLowerCase()+t.slice(1);
const hasAnd=x=>/ and /.test(x.replace(/\([^)]*\)/g,"")),listOx=a=>a.length<2?a.join(""):a.length===2&&!a.some(hasAnd)?a.join(" and "):a.slice(0,-1).join(", ")+(a.some(hasAnd)?", and ":" and ")+a[a.length-1];
function matPhrase(o){const full=[],part=[],pl=t=>/[^s]s$|^ships|slag and ash/.test(t)&&!/hazardous$/.test(t);let n=0,many=false;
  for(const g of o.groups){const hs=MCFG[g].hs,ks=Object.keys(hs).filter(k=>hs[k].core&&o.has(k)),on=ks.filter(k=>o.on(k)),off=ks.filter(k=>!o.on(k));
    const names=on.map(k=>lc1(hs[k].n)),offN=off.map(k=>lc1(hs[k].n));let all=!off.length;
    if(g==="plastic"&&o.scrap!=null){const ps=o.poly===true?null:o.poly||[],some=ps&&ps.length<PKEYS.length;
      if(o.scrap&&(!ps||ps.length)){names.unshift("plastic scrap"+(some?" ("+listOx(ps.map(p=>POLY[p].s))+")":""));if(some){all=false;offN.unshift("some plastic scrap")}}
      else{all=false;offN.unshift("plastic scrap")}}
    if(all){full.push(g);continue}
    if(o.content&&o.claims&&o.claims(g)&&MCFG[g].emb)names.push(lc1(MCFG[g].emb));
    if(!names.length)continue;
    if(names.length>3&&offN.length<=2){const t=o.full(g)+" except "+listOx(offN);part.push({g,t});n++;many=many||pl(o.full(g));continue}
    part.push({g,names});n+=names.length;many=many||names.length>1||pl(names[0])}
  const F=full.length>o.many?[full.length+" materials"]:full.map(g=>o.full(g)),one=F.length+part.length===1;
  n+=full.length;if(full.length===1)many=many||pl(o.full(full[0]));
  const P=part.map(p=>p.t||(p.names.length===1||one?listOx(p.names):lc1(MCFG[p.g].n)+" ("+listOx(p.names)+")"));
  return {t:listOx(F.concat(P)),many:many||n>1}}
window.GWTC={PMIN,PMINS,pminTxt,pminNote,matPhrase,MCFG,POLY,PKEYS,GORD,GCOL,gcol,GLAB,groupButtons,HOME,claimKey,defSh,RMETH,atoms,resolveHelp,sharePop,INFO,NP,NPWHY,NPREF,npOf,npPop,scrapAtoms,OTH,OWHY,FOOT,RNG,partName,inRows,inPop};
})();
