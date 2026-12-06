const G=require("../../models/grievance");
const Message=require("../../models/grievance-message");
const {DEPARTMENT_NAMES}=require("../../departments");
const {turn}=require("./gemini");
const {lookup,citedAnswer,unavailable}=require("./knowledge");
const {prepareDraft}=require("./intake");
const prompt=require("./prompt");

const string={type:"STRING"};
function declaration(name,description,properties,required=[]) {
    return {name,description,parameters:{type:"OBJECT",properties,required}};
}
const tools=[{functionDeclarations:[
    declaration("my_grievances","Read the signed-in citizen's cases and latest officer messages. Optionally select one code.",{code:string}),
    declaration("search_rules","Find official passages for a rule, deadline, escalation or entitlement.",{question:string,department:{type:"STRING",enum:DEPARTMENT_NAMES}},["question"]),
    declaration("draft_grievance","Prepare an editable draft from the citizen's description. Filing requires citizen review.",{description:string},["description"]),
]}];

async function myGrievances(owner,code) {
    const filter={complainantEmail:owner};
    if(code) filter.grievanceCode=String(code).trim().toUpperCase();
    const cases=await G.find(filter).select("grievanceCode department currentStatus").sort({createdAt:-1}).limit(30).lean();
    return Promise.all(cases.map(async g=>{
        const last=await Message.findOne({grievanceCode:g.grievanceCode,sender:"officer"}).sort({createdAt:-1}).select("body").lean();
        return {code:g.grievanceCode,department:g.department,status:g.currentStatus,latestOfficerMessage:last?.body?.replaceAll(owner,"[email]")};
    }));
}

async function agent(chat,owner,instructions) {
    const history=chat.history.map(t=>({...t,parts:t.parts.map(p=>({text:p.text.replaceAll(owner,"[email]")}))}));
    let parts=[{text:chat.question.replaceAll(owner,"[email]")}];
    const passages=[],steps=[];
    let draft,used=0;
    for(let round=0;round<=4;round++){
        const result=await turn({system:instructions+"\n"+prompt("agent"),history,parts,
            config:used<4?{tools}:{},maxOutputTokens:1400});
        const calls=result.functionCalls || [];
        if(!calls.length){
            if(!result.text?.trim())throw Error("Empty agent answer");
            return {...citedAnswer(result.text,passages),steps,draft};
        }
        if(used+calls.length>4)break;
        history.push({role:"user",parts},result.candidates[0].content);
        parts=[];
        for(const call of calls){
            used++;
            const args=call.args || {};
            let response;
            if(call.name==="my_grievances"){
                response={cases:await myGrievances(owner,args.code)};
                steps.push("Checked your grievances");
            }else if(call.name==="search_rules" && typeof args.question==="string"){
                const found=await lookup(args.question.slice(0,2000),DEPARTMENT_NAMES.includes(args.department)?args.department:undefined);
                response={passages:found.passages.map(p=>{passages.push(p);return {n:passages.length,title:p.title,page:p.page,text:p.text};}),
                    available:found.available,message:found.available?undefined:unavailable};
                steps.push("Searched "+(args.department || "official")+" rules");
            }else if(call.name==="draft_grievance" && typeof args.description==="string"){
                draft=await prepareDraft({description:args.description.slice(0,5000)},owner);
                response={department:draft.department,category:draft.category,prepared:true};
                steps.push("Prepared a grievance for review");
            }else response={error:"Unknown tool or invalid arguments"};
            parts.push({functionResponse:{name:call.name,id:call.id,response}});
        }
    }
    return {answer:"I reached the four-step limit. Please ask a more specific question.",steps,sources:[],draft};
}
module.exports={agent,myGrievances};
