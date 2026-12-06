const fs=require("node:fs"),path=require("node:path"),mongoose=require("mongoose");
const {createHash}=require("node:crypto");
const {analyze}=require("../utils/ai/intake");
const {grounded}=require("../utils/ai/knowledge");
const {DEPARTMENTS}=require("../departments");
const complaints=require("./complaints.json"),rules=require("./rules.json");
const root=path.resolve(__dirname,"../..");
require("dotenv").config({path:path.join(root,".env.local")});
const output=path.join(root,".local-run/eval-results.json");
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function main(){
    const model=process.env.GEMINI_MODEL||"gemini-3.5-flash-lite";
    const signature=createHash("sha256").update(JSON.stringify([model,complaints,rules])).digest("hex");
    const old=process.argv.includes("--resume") && fs.existsSync(output) && JSON.parse(fs.readFileSync(output));
    const results=old?.signature===signature?old.rows.filter(row=>!row.error):[];
    fs.mkdirSync(path.dirname(output),{recursive:true});
    for(const [kind,examples] of [["intake",complaints],["rules",rules]]){
        for(const [i,example] of examples.entries()){
            if(results.some(r=>r.kind===kind && r.i===i))continue;
            let row={kind,i,text:example.text};
            for(let tryNo=0;tryNo<3;tryNo++){
                try{
                    if(kind==="intake"){
                        const r=await analyze(example.text);
                        row.expected=[DEPARTMENTS[example.department],example.category];
                        row.actual=[r.department,r.category];row.hit=row.expected.every((v,j)=>v===row.actual[j]);
                    }else{
                        if(mongoose.connection.readyState!==1)await mongoose.connect(process.env.MONGO_URI,{serverSelectionTimeoutMS:12000});
                        const r=await grounded({system:"Answer the citizen's question in its language using the official rules.",parts:[{text:example.text}]});
                        row.expected=example.sourceId;row.actual=r.sources.map(s=>s.sourceId);row.hit=row.actual.includes(example.sourceId);
                    }
                    break;
                }catch(e){
                    if(e.status===429 && tryNo<2){await wait(61000);continue;}
                    row.error=String(e.status||e.name);row.hit=false;break;
                }
            }
            results.push(row);const temp=output+".tmp";
            fs.writeFileSync(temp,JSON.stringify({model,signature,rows:results},null,2));fs.renameSync(temp,output);
            console.log(kind,i+1,row.hit?"hit":row.error||JSON.stringify(row.actual));
            await wait(3000);
        }
    }
    for(const kind of ["intake","rules"]){const rows=results.filter(r=>r.kind===kind);
        console.log(kind,rows.filter(r=>r.hit).length+"/"+rows.length,"misses",rows.filter(r=>!r.hit).map(r=>r.i+1));}
}
main().catch(e=>{console.error(e.name);process.exitCode=1;}).finally(()=>mongoose.disconnect());
