const { readFileSync } = require("node:fs");
const path = require("node:path");
const prompts = new Map();

module.exports = function prompt(name) {
    if (!prompts.has(name)) prompts.set(name, readFileSync(path.join(__dirname, "../../prompts", name + ".md"), "utf8").trim());
    return prompts.get(name);
};
