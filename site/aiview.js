// The Data Explorer's 'Copy AI prompt': what the reader has selected, in words, and the addresses of the Data API files
// that hold it, put into view_prompt from content/ai.json. Pure text in, text out; explorer.html (AISEL) gathers the
// selection and ai.js copies the result. Assistants differ in what they can open, so plain-text pages come before CSVs.
(function(root){
  "use strict";
  const SITE="https://globalwastetrade.org/",API=SITE+"api/v1/";
  const slug=iso=>String(iso).trim().replace(/[^A-Za-z0-9_]+/g,"-");  // as pipeline/build_api.py names the country pages
  const and=a=>a.length<2?a.join(""):a.slice(0,-1).join(", ")+" and "+a[a.length-1];
  const READ=["exporters' reports","importers' reports"];
  // what to do about ways of resolving that the files do not hold: they give the reliability-weighted mean
  const HOW={mean:"add exporter_report_t and importer_report_t for the route and halve the sum",imp:"take importer_report_t",exp:"take exporter_report_t",max:"take the larger of exporter_report_t and importer_report_t"};
  const MAXCSV=8,MAXPAGES=13;

  function years(s){
    const Y=s.years,a=Y[0],b=Y[Y.length-1],st=(y,one)=>s.modelled.includes(y)?(one?"":y+" is ")+"modelled":s.part.includes(y)?(one?"":y+" is ")+"part modelled":one?"reported":"";
    return a===b?`Year: ${a} (${st(a,true)})`:`Years: ${a} to ${b}`+(Y.some(y=>st(y))?` (${and(Y.map(y=>st(y)).filter(Boolean))})`:"");
  }
  function selection(s){
    const L=[],p=s.place,add=t=>L.push("- "+t);
    if(!p)add("Place: the whole world");
    else if(p.members){add(`Place: ${p.name}, a group of ${p.members.length} economies: ${p.members.join(", ")}. The Data Explorer shows trade between its members separately from its trade with other economies.`)}
    else add(`Place: ${p.name} (${p.iso})`);
    if(s.dir)add(`Direction: ${s.dir==="out"?"exports":"imports"} only`);
    if(p&&s.mapdir)add(`Direction: ${p.name}'s ${s.mapdir==="out"?"exports":"imports"} only, on the map`);
    const all=s.groups.every(g=>!g.only&&!g.poly);
    add(`Material groups: ${s.groups.length===s.of?`all ${s.of}`:and(s.groups.map(g=>`${g.name} (group key: ${g.key})`))}${all?", every stream":""}`);
    for(const g of s.groups){
      if(g.only)add(`${g.name}: only ${g.only.length?and(g.only.map(x=>`${x.n} (${x.k})`)):"the embedded material listed below"}`);
      if(g.poly)add(`Plastic scrap: only ${and(g.poly)}. The files keep plastic scrap (HS 3915) as one stream and do not divide it by polymer. 'Get the data' in the Data Explorer does.`);
    }
    if(s.content){
      add("Counting: material content. Each shipment is divided into its materials by the percentages in shares.csv, and each part is counted once, with the group of its own material. The files hold whole shipments, so material content is the quantity multiplied by the percentage.");
      if(s.emb.on.length)add(`Embedded material counted: ${s.emb.on.length<=16?s.emb.on.join("; "):"the streams in shares.csv"+(s.emb.off.length?", except "+s.emb.off.join("; "):"")}`);
      if(s.parts.out.length)add(`Parts I have left out: ${s.parts.out.join("; ")}`);
      if(s.parts.back.length)add(`Parts I have counted that are usually left out: ${s.parts.back.join("; ")}`);
    }else add("Counting: whole shipments, without embedded material from other groups");
    add(years(s));
    add("Measure: "+(s.measure==="t"?"quantity, in tonnes":s.measure==="usd"?"value, in US$":`price, in US$ per tonne. It is the value divided by the quantity. The Data Explorer leaves out prices based on less than ${s.pmin||0} tonnes.`));
    if(s.view===3){add("Reports: exporters' reports, importers' reports and resolved reports, side by side");
      add(s.imp?"Missing reports: filled in for the exporters' and the importers' reports. These are in the imputed files, apart from the reported routes. The resolved reports use reported routes only.":"Missing reports: not filled in")}
    else if(s.view===2){const m=s.resolve;
      add(`Reports: resolved reports, by ${m.k==="rel"?"reliability-weighted mean, as in the files":`'${m.n}'. The resolved numbers in the files use the reliability-weighted mean. `+
        (HOW[m.k]?`This method can be repeated from the routes files: ${HOW[m.k]}. Where only one side reported a route, that report is used.`:"The files do not hold this method.")}`)}
    else{add(`Reports: ${READ[s.view]} only`);
      add(s.imp?"Missing reports: filled in. These are in the imputed files, apart from the reported routes.":"Missing reports: not filled in")}
    if(s.incf==="hl")add("Routes: only from high-income to middle- and low-income countries, by World Bank income group in each year");
    if(s.incf==="oe")add("Routes: only from OECD members to other countries, by membership in each year");
    if(s.wr!=="all")add(`Trade within regions: ${s.wr==="only"?"only trade within a region":"only trade between regions"}, by ${s.scheme}`);
    if(s.hk==="sep")add("Hong Kong: shown separately from mainland China. The routes files keep Hong Kong (HKG) apart; the totals and the country pages count it with China.");
    else add("Hong Kong: counted with mainland China, without the trade between the two. The routes files list Hong Kong (HKG) apart; the totals and the country pages already count it with China.");
    return L.join("\n");
  }
  function files(s){
    const L=[],p=s.place,add=(a,t)=>L.push(`- ${a} (${t})`);
    const nm=k=>s.names[k].toLowerCase(),G=s.pages,Y=s.years,usd=s.measure!=="t";
    add(SITE+"llms.txt","guide to the data, and which file answers which question");
    const page=(iso,n,k)=>add(`${API}countries/${slug(iso)}/${k}.txt`,`${n}, ${nm(k)}: exports and imports by stream for every year, and its largest partners in the two latest reported years, in tonnes`);
    if(p&&p.members){
      if(p.members.length*G.length<=MAXPAGES)p.members.forEach((iso,i)=>G.forEach(k=>page(iso,p.names[i],k)));
      else add(API+"countries.txt","leads to a plain-text page for each economy and material group");
      if(G.length<=4)G.forEach(k=>add(`${API}country-totals/${k}.csv`,`every economy's exports and imports of ${nm(k)} by year, in tonnes and US$`));
    }else if(p&&!p.nopage){
      const T=G.filter(k=>p.traded.includes(k));
      T.forEach(k=>page(p.iso,p.name,k));
      if(T.length<G.length)add(`${API}countries/${slug(p.iso)}.txt`,`${p.name}: list of its pages`);
      if(usd&&G.length<=4)G.forEach(k=>add(`${API}country-totals/${k}.csv`,`every economy's exports and imports of ${nm(k)} by year, in tonnes and US$`));
    }
    if(!p){
      add(API+"totals.csv","world totals by material group, stream and year, in tonnes and US$");
      G.forEach(k=>add(`${API}groups/${k}.txt`,`${nm(k)}: streams, world totals by year in tonnes and the address of every file`));
    }
    const csv=(dir,t)=>{
      if(G.length*Y.length<=MAXCSV)G.forEach(k=>Y.forEach(y=>add(`${API}${dir}/${k}/${y}.csv`,`${t}, ${nm(k)}, ${y}`)));
      else add(`${API}${dir}/<group key>/<year>.csv`,`${t}, one file for each material group and year, for example ${API}${dir}/${G[0]}/${Y[Y.length-1]}.csv`)};
    csv("routes","every route, in tonnes and US$");
    if(s.view!==2&&s.imp)csv("imputed","routes filled in for economies that did not report");
    if(s.incf!=="all"||s.wr!=="all"||(p&&p.members))add(API+"countries.csv","income group in each year and World Bank region of every economy");
    if(s.content)add(API+"shares.csv","percentages of embedded material, with sources");
    return L.join("\n");
  }
  const text=(A,s)=>A.view_prompt.replace(/\{(selection|files|terms|link)\}/g,(m,k)=>k==="selection"?selection(s):k==="files"?files(s):k==="link"?s.link:A.prompt_terms);
  root.GWTAIV={text,selection,files};
  if(typeof module!=="undefined")module.exports=root.GWTAIV;
})(typeof window!=="undefined"?window:globalThis);
