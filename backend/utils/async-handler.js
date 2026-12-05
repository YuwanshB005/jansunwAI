// Express 4 does not catch rejected promises from async handlers; without this
// wrapper a single failing request crashes the whole process on Node 22.
module.exports = (handler) => (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
