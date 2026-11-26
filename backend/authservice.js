const jwt = require('jsonwebtoken');
const secretkey = process.env.JWT_SECRET;
if (!secretkey) throw new Error('JWT_SECRET must be set');

function setUser(user){
    const token = jwt.sign({user},secretkey);
    return token;
}

function getUser(token){
    if(!token) return null;
    return jwt.verify(token, secretkey);
}

module.exports = {setUser,getUser};
