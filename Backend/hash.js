const bcrypt = require('bcrypt');
const email = 'nduwayezujackson300@gmail.com'; 
bcrypt.hash(email, 10, (err, hashed) => {
    if (err) throw err;
    console.log('Hashed  email:', hashed);
});