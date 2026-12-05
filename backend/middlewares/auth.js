const { getUser } = require('../authservice');

function checkLogin(req, res, next) {
    const user = getUser(req.cookies?.token);
    if (!user) {
        return res.status(401).json({ message: "Please log in again." });
    }
    req.user = user;
    next();
}

module.exports = { checkLogin };
