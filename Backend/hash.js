const bcrypt = require('bcrypt');
const email = 'admin@school.com'; 

bcrypt.hash(email, 10, (err, hashed) => {
    if (err) throw err;
    console.log('Original email:', email);
    console.log('Hashed email:', hashed);
});
