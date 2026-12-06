const path=require("node:path");
require("dotenv").config({path:path.resolve(__dirname,"../../.env.local")});
const mongoose=require("mongoose");
const G=require("../models/grievance");
const {model,vectors}=require("../utils/ai/similar");

async function main(){
    await mongoose.connect(process.env.MONGO_URI);
    const filter={embeddingModel:{$ne:model()}};
    let total=0;
    for(;;){
        const rows=await G.find(filter).limit(16).lean();
        if(!rows.length)break;
        const values=await vectors(rows);
        await G.bulkWrite(rows.map((g,i)=>({updateOne:{filter:{_id:g._id,...filter},update:{$set:{embedding:values[i],embeddingModel:model()}},timestamps:false}})));
        total+=rows.length;
        await new Promise(resolve=>setTimeout(resolve,12000));
    }
    console.log("Updated embeddings:",total);
}
main().catch(e=>{console.error("Backfill failed ("+(e.status||e.name)+").");process.exitCode=1;}).finally(()=>mongoose.disconnect());
