const G = require("../../models/grievance");
const Message = require("../../models/grievance-message");
const { embed } = require("./gemini");
const model = () => process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001";

async function vectors(cases) {
    const texts = cases.map(g => [g.department,g.category,g.subcategory,g.description].filter(Boolean).join("\n")
        .replaceAll(g.complainantEmail || "\u0000", "[email]"));
    const values = await embed(texts,"RETRIEVAL_DOCUMENT");
    return values.map(v => { const norm=Math.hypot(...v)||1;return v.map(x=>x/norm); });
}

async function similarCases(g) {
    const match={department:g.department,_id:{$ne:g._id},embeddingModel:model()};
    if(!await G.exists(match))return [];
    const current=await G.findById(g._id).select("+embedding +embeddingModel").lean();
    const vector=current.embeddingModel===model() && current.embedding?.length ? current.embedding : (await vectors([g]))[0];
    const rows=await G.aggregate([{$match:match},{$set:{score:{$sum:{$map:{input:{$zip:{inputs:["$embedding",{$literal:vector}]}},
        as:"pair",in:{$multiply:[{$arrayElemAt:["$$pair",0]},{$arrayElemAt:["$$pair",1]}]}}}}}},
        {$sort:{score:-1}},{$limit:4},{$project:{grievanceCode:1,category:1,description:1,currentStatus:1}}]);
    for(const row of rows) {
        if(["Resolved","Resolution Provided"].includes(row.currentStatus)) {
            const last=await Message.findOne({grievanceCode:row.grievanceCode,department:g.department,kind:"guidance"}).sort({createdAt:-1});
            row.steps=last?.steps || [];
        }
    }
    return rows;
}
module.exports={model,vectors,similarCases};
