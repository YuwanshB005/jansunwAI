const express = require("express");
const mongoose = require("mongoose");
const G = require("../models/grievance");
const Message = require("../models/grievance-message");
const { checkStaff,checkLogin } = require("../middlewares/auth");
const wrap = require("../utils/async-handler");
const { isLimited,recordHit,limitMessage } = require("../utils/rate-limit");
const { grounded } = require("../utils/ai/knowledge");
const { describeGrievance,attachmentParts } = require("../utils/grievance-ai");
const { reportFailure } = require("../utils/providers");
const prompt = require("../utils/ai/prompt");

// One checklist step per line, without any "-", "*", "•" or "1." markers.
function checklist(text) {
    return text.trim().split(/\n+/).map(line => line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, "")).filter(Boolean);
}

async function flush(g) {
    const item = g.pendingMessage;
    if (!item) return;
    await Message.updateOne({ _id: item._id }, { $setOnInsert: item }, { upsert: true });
    await G.updateOne({ _id:g._id, "pendingMessage._id":item._id }, { $unset:{ pendingMessage:1 } });
}

module.exports = function conversation(officer) {
    const router = express.Router();
    const sender = officer ? "officer" : "citizen";
    const read = officer ? "readByOfficerAt" : "readByCitizenAt";
    const scope = req => officer ? { department:req.staff.departmentName } : { complainantEmail:req.user.user.email };
    router.use(officer ? checkStaff : checkLogin, (_req,res,next) => { res.set("Cache-Control","no-store"); next(); });
    router.get("/unread",wrap(async(req,res) => {
        const codes = await G.find(scope(req)).distinct("grievanceCode");
        const rows = await Message.aggregate([{ $match:{ grievanceCode:{ $in:codes }, [read]:null } },
            { $group:{ _id:"$grievanceCode",count:{ $sum:1 } } }]);
        res.json(Object.fromEntries(rows.map(row=>[row._id,row.count])));
    }));
    router.use("/:code",wrap(async(req,res,next) => {
        req.case = await G.findOne({ ...scope(req), grievanceCode:req.params.code.toUpperCase() });
        if (!req.case) return res.status(404).json({message:"Grievance not found"});
        await flush(req.case); next();
    }));
    router.get("/:code",wrap(async(req,res) => {
        const g=req.case;
        const rows=await Message.find({grievanceCode:g.grievanceCode}).sort({createdAt:1,_id:1}).lean();
        await Message.updateMany({_id:{$in:rows.filter(row=>!row[read]).map(row=>row._id)},[read]:null},{$set:{[read]:new Date()}});
        res.json({messages:rows,currentStatus:g.currentStatus,feedback:g.feedback,department:g.department,description:g.description,
            awaitingFeedback:g.awaitingFeedback === true && g.currentStatus === "Resolution Provided"});
    }));
    if (officer) router.get("/:code/similar",wrap(async(req,res)=>res.json(await require("../utils/ai/similar").similarCases(req.case))));
    if (officer) router.post("/:code/suggest",wrap(async(req,res) => {
        const id=String(req.staffAccount._id);
        if(await isLimited("staffAi",id)) return res.status(429).json({message:limitMessage("staffAi")});
        await recordHit("staffAi",id);
        const g=req.case;
        try {
            const parts=await attachmentParts(g);
            const past=await require("../utils/ai/similar").similarCases(g);
            const precedent=past.filter(row=>row.steps?.length).map(row=>({category:row.category,steps:row.steps}));
            const result=await grounded({system:prompt("guidance")+"\n"+describeGrievance(g,parts.length>0)+"\nPrevious resolution examples: "+JSON.stringify(precedent),
                parts:[...parts,{text:g.description.replaceAll(g.complainantEmail || "\u0000","[email]")}],maxOutputTokens:900},g.department);
            res.json(result);
        } catch(e) { reportFailure(res,"Gemini",e); }
    }));
    router.post("/:code",wrap(async(req,res) => {
        const g=req.case;
        const {action="message"}=req.body || {};
        if (!(officer ? ["message","guidance"] : ["message","solved","reopen"]).includes(action))
            return res.status(400).json({message:"Invalid conversation action."});
        const body=action==="solved" ? "This solved it" : action==="reopen" ? "Still not solved" : req.body?.body;
        if(typeof body!=="string" || !body.trim() || body.length>2000)
            return res.status(400).json({message:"Enter a message of up to 2,000 characters."});
        const account=officer ? req.staffAccount : req.user.user;
        const id=String(account._id);
        if(await isLimited("message",id)) return res.status(429).json({message:limitMessage("message")});
        const now=new Date();
        const item={_id:new mongoose.Types.ObjectId(),grievanceCode:g.grievanceCode,department:g.department,sender,
            authorName:account.name,body:body.trim(),kind:action==="solved"?"message":action,
            steps:action==="guidance"?checklist(body):[],[read]:now,createdAt:now};
        if (officer && Array.isArray(req.body.sources)) {
            const { Chunk } = require("../models/knowledge");
            item.sources = [];
            for (const s of req.body.sources.slice(0,6)) {
                if (!s || typeof s.sourceId !== "string" || !Number.isInteger(s.page) || !Number.isInteger(s.n)) continue;
                const p = await Chunk.findOne({ department:g.department,sourceId:s.sourceId,page:s.page }).select("title url page sourceId -_id").lean();
                if (p) item.sources.push({ ...p,n:s.n });
            }
        }
        if(action==="message") await Message.create(item);
        else {
            const filter={_id:g._id,pendingMessage:null,...scope(req)};
            const set={pendingMessage:item,awaitingFeedback:action==="guidance",feedback:action==="guidance"?null:action};
            if(action==="guidance") filter.currentStatus={ $nin:G.CLOSED_STATUSES };
            else Object.assign(filter,{awaitingFeedback:true,currentStatus:"Resolution Provided"});
            const status=action==="reopen"?"Under Review":"Resolution Provided";
            set.currentStatus=status;
            const updated=await G.findOneAndUpdate(filter,{$set:set,$push:{statusHistory:{status,byName:account.name,at:now}}},{new:true});
            if(!updated)return res.status(409).json({message:"This case has changed. Refresh the conversation."});
            await flush(updated);
        }
        await recordHit("message",id);
        res.status(201).json({message:"Sent"});
    }));
    return router;
};
