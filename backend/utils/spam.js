// Spam assessment for new grievances. Nothing is ever blocked: grievances are
// flagged for staff review. The trained model (scripts/model.pkl, exported to
// spam-model.json) cannot tell spam from many genuine complaints, and scores
// every Hindi complaint as likely spam, so it only flags when very confident;
// simple rules catch obvious junk.
const model = require("../spam-model.json");

const MODEL_FLAG_THRESHOLD = 0.95;
const SPAM_CLASS = model.classes.indexOf(1);
const PROMO = /\b(free|winners?|win|won|lotter(y|ies)|jackpots?|prizes?|offers?|deals?|discounts?|cheap|click|subscribe|giveaways?|viagra|casino|bitcoin|crypto|earn|instagram|otp|urgent)\b/giu;
const LINK = /(https?:\/\/|www\.)\S+|\b\S+\.(com|net|xyz|top|info|biz)\b/iu;

// Same tokens as scikit-learn's default token_pattern (?u)\b\w\w+\b, lowercased.
function tokenize(text) {
    return String(text).toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu) || [];
}

// Probability that the text is spam according to the TF-IDF + Naive Bayes model,
// matching sklearn's predict_proba for this pipeline.
function modelSpamProbability(text) {
    const counts = new Map();
    for (const token of tokenize(text)) {
        const index = model.vocabulary[token];
        if (index !== undefined) counts.set(index, (counts.get(index) || 0) + 1);
    }
    let norm = 0;
    const weights = [];
    for (const [index, count] of counts) {
        const weight = count * model.idf[index];
        weights.push([index, weight]);
        norm += weight * weight;
    }
    norm = Math.sqrt(norm) || 1;
    const scores = model.classLogPrior.map((prior, cls) =>
        weights.reduce((sum, [index, weight]) => sum + (weight / norm) * model.featureLogProb[cls][index], prior));
    const max = Math.max(...scores);
    const exp = scores.map((score) => Math.exp(score - max));
    return exp[SPAM_CLASS] / exp.reduce((a, b) => a + b, 0);
}

// Whitespace-separated words that contain a letter or digit. Unlike the model's
// tokenizer this keeps Hindi words whole (vowel signs are not \w in Python).
function words(text) {
    return text.toLowerCase().split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
}

function assessSpam(description) {
    const text = String(description || "");
    const words_ = words(text);
    const reasons = [];
    if (words_.length < 3) reasons.push("Too short to describe a problem");
    if (words_.length >= 3 && new Set(words_).size / words_.length < 0.5) reasons.push("Mostly repeated words");
    const promo = new Set((text.match(PROMO) || []).map((word) => word.toLowerCase()));
    if (promo.size >= 2 || (promo.size >= 1 && LINK.test(text))) reasons.push("Promotional wording");
    else if (LINK.test(text)) reasons.push("Contains a link");
    const probability = modelSpamProbability(text);
    if (probability >= MODEL_FLAG_THRESHOLD) reasons.push("Spam model is confident");
    return { spam: reasons.length > 0, probability, reasons };
}

module.exports = { assessSpam, modelSpamProbability, tokenize };
